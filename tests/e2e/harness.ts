import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import type { App } from '../../src/app.js';
import type { Config } from '../../src/config.js';
import { openDatabase } from '../../src/db/client.js';
import type { AppDatabase } from '../../src/db/client.js';
import {
  asDirectChatId,
  asGroupId,
  asMemberId,
  asMessageId,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import { jidDigits } from '../../src/domain/jid.js';
import { createLogger } from '../../src/logger.js';
import type { Logger } from '../../src/logger.js';
import type {
  ChatId,
  GroupId,
  MemberId,
  MessageId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import type { FileAttachment } from '../../src/types/whatsapp-types.js';
import { BaileysLocalTransport } from '../../src/whatsapp/baileys-local-transport.js';
import { FakeClock } from '../helpers/fake-clock.js';

const PHONE_BASE = 5215500000000;

export interface HarnessOptions {
  admins?: readonly string[];
  defaultTimeZone?: string;
  summaryTimeZone?: string;
  now?: Date;
}

function requireTimeZone(value: string): TimeZoneId {
  const timeZone = parseTimeZoneId(value);
  if (timeZone === null) {
    throw new Error(`"${value}" is not a valid IANA time zone`);
  }
  return timeZone;
}

function dayCount(count: number): string {
  if (count === 1) {
    return '1 día';
  }
  return `${count} días`;
}

export function streakReply(name: string, streak: number): string {
  return `¡Bien, ${name}! 💪 Llevas ${dayCount(streak)} de racha.`;
}

export function alreadyCheckedInReply(name: string, streak: number): string {
  return `Hoy ya cumpliste, ${name}. Llevas ${dayCount(streak)} de racha.`;
}

export class Harness {
  app: App;
  transport: BaileysLocalTransport;
  readonly clock: FakeClock;
  readonly groupId: GroupId;

  private database: AppDatabase;
  private readonly databasePath: string;
  private readonly tempDir: string;
  private readonly config: Config;
  private readonly logger: Logger;
  private readonly ids = new Map<string, MemberId>();
  private nextPhone = 1;
  private sequence = 1;
  private closed = false;

  constructor(options: HarnessOptions = {}) {
    const timeZone = requireTimeZone(options.defaultTimeZone ?? 'UTC');
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guadalupe-reyes-'));
    this.tempDir = tempDir;
    this.databasePath = path.join(tempDir, 'bot.sqlite');
    this.database = openDatabase(this.databasePath);
    this.clock = new FakeClock(options.now);
    this.groupId = asGroupId('grupo-familia@g.us');
    this.logger = createLogger('silent');
    const adminNames = options.admins ?? ['Admin'];
    this.config = {
      groupId: this.groupId,
      adminIds: new Set(
        adminNames.map((name) => {
          return this.memberId(name);
        }),
      ),
      defaultTimeZone: timeZone,
      summaryCron: '0 21 * * *',
      summaryTimeZone: requireTimeZone(
        options.summaryTimeZone ?? 'America/Mexico_City',
      ),
      dataDir: tempDir,
      databasePath: this.databasePath,
      authDir: path.join(tempDir, 'auth'),
      logLevel: 'silent',
      alertWebhookUrl: null,
    };
    this.transport = new BaileysLocalTransport();
    this.app = this.buildApp();
  }

  async say(name: string, text: string, messageId?: MessageId): Promise<void> {
    await this.deliver(name, { text, messageId });
  }

  async sayMentioning(
    name: string,
    text: string,
    mentionedName: string,
  ): Promise<void> {
    await this.deliver(name, {
      text,
      mentions: [this.memberId(mentionedName)],
    });
  }

  async joinGroup(
    name: string,
    displayName = '',
    isGroupAdmin = false,
  ): Promise<void> {
    this.transport.groupParticipants.push({
      id: this.memberId(name),
      displayName,
      isGroupAdmin,
    });
    await this.transport.announceRosterChange();
  }

  async setGroupAdmin(name: string, isGroupAdmin: boolean): Promise<void> {
    const id = this.memberId(name);
    for (const participant of this.transport.groupParticipants) {
      if (participant.id === id) {
        participant.isGroupAdmin = isGroupAdmin;
      }
    }
    await this.transport.announceRosterChange();
  }

  async sayMedia(name: string, caption?: string): Promise<void> {
    await this.deliver(name, { text: caption, media: true });
  }

  replies(): string[] {
    return this.transport.sent.map((message) => {
      return message.text;
    });
  }

  groupReplies(): string[] {
    return this.repliesTo(this.groupId);
  }

  repliesTo(target: ChatId): string[] {
    return this.transport.sent
      .filter((message) => {
        return message.chatId === target;
      })
      .map((message) => {
        return message.text;
      });
  }

  lastReply(): string {
    return this.replies().at(-1) ?? '';
  }

  lastGroupReply(): string {
    return this.groupReplies().at(-1) ?? '';
  }

  directFiles(name: string): FileAttachment[] {
    const target = asDirectChatId(this.memberId(name));
    return this.transport.files
      .filter((sent) => {
        return sent.chatId === target;
      })
      .map((sent) => {
        return sent.file;
      });
  }

  directReplies(name: string): string[] {
    return this.repliesTo(asDirectChatId(this.memberId(name)));
  }

  lastDirectReply(name: string): string {
    return this.directReplies(name).at(-1) ?? '';
  }

  async restart(): Promise<void> {
    await this.app.stop();
    this.database.close();
    this.database = openDatabase(this.databasePath);
    this.transport = new BaileysLocalTransport();
    this.app = this.buildApp();
    await this.app.start();
  }

  async cleanup(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    try {
      await this.app.stop();
    } finally {
      try {
        this.database.close();
      } finally {
        fs.rmSync(this.tempDir, { recursive: true, force: true });
      }
    }
  }

  private async deliver(
    name: string,
    input: {
      text?: string;
      media?: boolean;
      messageId?: MessageId;
      mentions?: MemberId[];
    },
  ): Promise<void> {
    const displayName = name.trim();
    await this.transport.receive({
      chatId: this.groupId,
      senderId: this.memberId(displayName),
      senderName: displayName,
      text: input.text,
      media: input.media,
      mentions: input.mentions,
      sentAt: this.clock.now(),
      messageId: input.messageId ?? this.nextMessageId(),
    });
  }

  memberId(name: string): MemberId {
    const key = name.trim().toLowerCase();
    if (key === '') {
      throw new Error('member name is empty');
    }
    const existing = this.ids.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const id = asMemberId(`${PHONE_BASE + this.nextPhone}@s.whatsapp.net`);
    this.nextPhone += 1;
    this.ids.set(key, id);
    return id;
  }

  phone(name: string): string {
    return jidDigits(this.memberId(name));
  }

  private nextMessageId(): MessageId {
    const id = asMessageId(`e2e-${this.sequence}`);
    this.sequence += 1;
    return id;
  }

  private buildApp(): App {
    return createApp({
      config: this.config,
      transport: this.transport,
      clock: this.clock,
      database: this.database,
      logger: this.logger,
      enableScheduler: false,
    });
  }
}

export async function createHarness(
  options: HarnessOptions = {},
): Promise<Harness> {
  const harness = new Harness(options);
  try {
    await harness.app.start();
  } catch (error) {
    await harness.cleanup();
    throw error;
  }
  return harness;
}
