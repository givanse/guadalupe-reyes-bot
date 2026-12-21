import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type * as Baileys from '@whiskeysockets/baileys';
import type { WAMessage } from '@whiskeysockets/baileys';
import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BaileysTransport } from '../../src/whatsapp/baileys-transport.js';
import { MessageKind } from '../../src/types/whatsapp-types.js';
import type { IncomingMessage } from '../../src/types/whatsapp-types.js';

type Listener = (payload: unknown) => void;

interface FakeEvents {
  on(event: string, listener: Listener): void;
  emit(event: string, payload: unknown): void;
}

interface FakeSocket {
  ev: FakeEvents;
}

const fakeSockets = vi.hoisted(() => {
  return [] as FakeSocket[];
});

vi.mock('@whiskeysockets/baileys', async (importOriginal) => {
  const actual = await importOriginal<typeof Baileys>();
  function createEvents(): FakeEvents {
    const listeners = new Map<string, Listener[]>();
    return {
      on: (event, listener) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      },
      emit: (event, payload) => {
        for (const listener of listeners.get(event) ?? []) {
          listener(payload);
        }
      },
    };
  }
  return {
    ...actual,
    useSqliteAuthState: vi.fn(() => {
      return Promise.resolve({
        state: {},
        saveCreds: () => {
          return Promise.resolve();
        },
        close: () => {
          return undefined;
        },
      });
    }),
    makeWASocket: vi.fn(() => {
      const socket = {
        ev: createEvents(),
        user: { id: '5215500000000@s.whatsapp.net' },
        end: () => {
          return Promise.resolve();
        },
        signalRepository: {
          lidMapping: {
            getPNForLID: () => {
              return Promise.resolve(null);
            },
          },
        },
        groupMetadata: () => {
          return Promise.resolve({ participants: [] });
        },
      };
      fakeSockets.push(socket);
      return socket;
    }),
  };
});

const GROUP_JID = '120363000000000000@g.us';
const STEVE_JID = '5215511112222@s.whatsapp.net';
const CLOSED_AT_MS = Date.parse('2026-12-20T22:12:11.021Z');
const SENT_AT_SECONDS = Math.floor(CLOSED_AT_MS / 1000);
const HOUR_SECONDS = 60 * 60;

interface LogLine {
  msg: string;
  reason?: string;
  text?: string;
}

function stevePhoto(sentAtSeconds = SENT_AT_SECONDS): WAMessage {
  return {
    key: {
      remoteJid: GROUP_JID,
      id: `3EB0STEVE${sentAtSeconds}`,
      fromMe: false,
      participant: STEVE_JID,
    },
    pushName: 'Steve',
    messageTimestamp: sentAtSeconds,
    message: {
      imageMessage: { caption: '!listo' },
    },
  };
}

function socketAt(index: number): FakeSocket {
  const socket = fakeSockets[index];
  if (socket === undefined) {
    throw new Error(`no fake socket at index ${index}`);
  }
  return socket;
}

describe('BaileysTransport message delivery', () => {
  let authDir: string;
  let transport: BaileysTransport;
  let received: IncomingMessage[];
  let logLines: LogLine[];

  async function reconnectAfterTerminatedSocket(): Promise<FakeSocket> {
    vi.useFakeTimers({ now: CLOSED_AT_MS });
    socketAt(0).ev.emit('connection.update', {
      connection: 'close',
      lastDisconnect: {
        error: Object.assign(new Error('Connection Terminated'), {
          output: { statusCode: 428 },
        }),
        date: new Date(),
      },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    vi.useRealTimers();
    const socket = socketAt(1);
    socket.ev.emit('connection.update', { connection: 'open' });
    return socket;
  }

  beforeEach(async () => {
    fakeSockets.length = 0;
    received = [];
    logLines = [];
    authDir = await mkdtemp(join(tmpdir(), 'baileys-transport-'));
    transport = new BaileysTransport({
      authDir,
      logger: pino(
        { level: 'info' },
        {
          write(line: string) {
            logLines.push(JSON.parse(line) as LogLine);
          },
        },
      ),
      notifier: {
        notify: () => {
          return Promise.resolve();
        },
      },
    });
    const started = transport.start((message) => {
      received.push(message);
      return Promise.resolve();
    });
    await vi.waitFor(() => {
      expect(fakeSockets).toHaveLength(1);
    });
    socketAt(0).ev.emit('connection.update', { connection: 'open' });
    await started;
  });

  afterEach(async () => {
    vi.useRealTimers();
    await transport.stop();
    await rm(authDir, { recursive: true, force: true });
  });

  it('delivers a !listo photo that arrives live', async () => {
    socketAt(0).ev.emit('messages.upsert', {
      type: 'notify',
      messages: [stevePhoto()],
    });
    await transport.stop();

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      kind: MessageKind.Media,
      text: '!listo',
      senderName: 'Steve',
    });
  });

  it('delivers a !listo photo the server held during a reconnect', async () => {
    const socket = await reconnectAfterTerminatedSocket();
    socket.ev.emit('messages.upsert', {
      type: 'append',
      messages: [stevePhoto()],
    });
    await transport.stop();

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      kind: MessageKind.Media,
      text: '!listo',
      senderName: 'Steve',
      sentAt: new Date(SENT_AT_SECONDS * 1000),
    });
  });

  it('drops and logs a !listo from before the disconnect that arrives after it', async () => {
    const socket = await reconnectAfterTerminatedSocket();
    socket.ev.emit('messages.upsert', {
      type: 'append',
      messages: [stevePhoto(SENT_AT_SECONDS - HOUR_SECONDS)],
    });
    await transport.stop();

    expect(received).toEqual([]);
    expect(
      logLines.filter((line) => {
        return line.msg === 'command not executed';
      }),
    ).toMatchObject([{ reason: 'stale_append', text: '!listo' }]);
  });

  it('drops an appended message when the connection never dropped', async () => {
    socketAt(0).ev.emit('messages.upsert', {
      type: 'append',
      messages: [stevePhoto(Math.floor(Date.now() / 1000))],
    });
    await transport.stop();

    expect(received).toEqual([]);
  });
});
