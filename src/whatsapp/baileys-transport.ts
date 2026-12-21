import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DisconnectReason,
  isLidUser,
  makeWASocket,
  useSqliteAuthState,
} from '@whiskeysockets/baileys';
import type {
  AnyMessageContent,
  BaileysEventMap,
  WAMessage,
  WASocket,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import type { Logger } from '../logger.js';
import { SkippedCommandReason } from '../types/command-types.js';
import type { ChatId, GroupId } from '../types/identifiers.js';
import { SessionAlertKind } from '../types/session-alert-types.js';
import type { Notifier } from '../types/session-alert-types.js';
import type {
  FileAttachment,
  GroupParticipant,
  IncomingMessage,
  IncomingMessageHandler,
  MessageRef,
  RosterChangeListener,
  WhatsAppTransport,
} from '../types/whatsapp-types.js';
import { resolveGroupParticipants } from './baileys-group-participants.js';
import {
  mapBaileysMessage,
  mentionedJidsOf,
} from './baileys-message-mapper.js';
import { SessionMonitor } from './session-monitor.js';
import { logSkippedCommand } from './skipped-command.js';
import type { FatalSessionAlertKind } from './session-monitor.js';

export interface BaileysTransportOptions {
  authDir: string;
  logger: Logger;
  notifier: Notifier;
}

export enum DisconnectAction {
  Reconnect = 'reconnect',
  LoggedOut = 'logged_out',
  Replaced = 'replaced',
}

const BASE_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 60_000;
const SEND_OPEN_TIMEOUT_MS = 30_000;
// Baileys pings every 30 s, so a dead socket can sit on messages for up to
// two intervals before WhatsApp reports the close.
const HELD_BEFORE_CLOSE_MS = 60_000;
const ROSTER_ACTIONS: ReadonlySet<string> = new Set([
  'add',
  'remove',
  'promote',
  'demote',
]);

export function reconnectDelayMs(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(
    BASE_RECONNECT_DELAY_MS * 2 ** exponent,
    MAX_RECONNECT_DELAY_MS,
  );
}

export function reactionContent(
  target: MessageRef,
  emoji: string,
): AnyMessageContent {
  return {
    react: {
      text: emoji,
      key: {
        remoteJid: target.chatId,
        id: target.messageId,
        fromMe: false,
        participant: target.participant ?? undefined,
      },
    },
  };
}

export function disconnectStatusCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('output' in error)) {
    return undefined;
  }
  const output: unknown = error.output;
  if (
    typeof output !== 'object' ||
    output === null ||
    !('statusCode' in output) ||
    typeof output.statusCode !== 'number'
  ) {
    return undefined;
  }
  return output.statusCode;
}

export function classifyDisconnect(
  statusCode: number | undefined,
): DisconnectAction {
  if (statusCode === DisconnectReason.loggedOut) {
    return DisconnectAction.LoggedOut;
  }
  if (statusCode === DisconnectReason.connectionReplaced) {
    return DisconnectAction.Replaced;
  }
  return DisconnectAction.Reconnect;
}

interface OpenSignal {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
  settled: boolean;
}

function createOpenSignal(): OpenSignal {
  let resolve: () => void = () => {
    return undefined;
  };
  let reject: (error: Error) => void = () => {
    return undefined;
  };
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => {
    return undefined;
  });
  const signal: OpenSignal = {
    promise,
    resolve: () => {
      signal.settled = true;
      resolve();
    },
    reject: (error) => {
      signal.settled = true;
      reject(error);
    },
    settled: false,
  };
  return signal;
}

type AuthStore = Awaited<ReturnType<typeof useSqliteAuthState>>;

export class BaileysTransport implements WhatsAppTransport {
  private readonly authDir: string;
  private readonly logger: Logger;
  private readonly monitor: SessionMonitor;
  private auth: AuthStore | null = null;
  private socket: WASocket | null = null;
  private onMessage: IncomingMessageHandler | null = null;
  private open: OpenSignal = createOpenSignal();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private attempt = 0;
  private disconnectedAtMs: number | null = null;
  private stopped = false;
  private deliveries: Promise<void> = Promise.resolve();
  private readonly rosterListeners: RosterChangeListener[] = [];

  constructor(options: BaileysTransportOptions) {
    this.authDir = options.authDir;
    this.logger = options.logger;
    this.monitor = new SessionMonitor({
      notifier: options.notifier,
      logger: options.logger,
    });
  }

  async start(onMessage: IncomingMessageHandler): Promise<void> {
    if (this.onMessage !== null) {
      throw new Error('BaileysTransport.start called twice');
    }
    this.onMessage = onMessage;
    await mkdir(this.authDir, { recursive: true });
    this.auth = await useSqliteAuthState({
      dbPath: join(this.authDir, 'auth.sqlite'),
    });
    this.connect(this.auth);
    await this.open.promise;
  }

  onRosterChange(listener: RosterChangeListener): void {
    this.rosterListeners.push(listener);
  }

  async listGroupParticipants(groupId: GroupId): Promise<GroupParticipant[]> {
    await this.waitForOpen(SEND_OPEN_TIMEOUT_MS);
    const socket = this.socket;
    if (socket === null) {
      throw new Error('WhatsApp socket is not available');
    }
    const metadata = await socket.groupMetadata(groupId);
    const selfJids = [socket.user?.id, socket.user?.lid].filter(
      (jid): jid is string => {
        return jid !== undefined;
      },
    );
    return await resolveGroupParticipants(
      metadata.participants,
      selfJids,
      async (lid) => {
        return await socket.signalRepository.lidMapping.getPNForLID(lid);
      },
    );
  }

  async sendText(chatId: ChatId, text: string): Promise<void> {
    await this.waitForOpen(SEND_OPEN_TIMEOUT_MS);
    const socket = this.socket;
    if (socket === null) {
      throw new Error('WhatsApp socket is not available');
    }
    await socket.sendMessage(chatId, { text });
  }

  async sendFile(chatId: ChatId, file: FileAttachment): Promise<void> {
    await this.waitForOpen(SEND_OPEN_TIMEOUT_MS);
    const socket = this.socket;
    if (socket === null) {
      throw new Error('WhatsApp socket is not available');
    }
    await socket.sendMessage(chatId, {
      document: Buffer.from(file.content, 'utf8'),
      mimetype: file.mimeType,
      fileName: file.fileName,
    });
  }

  async react(target: MessageRef, emoji: string): Promise<void> {
    await this.waitForOpen(SEND_OPEN_TIMEOUT_MS);
    const socket = this.socket;
    if (socket === null) {
      throw new Error('WhatsApp socket is not available');
    }
    await socket.sendMessage(target.chatId, reactionContent(target, emoji));
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.monitor.stop();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (!this.open.settled) {
      this.open.reject(new Error('BaileysTransport stopped'));
    }
    const socket = this.socket;
    this.socket = null;
    if (socket !== null) {
      await socket.end(undefined);
    }
    await this.deliveries;
    this.auth?.close();
    this.auth = null;
  }

  private connect(auth: AuthStore): void {
    const socket = makeWASocket({
      auth: auth.state,
      logger: this.logger.child(
        { module: 'baileys' },
        {
          level: this.logger.isLevelEnabled('warn')
            ? 'warn'
            : this.logger.level,
        },
      ),
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => {
        return false;
      },
      markOnlineOnConnect: false,
    });
    this.socket = socket;
    socket.ev.on('creds.update', () => {
      auth.saveCreds().catch((error: unknown) => {
        this.logger.error(
          { err: error },
          'failed to save WhatsApp credentials',
        );
      });
    });
    socket.ev.on('connection.update', (update) => {
      if (this.socket === socket) {
        this.handleConnectionUpdate(update);
      }
    });
    socket.ev.on('group-participants.update', (update) => {
      if (this.socket === socket && ROSTER_ACTIONS.has(update.action)) {
        this.notifyRosterChange();
      }
    });
    socket.ev.on('messages.upsert', (upsert) => {
      if (this.socket === socket) {
        this.handleUpsert(upsert);
      }
    });
  }

  private handleConnectionUpdate(
    update: BaileysEventMap['connection.update'],
  ): void {
    if (update.qr !== undefined) {
      this.logger.info('scan this QR code with WhatsApp > Linked devices');
      qrcode.generate(update.qr, { small: true });
    }
    if (update.connection === 'open') {
      this.attempt = 0;
      this.logger.info('WhatsApp connection open');
      this.monitor.opened();
      this.open.resolve();
      this.notifyRosterChange();
      return;
    }
    if (update.connection !== 'close') {
      return;
    }
    this.socket = null;
    if (this.attempt === 0) {
      this.disconnectedAtMs = Date.now();
    }
    if (this.open.settled) {
      this.open = createOpenSignal();
    }
    if (this.stopped) {
      return;
    }
    const statusCode = disconnectStatusCode(update.lastDisconnect?.error);
    const action = classifyDisconnect(statusCode);
    switch (action) {
      case DisconnectAction.LoggedOut: {
        this.stopWithError(
          SessionAlertKind.LoggedOut,
          `WhatsApp logged this device out. Stop the bot, delete the auth directory "${this.authDir}", and restart it to relink with a new QR code.`,
        );
        return;
      }
      case DisconnectAction.Replaced: {
        this.stopWithError(
          SessionAlertKind.Replaced,
          'Another WhatsApp Web session with the same credentials replaced this one. Stop the other process before restarting the bot.',
        );
        return;
      }
      case DisconnectAction.Reconnect: {
        this.scheduleReconnect(statusCode);
        return;
      }
      default: {
        const unhandled: never = action;
        throw new Error(`unhandled disconnect action ${String(unhandled)}`);
      }
    }
  }

  private notifyRosterChange(): void {
    for (const listener of this.rosterListeners) {
      listener().catch((error: unknown) => {
        this.logger.error({ err: error }, 'roster listener failed');
      });
    }
  }

  private stopWithError(kind: FatalSessionAlertKind, message: string): void {
    this.monitor.fatal(kind, message);
    this.stopped = true;
    this.open.reject(new Error(message));
  }

  private scheduleReconnect(statusCode: number | undefined): void {
    this.attempt += 1;
    this.monitor.closed();
    const delayMs = reconnectDelayMs(this.attempt);
    this.logger.warn(
      { statusCode, attempt: this.attempt, delayMs },
      'WhatsApp connection closed, reconnecting',
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.stopped && this.auth !== null) {
        this.connect(this.auth);
      }
    }, delayMs);
  }

  private handleUpsert(upsert: BaileysEventMap['messages.upsert']): void {
    const live = upsert.type === 'notify';
    for (const raw of upsert.messages) {
      this.enqueue(raw, live);
    }
  }

  private wasHeldDuringDisconnect(message: IncomingMessage): boolean {
    return (
      this.disconnectedAtMs !== null &&
      message.sentAt.getTime() >= this.disconnectedAtMs - HELD_BEFORE_CLOSE_MS
    );
  }

  private async phoneJidsByLid(
    socket: WASocket,
    raw: WAMessage,
  ): Promise<Map<string, string>> {
    const phoneJids = new Map<string, string>();
    for (const jid of mentionedJidsOf(raw)) {
      if (isLidUser(jid) !== true) {
        continue;
      }
      const phoneJid =
        await socket.signalRepository.lidMapping.getPNForLID(jid);
      if (phoneJid !== null) {
        phoneJids.set(jid, phoneJid);
      }
    }
    return phoneJids;
  }

  private async mapSafely(raw: WAMessage): Promise<IncomingMessage | null> {
    try {
      const socket = this.socket;
      const phoneJids =
        socket === null
          ? new Map<string, string>()
          : await this.phoneJidsByLid(socket, raw);
      return mapBaileysMessage(raw, phoneJids);
    } catch (error) {
      this.logger.error(
        { err: error, messageId: raw.key.id },
        'failed to map WhatsApp message',
      );
      return null;
    }
  }

  private enqueue(raw: WAMessage, live: boolean): void {
    const handler = this.onMessage;
    if (handler === null) {
      return;
    }
    this.deliveries = this.deliveries.then(async () => {
      const message = await this.mapSafely(raw);
      if (message === null) {
        return;
      }
      if (!live && !this.wasHeldDuringDisconnect(message)) {
        logSkippedCommand(
          this.logger,
          message,
          SkippedCommandReason.StaleAppend,
        );
        return;
      }
      try {
        await handler(message);
      } catch (error) {
        this.logger.error(
          { err: error, messageId: message.messageId },
          'message handler failed',
        );
      }
    });
  }

  private async waitForOpen(timeoutMs: number): Promise<void> {
    if (this.stopped) {
      throw new Error('BaileysTransport is stopped');
    }
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(
          new Error(`WhatsApp connection did not open within ${timeoutMs} ms`),
        );
      }, timeoutMs);
    });
    try {
      await Promise.race([this.open.promise, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
