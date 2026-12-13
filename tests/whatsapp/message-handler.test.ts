import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import {
  asGroupId,
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import type { Logger } from '../../src/logger.js';
import {
  ADMIN_ONLY,
  futureDate,
  memberNotFound,
  nothingToRemove,
  submissionAdded,
  submissionAlreadyExists,
  submissionRecorded,
  submissionRemoved,
} from '../../src/messages/es.js';
import type {
  GroupId,
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import { MessageKind } from '../../src/types/whatsapp-types.js';
import type {
  IncomingMessage,
  IncomingMessageHandler,
} from '../../src/types/whatsapp-types.js';
import { createMessageHandler } from '../../src/whatsapp/message-handler.js';
import { FakeClock } from '../helpers/fake-clock.js';
import { RecordingSender } from '../helpers/recording-sender.js';
import { createTestDatabase } from '../helpers/test-db.js';

function timeZone(value: string): TimeZoneId {
  const parsed = parseTimeZoneId(value);
  if (parsed === null) {
    throw new Error(`bad time zone ${value}`);
  }
  return parsed;
}

function day(value: string): LocalDate {
  const parsed = parseLocalDate(value);
  if (parsed === null) {
    throw new Error(`bad date ${value}`);
  }
  return parsed;
}

const GROUP = asGroupId('120363000000000001@g.us');
const OTHER_GROUP = asGroupId('120363000000000002@g.us');
const MEXICO = timeZone('America/Mexico_City');
const ADMIN = asMemberId('5215500000000@s.whatsapp.net');
const ANA = asMemberId('5215511111111@s.whatsapp.net');
const BETO = asMemberId('5215522222222@s.whatsapp.net');

interface LogLine {
  level: number;
  msg: string;
  groupId?: string;
}

class FailingSender {
  attempts = 0;

  sendText(): Promise<void> {
    this.attempts += 1;
    return Promise.reject(new Error('socket closed'));
  }
}

describe('message handler', () => {
  let database: AppDatabase;
  let repositories: Repositories;
  let clock: FakeClock;
  let sender: RecordingSender;
  let logLines: LogLine[];
  let logger: Logger;
  let handle: IncomingMessageHandler;
  let messageCounter: number;

  function message(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
    messageCounter += 1;
    return {
      messageId: asMessageId(`msg-${messageCounter}`),
      groupId: GROUP,
      senderId: ANA,
      senderName: 'Ana',
      kind: MessageKind.Text,
      text: 'listo, 30 minutos de bici',
      sentAt: clock.now(),
      fromMe: false,
      ...overrides,
    };
  }

  function submittedDates(memberId: MemberId): LocalDate[] {
    return repositories.submissions.listDatesByMember().get(memberId) ?? [];
  }

  function adminSays(text: string): Promise<void> {
    return handle(message({ senderId: ADMIN, senderName: 'Papá', text }));
  }

  function lastReply(): string {
    return sender.texts().at(-1) ?? '';
  }

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
    clock = new FakeClock(new Date('2026-12-12T18:00:00.000Z'));
    sender = new RecordingSender();
    logLines = [];
    logger = pino(
      { level: 'info' },
      {
        write(line: string) {
          logLines.push(JSON.parse(line) as LogLine);
        },
      },
    );
    messageCounter = 0;
    handle = createMessageHandler({
      config: {
        groupId: GROUP,
        adminIds: new Set<MemberId>([ADMIN]),
        defaultTimeZone: MEXICO,
      },
      repositories,
      clock,
      sender,
      logger,
    });
  });

  afterEach(() => {
    database.close();
  });

  it('registers a first-time sender, counts the message and replies once', async () => {
    await handle(message());

    expect(repositories.members.findById(ANA)).toEqual({
      id: ANA,
      displayName: 'Ana',
      timeZone: MEXICO,
    });
    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.groupId).toBe(GROUP);
    expect(sender.sent[0]?.text).toContain('Ana');
    expect(sender.sent[0]?.text).toContain('1 día');
  });

  it('stays silent and does not double count a second message the same day', async () => {
    await handle(message());
    clock.advanceMs(60 * 60 * 1000);
    await handle(message({ text: 'y también estiramientos' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.sent).toHaveLength(1);
  });

  it('counts a media message with an empty caption', async () => {
    await handle(message({ kind: MessageKind.Media, text: '' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.sent).toHaveLength(1);
  });

  it('reports the streak including the new submission', async () => {
    clock.set(new Date('2026-12-10T18:00:00.000Z'));
    await handle(message());
    clock.set(new Date('2026-12-11T18:00:00.000Z'));
    await handle(message());
    clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await handle(message());

    expect(lastReply()).toContain('3 días');
  });

  it('ignores messages sent by the bot itself', async () => {
    await handle(message({ fromMe: true }));

    expect(repositories.members.list()).toEqual([]);
    expect(submittedDates(ANA)).toEqual([]);
    expect(sender.sent).toEqual([]);
  });

  it('ignores other groups and logs each unknown group id once', async () => {
    await handle(message({ groupId: OTHER_GROUP }));
    await handle(message({ groupId: OTHER_GROUP }));

    expect(repositories.members.list()).toEqual([]);
    expect(sender.sent).toEqual([]);
    expect(
      logLines.filter((line) => {
        return line.groupId === OTHER_GROUP;
      }),
    ).toHaveLength(1);
  });

  it('falls back to the JID digits when the sender has no name', async () => {
    await handle(message({ senderName: '' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe(
      '5215511111111',
    );
  });

  it('keeps the stored name when a later message has no sender name', async () => {
    await handle(message());
    await handle(message({ senderName: '', text: '!yo' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
  });

  it('does not count a command as a submission', async () => {
    await handle(message({ text: '!yo' }));

    expect(submittedDates(ANA)).toEqual([]);
    expect(sender.sent).toHaveLength(1);
    expect(lastReply()).toContain('Ana');
  });

  it.each(['!!! qué bien', '!vamos que se puede'])(
    'counts "%s" as a submission with the normal reply',
    async (text) => {
      await handle(message({ text }));

      expect(submittedDates(ANA)).toEqual(['2026-12-12']);
      expect(sender.texts()).toEqual([submissionRecorded('Ana', 1)]);
    },
  );

  it('replies with the usage line to an invalid command', async () => {
    await handle(message({ text: '!zona Mars/Olympus' }));

    expect(lastReply()).toContain('!zona');
    expect(repositories.members.findById(ANA)?.timeZone).toBe(MEXICO);
    expect(submittedDates(ANA)).toEqual([]);
  });

  it('assigns the local day of each member around midnight', async () => {
    await handle(
      message({
        senderId: BETO,
        senderName: 'Beto',
        text: '!zona Europe/Madrid',
      }),
    );
    clock.set(new Date('2026-12-13T05:30:00.000Z'));

    await handle(message());
    await handle(message({ senderId: BETO, senderName: 'Beto' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(submittedDates(BETO)).toEqual(['2026-12-13']);
  });

  it('lands the next message on the new zone date after !zona', async () => {
    clock.set(new Date('2026-12-12T16:00:00.000Z'));

    await handle(message({ text: '!zona Asia/Tokyo' }));
    await handle(message());

    expect(sender.texts()[0]).toContain('Asia/Tokyo');
    expect(sender.texts()[0]).toContain('2026-12-13');
    expect(repositories.members.findById(ANA)?.timeZone).toBe('Asia/Tokyo');
    expect(submittedDates(ANA)).toEqual(['2026-12-13']);
  });

  it('refuses admin commands from non-admins', async () => {
    await handle(message({ text: '!agregar Ana hoy' }));

    expect(sender.texts()).toEqual([ADMIN_ONLY]);
    expect(submittedDates(ANA)).toEqual([]);
  });

  it('keeps a streak alive across a day excused by an admin', async () => {
    clock.set(new Date('2026-12-10T18:00:00.000Z'));
    await handle(message());
    clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await adminSays('!excusar Ana ayer');

    expect(repositories.excusedDays.listDatesByMember().get(ANA)).toEqual([
      '2026-12-11',
    ]);

    await handle(message());

    expect(lastReply()).toContain('2 días');
  });

  it('adds and removes a submission with !agregar and !borrar', async () => {
    await handle(message({ text: '!yo' }));

    await adminSays('!agregar Ana ayer');
    expect(lastReply()).toBe(submissionAdded('Ana', day('2026-12-11')));
    expect(submittedDates(ANA)).toEqual(['2026-12-11']);

    await adminSays('!agregar Ana 2026-12-11');
    expect(lastReply()).toBe(submissionAlreadyExists('Ana', day('2026-12-11')));
    expect(submittedDates(ANA)).toEqual(['2026-12-11']);

    await adminSays('!borrar ana ayer');
    expect(lastReply()).toBe(submissionRemoved('Ana', day('2026-12-11')));
    expect(submittedDates(ANA)).toEqual([]);

    await adminSays('!borrar Ana ayer');
    expect(lastReply()).toBe(nothingToRemove('Ana', day('2026-12-11')));

    await adminSays('!agregar Ana ayer');
    expect(submittedDates(ANA)).toEqual(['2026-12-11']);
  });

  it('refuses to add a submission in the future of the target member', async () => {
    await handle(message({ text: '!yo' }));

    await adminSays('!agregar Ana 2026-12-13');

    expect(lastReply()).toBe(futureDate('Ana', day('2026-12-13')));
    expect(submittedDates(ANA)).toEqual([]);
  });

  it('lets an admin add their own day without double counting a later message', async () => {
    await adminSays('!agregar Papá hoy');

    expect(submittedDates(ADMIN)).toEqual(['2026-12-12']);
    await adminSays('ya hice mi rutina');
    expect(submittedDates(ADMIN)).toEqual(['2026-12-12']);
  });

  it('reports unknown and ambiguous member references', async () => {
    await handle(message({ text: '!yo' }));
    await handle(
      message({
        senderId: asMemberId('5215533333333@s.whatsapp.net'),
        senderName: 'Ana',
        text: '!yo',
      }),
    );

    await adminSays('!excusar Ana hoy');
    expect(lastReply()).toBe(memberNotFound('Ana'));

    await adminSays('!excusar Zoe hoy');
    expect(lastReply()).toBe(memberNotFound('Zoe'));

    expect(repositories.excusedDays.listDatesByMember().size).toBe(0);
  });

  it('echoes the sender id exactly as received with !id', async () => {
    const lid = asMemberId('204958372615938@lid');

    await handle(message({ senderId: lid, text: '!id' }));

    expect(lastReply()).toContain('204958372615938@lid');
  });

  it('keeps the submission and does not throw when sending fails', async () => {
    const failing = new FailingSender();
    const failingHandle = createMessageHandler({
      config: {
        groupId: GROUP,
        adminIds: new Set<MemberId>(),
        defaultTimeZone: MEXICO,
      },
      repositories,
      clock,
      sender: failing,
      logger,
    });

    await expect(failingHandle(message())).resolves.toBeUndefined();

    expect(failing.attempts).toBe(1);
    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(
      logLines.some((line) => {
        return line.level >= 50;
      }),
    ).toBe(true);
  });

  it('routes replies to the configured group', async () => {
    await handle(message({ text: '!ayuda' }));

    expect(
      sender.sent.map((entry): GroupId => {
        return entry.groupId;
      }),
    ).toEqual([GROUP]);
  });
});
