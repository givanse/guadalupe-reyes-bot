import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import {
  asDirectChatId,
  asGroupId,
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import { jidDigits } from '../../src/domain/jid.js';
import type { Logger } from '../../src/logger.js';
import {
  ADMIN_ONLY,
  alreadyCheckedIn,
  CHECK_IN_GROUP_ONLY,
  futureDate,
  help,
  memberNotFound,
  nothingToRemove,
  submissionAdded,
  submissionAlreadyExists,
  streakStatus,
  submissionRemoved,
  unsupportedInDirect,
} from '../../src/messages/es.js';
import type {
  ChatId,
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import { ChatKind, MessageKind } from '../../src/types/whatsapp-types.js';
import type {
  IncomingMessage,
  IncomingMessageHandler,
} from '../../src/types/whatsapp-types.js';
import { createAdminRegistry } from '../../src/whatsapp/admin-registry.js';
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
  reason?: string;
  text?: string;
}

class FailingSender {
  attempts = 0;

  sendText(): Promise<void> {
    this.attempts += 1;
    return Promise.reject(new Error('socket closed'));
  }

  sendFile(): Promise<void> {
    return Promise.resolve();
  }

  react(): Promise<void> {
    return Promise.resolve();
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
      chatId: GROUP,
      chatKind: ChatKind.Group,
      participant: ANA,
      senderId: ANA,
      senderName: 'Ana',
      kind: MessageKind.Text,
      text: '!listo',
      mentionedIds: [],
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

  function skippedCommands(): Pick<LogLine, 'reason' | 'text'>[] {
    return logLines
      .filter((line) => {
        return line.msg === 'command not executed';
      })
      .map((line) => {
        return { reason: line.reason, text: line.text };
      });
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
        defaultTimeZone: MEXICO,
      },
      admins: createAdminRegistry(new Set<MemberId>([ADMIN])),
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
    expect(sender.sent).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it('counts !listo with trailing text and does not echo that text', async () => {
    await handle(message({ text: '!listo hice pesas' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it.each([
    'Basket 2 hrs. !listo',
    'ya terminé !listo hoy',
    '!listo Basket 2 hrs.',
  ])('counts "%s" as a check-in and reacts', async (text) => {
    await handle(message({ text }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
    expect(sender.reactions[0]?.emoji).toBe('💪');
  });

  it('replies that today is already recorded and does not double count', async () => {
    await handle(message({ text: '!listo' }));
    clock.advanceMs(60 * 60 * 1000);
    await handle(message({ text: '!listo hice pesas' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([alreadyCheckedIn('Ana', 1)]);
    expect(
      sender.reactions.map((reaction) => {
        return reaction.emoji;
      }),
    ).toEqual(['💪', '🦉']);
  });

  it('stays silent when the same message id is delivered again', async () => {
    const first = message({ text: '!listo' });
    await handle(first);
    await handle(first);

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it('counts a photo whose caption is !listo', async () => {
    await handle(message({ kind: MessageKind.Media, text: '!listo' }));

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it('counts a photo whose caption is !listo plus text', async () => {
    await handle(
      message({ kind: MessageKind.Media, text: '!listo 45 min de bici' }),
    );

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it('counts a photo whose caption has !listo after other words', async () => {
    await handle(
      message({ kind: MessageKind.Media, text: 'Basket 2 hrs. !listo' }),
    );

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

  it('registers the sender of a photo with no caption without replying', async () => {
    await handle(message({ kind: MessageKind.Media, text: '' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
    expect(submittedDates(ANA)).toEqual([]);
    expect(sender.sent).toEqual([]);
  });

  it('registers the sender of a photo whose caption is not a command without replying', async () => {
    await handle(message({ kind: MessageKind.Media, text: 'mira la bici' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
    expect(submittedDates(ANA)).toEqual([]);
    expect(sender.sent).toEqual([]);
  });

  it('reports the streak including the new submission', async () => {
    clock.set(new Date('2026-12-10T18:00:00.000Z'));
    await handle(message());
    clock.set(new Date('2026-12-11T18:00:00.000Z'));
    await handle(message());
    clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await handle(message());
    await handle(message({ text: '!racha' }));

    expect(lastReply()).toContain('3 días');
  });

  it('ignores messages sent by the bot itself', async () => {
    await handle(message({ fromMe: true }));

    expect(repositories.members.list()).toEqual([]);
    expect(submittedDates(ANA)).toEqual([]);
    expect(sender.sent).toEqual([]);
  });

  it('ignores other groups and logs each unknown group id once', async () => {
    await handle(message({ chatId: OTHER_GROUP }));
    await handle(message({ chatId: OTHER_GROUP }));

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
    await handle(message({ senderName: '', text: '!racha' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
  });

  it('answers !racha for a member who has never checked in', async () => {
    await handle(message({ text: '!racha' }));

    expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
    expect(submittedDates(ANA)).toEqual([]);
    expect(lastReply()).toBe(streakStatus('Ana', 0));
  });

  it.each(['!Listo!', '!LISTO', '!listo💪', '!listo💪 hoy'])(
    'counts %s as a check-in',
    async (text) => {
      await handle(message({ text }));

      expect(submittedDates(ANA)).toEqual(['2026-12-12']);
      expect(sender.texts()).toEqual([]);
      expect(sender.reactions).toHaveLength(1);
    },
  );

  it.each([
    'hola a todos',
    '!listos',
    '!vamos',
    '!!! qué bien',
    'Basket 2 hrs. !listos',
    'hoy corrí 5k !yo',
  ])(
    'registers the sender of "%s" without recording a day or replying',
    async (text) => {
      await handle(message({ text }));

      expect(repositories.members.findById(ANA)?.displayName).toBe('Ana');
      expect(submittedDates(ANA)).toEqual([]);
      expect(sender.sent).toEqual([]);
    },
  );

  it('lists a member who only chats in !ranking with no streak', async () => {
    await handle(
      message({ senderId: BETO, senderName: 'Beto', text: 'hola a todos' }),
    );
    await handle(message({ text: '!listo' }));
    await handle(message({ text: '!ranking' }));

    expect(repositories.members.findById(BETO)?.displayName).toBe('Beto');
    expect(lastReply()).toContain(` 1  1   1  ${jidDigits(ANA)}`);
    expect(lastReply()).toContain(` 2  0   0  ${jidDigits(BETO)}`);
  });

  it('records a late message on the local day of sentAt, not the clock', async () => {
    clock.set(new Date('2026-12-13T06:00:00.000Z'));
    await handle(
      message({
        text: '!listo',
        sentAt: new Date('2026-12-13T05:30:00.000Z'),
      }),
    );

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(sender.texts()).toEqual([]);
    expect(sender.reactions).toHaveLength(1);
  });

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

    await handle(message({ text: '!listo' }));
    await handle(
      message({ senderId: BETO, senderName: 'Beto', text: '!listo' }),
    );

    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(submittedDates(BETO)).toEqual(['2026-12-13']);
  });

  it('lands the next message on the new zone date after !zona', async () => {
    clock.set(new Date('2026-12-12T16:00:00.000Z'));

    await handle(message({ text: '!zona Asia/Tokyo' }));
    await handle(message({ text: '!listo' }));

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
    await handle(message({ text: '!racha' }));

    expect(lastReply()).toContain('2 días');
  });

  it('adds and removes a submission with !agregar and !borrar', async () => {
    await handle(message({ text: '!racha' }));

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
    await handle(message({ text: '!racha' }));

    await adminSays('!agregar Ana 2026-12-13');

    expect(lastReply()).toBe(futureDate('Ana', day('2026-12-13')));
    expect(submittedDates(ANA)).toEqual([]);
  });

  it('lets an admin add their own day and a later !listo does not double count', async () => {
    await adminSays('!agregar Papá hoy');

    expect(submittedDates(ADMIN)).toEqual(['2026-12-12']);
    await adminSays('!listo');
    expect(submittedDates(ADMIN)).toEqual(['2026-12-12']);
    expect(lastReply()).toBe(alreadyCheckedIn('Papá', 1));
  });

  it('reports unknown and ambiguous member references', async () => {
    await handle(message({ text: '!racha' }));
    await handle(
      message({
        senderId: asMemberId('5215533333333@s.whatsapp.net'),
        senderName: 'Ana',
        text: '!racha',
      }),
    );

    await adminSays('!excusar Ana hoy');
    expect(lastReply()).toBe(memberNotFound('Ana'));

    await adminSays('!excusar Zoe hoy');
    expect(lastReply()).toBe(memberNotFound('Zoe'));

    expect(repositories.excusedDays.listDatesByMember().size).toBe(0);
  });

  it('keeps the submission and does not throw when sending fails', async () => {
    const failing = new FailingSender();
    const failingHandle = createMessageHandler({
      config: {
        groupId: GROUP,
        defaultTimeZone: MEXICO,
      },
      admins: createAdminRegistry(new Set<MemberId>()),
      repositories,
      clock,
      sender: failing,
      logger,
    });

    await failingHandle(message());
    await expect(failingHandle(message())).resolves.toBeUndefined();

    expect(failing.attempts).toBe(1);
    expect(submittedDates(ANA)).toEqual(['2026-12-12']);
    expect(
      logLines.some((line) => {
        return line.level >= 50;
      }),
    ).toBe(true);
  });

  describe('check-in reaction', () => {
    it('reacts to the check-in message with a flexed biceps', async () => {
      const checkIn = message({ text: '!listo' });
      await handle(checkIn);

      expect(sender.reactions).toEqual([
        {
          target: {
            messageId: checkIn.messageId,
            chatId: GROUP,
            participant: ANA,
          },
          emoji: '💪',
        },
      ]);
    });

    it('reacts with an owl to every repeated check-in on the same day', async () => {
      await handle(message({ text: '!listo' }));
      sender.reactions.length = 0;

      const second = message({ text: '!listo' });
      const third = message({ text: '!listo otra vez' });
      await handle(second);
      await handle(third);

      expect(sender.reactions).toEqual([
        {
          target: {
            messageId: second.messageId,
            chatId: GROUP,
            participant: ANA,
          },
          emoji: '🦉',
        },
        {
          target: {
            messageId: third.messageId,
            chatId: GROUP,
            participant: ANA,
          },
          emoji: '🦉',
        },
      ]);
    });

    it('does not react to other commands', async () => {
      await handle(message({ text: '!racha' }));
      await handle(message({ text: '!ranking' }));

      expect(sender.reactions).toEqual([]);
    });
  });

  describe('reply routing', () => {
    function destinations(): ChatId[] {
      return sender.sent.map((entry) => {
        return entry.chatId;
      });
    }

    it('sends the streak to the sender and not to the group', async () => {
      await handle(message({ text: '!listo' }));
      await handle(message({ text: '!racha' }));

      expect(sender.sent).toEqual([
        { chatId: ANA, text: streakStatus('Ana', 1) },
      ]);
    });

    it('sends the ranking to the group', async () => {
      await handle(message({ text: '!ranking' }));

      expect(destinations()).toEqual([GROUP]);
    });

    it.each(['!racha', '!ayuda', '!zona UTC', '!alias rojo'])(
      'sends the reply to %s to the sender',
      async (text) => {
        await handle(message({ text }));

        expect(destinations()).toEqual([ANA]);
      },
    );

    it('sends an admin command reply to the admin', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await adminSays('!borrar Ana hoy');

      expect(sender.sent).toEqual([
        {
          chatId: ADMIN,
          text: submissionRemoved('Ana', day('2026-12-12')),
        },
      ]);
    });

    it('sends a usage error for an admin command to the admin', async () => {
      await adminSays('!excusar');

      expect(destinations()).toEqual([ADMIN]);
    });

    it('sends the admin refusal to the non-admin', async () => {
      await handle(message({ text: '!borrar Ana hoy' }));

      expect(sender.sent).toEqual([{ chatId: ANA, text: ADMIN_ONLY }]);
    });
  });

  describe('direct messages', () => {
    function direct(
      senderId: MemberId,
      text: string,
      overrides: Partial<IncomingMessage> = {},
    ): IncomingMessage {
      return message({
        chatId: asDirectChatId(senderId),
        chatKind: ChatKind.Direct,
        participant: null,
        senderId,
        senderName: 'Papá',
        text,
        ...overrides,
      });
    }

    describe('ranking csv', () => {
      it('sends the file to the sender by direct message when asked in the group', async () => {
        await handle(message({ text: '!listo' }));

        await handle(message({ text: '!ranking-csv' }));

        expect(sender.files).toHaveLength(1);
        expect(sender.files[0]?.chatId).toBe(ANA);
        expect(sender.files[0]?.file.fileName).toBe('ranking-2026-12-12.csv');
        expect(sender.texts()).toEqual([]);
      });

      it('sends the file in the same chat when asked by direct message', async () => {
        await handle(message({ text: '!listo' }));

        await handle(direct(ANA, '!ranking-csv', { senderName: 'Ana' }));

        expect(
          sender.files.map((sent) => {
            return sent.chatId;
          }),
        ).toEqual([ANA]);
      });
    });

    it('runs an admin command from an admin and replies in that chat', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ADMIN, '!borrar Ana hoy'));

      expect(submittedDates(ANA)).toEqual([]);
      expect(sender.sent).toEqual([
        {
          chatId: ADMIN,
          text: submissionRemoved('Ana', day('2026-12-12')),
        },
      ]);
    });

    it('ignores a direct message from a stranger and logs the sender once', async () => {
      await handle(direct(ANA, '!racha'));
      await handle(direct(ANA, '!racha'));

      expect(repositories.members.list()).toEqual([]);
      expect(submittedDates(ANA)).toEqual([]);
      expect(sender.sent).toEqual([]);
      expect(
        logLines.filter((line) => {
          return line.msg.startsWith('ignoring direct message');
        }),
      ).toHaveLength(1);
    });

    it('answers !racha in a direct message from a known member', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!racha', { senderName: 'Ana' }));

      expect(sender.sent).toEqual([
        { chatId: ANA, text: streakStatus('Ana', 1) },
      ]);
    });

    it('changes the time zone with !zona in a direct message from a known member', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!zona Asia/Dubai', { senderName: 'Ana' }));

      expect(repositories.members.findById(ANA)?.timeZone).toBe('Asia/Dubai');
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]?.chatId).toBe(ANA);
      expect(lastReply()).toContain('Asia/Dubai');
    });

    it('links an alias to the sender phone with !alias in a direct message from a known member', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!alias rojo', { senderName: 'Ana' }));

      expect(repositories.aliases.findByAlias('rojo')?.phone).toBe(
        '5215511111111',
      );
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]?.chatId).toBe(ANA);
    });

    it('answers !ranking in a direct message from a known member', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!ranking', { senderName: 'Ana' }));

      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]?.chatId).toBe(ANA);
      expect(lastReply()).toContain('🏆 Ranking');
    });

    it('says !listo is only available in the group for a non-admin member in a direct message', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;
      sender.reactions.length = 0;

      await handle(direct(ANA, '!listo', { senderName: 'Ana' }));

      expect(sender.sent).toEqual([{ chatId: ANA, text: CHECK_IN_GROUP_ONLY }]);
      expect(sender.reactions).toEqual([]);
    });

    it('says !listo is only available in the group for an admin in a direct message', async () => {
      await handle(direct(ADMIN, '!listo'));

      expect(submittedDates(ADMIN)).toEqual([]);
      expect(sender.sent).toEqual([
        { chatId: ADMIN, text: CHECK_IN_GROUP_ONLY },
      ]);
      expect(sender.reactions).toEqual([]);
      expect(skippedCommands()).toEqual([
        { reason: 'unsupported_in_direct', text: '!listo' },
      ]);
    });

    it.each(['!excusar Ana hoy', '!agregar Ana ayer', '!borrar Ana hoy'])(
      'refuses %s in a direct message from a member who is not an admin',
      async (text) => {
        await handle(message({ text: '!listo' }));
        sender.sent.length = 0;

        await handle(direct(ANA, text, { senderName: 'Ana' }));

        expect(sender.sent).toEqual([{ chatId: ANA, text: ADMIN_ONLY }]);
        expect(submittedDates(ANA)).toEqual(['2026-12-12']);
        expect(repositories.excusedDays.listDatesByMember().get(ANA)).toBe(
          undefined,
        );
      },
    );

    it.each([
      ['!excusar Ana ayer', 'excused'],
      ['!agregar Ana ayer', 'added'],
    ])(
      'runs %s from an admin in a direct message and replies there',
      async (text) => {
        await handle(message({ text: '!listo' }));
        sender.sent.length = 0;

        await handle(direct(ADMIN, text));

        expect(sender.sent).toHaveLength(1);
        expect(sender.sent[0]?.chatId).toBe(ADMIN);
        expect(sender.sent[0]?.text).not.toBe(ADMIN_ONLY);
        expect(sender.sent[0]?.text).not.toContain('mensaje privado');
      },
    );

    it('shows an admin the admin commands and a member only the direct message commands', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ADMIN, '!ayuda'));
      await handle(direct(ANA, '!ayuda', { senderName: 'Ana' }));

      expect(sender.sent).toEqual([
        { chatId: ADMIN, text: help(true, ChatKind.Direct) },
        { chatId: ANA, text: help(false, ChatKind.Direct) },
      ]);
      expect(sender.sent[0]?.text).toContain('!excusar');
      expect(sender.sent[1]?.text).not.toContain('!excusar');
    });

    it('does not record a !listo sent in a direct message from a member', async () => {
      await handle(message({ text: '!racha' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!listo', { senderName: 'Ana' }));

      expect(submittedDates(ANA)).toEqual([]);
      expect(sender.sent).toEqual([{ chatId: ANA, text: CHECK_IN_GROUP_ONLY }]);
    });

    it('shows a member the direct message help for !ayuda', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, '!ayuda', { senderName: 'Ana' }));

      expect(sender.sent).toEqual([
        { chatId: ANA, text: help(false, ChatKind.Direct) },
      ]);
      expect(lastReply()).not.toContain('!listo');
    });

    it('says a message that is not a command is unsupported and shows the help', async () => {
      await handle(message({ text: '!listo' }));
      sender.sent.length = 0;

      await handle(direct(ANA, 'hola', { senderName: 'Ana' }));
      await handle(direct(ADMIN, 'hola'));

      expect(sender.sent).toEqual([
        { chatId: ANA, text: unsupportedInDirect(false) },
        { chatId: ADMIN, text: unsupportedInDirect(true) },
      ]);
    });

    it('stays silent for a message that is not a command from a stranger', async () => {
      await handle(direct(BETO, 'hola'));

      expect(sender.sent).toEqual([]);
    });

    it('ignores direct messages sent by the bot itself', async () => {
      await handle(direct(ADMIN, '!ayuda', { fromMe: true }));

      expect(sender.sent).toEqual([]);
    });

    it('logs a !listo a member sends in a direct message', async () => {
      await handle(message({ text: 'hola' }));
      await handle(direct(ANA, '!listo', { senderName: 'Ana' }));

      expect(skippedCommands()).toEqual([
        { reason: 'unsupported_in_direct', text: '!listo' },
      ]);
    });
  });

  describe('skipped command log', () => {
    it.each([
      ['!vamos', 'unknown_command'],
      ['!alias', 'invalid_arguments'],
      ['!agregar Ana hoy', 'admin_only'],
    ])('logs "%s" from the group as %s', async (text, reason) => {
      await handle(message({ text }));

      expect(skippedCommands()).toEqual([{ reason, text }]);
    });

    it('logs a command from a group that is not GROUP_ID', async () => {
      await handle(message({ chatId: OTHER_GROUP }));

      expect(skippedCommands()).toEqual([
        { reason: 'ignored_chat', text: '!listo' },
      ]);
    });

    it.each(['!listo', '!racha', 'hola a todos'])(
      'logs nothing for "%s"',
      async (text) => {
        await handle(message({ text }));

        expect(skippedCommands()).toEqual([]);
      },
    );
  });
});
