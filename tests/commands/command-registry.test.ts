import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../../src/commands/command-registry.js';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import {
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import {
  ADMIN_ONLY,
  invalidCommand,
  streakStatus,
} from '../../src/messages/es.js';
import {
  AliasTargetKind,
  CommandDateKind,
  CommandKind,
  CommandParseError,
  MemberTargetKind,
} from '../../src/types/command-types.js';
import type { CommandContext } from '../../src/types/command-types.js';
import type {
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import type { Member } from '../../src/types/member-types.js';
import { ChatKind } from '../../src/types/whatsapp-types.js';
import { FakeClock } from '../helpers/fake-clock.js';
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

const MEXICO = timeZone('America/Mexico_City');

describe('command registry', () => {
  let database: AppDatabase;
  let repositories: Repositories;
  let clock: FakeClock;

  function register(id: string, displayName: string): Member {
    return repositories.members.registerOrTouch({
      id: asMemberId(id),
      displayName,
      defaultTimeZone: MEXICO,
    });
  }

  function submit(memberId: MemberId, dates: readonly string[]): void {
    for (const date of dates) {
      repositories.submissions.record({
        memberId,
        localDate: day(date),
        messageId: asMessageId(`${memberId}-${date}`),
        submittedAt: clock.now(),
      });
    }
  }

  function context(
    sender: Member,
    isAdmin = false,
    mentionedIds: MemberId[] = [],
  ): CommandContext {
    return {
      sender,
      isAdmin,
      now: clock.now(),
      repositories,
      react: () => {
        return undefined;
      },
      attach: () => {
        return undefined;
      },
      message: {
        messageId: asMessageId(`ctx-${sender.id}`),
        sentAt: clock.now(),
        chatKind: ChatKind.Group,
        mentionedIds,
      },
    };
  }

  function requireReply(reply: string | null): string {
    if (reply === null) {
      throw new Error('expected a reply');
    }
    return reply;
  }

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
    clock = new FakeClock(new Date('2026-12-12T18:00:00.000Z'));
  });

  afterEach(() => {
    database.close();
  });

  it('!racha reports the current streak', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    submit(ana.id, [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-10',
      '2026-12-11',
    ]);

    const reply = runCommand({ kind: CommandKind.Streak }, context(ana));

    expect(reply).toBe(streakStatus('Ana', 2));
  });

  it('!racha counts today when the member submitted today', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    submit(ana.id, ['2026-12-11', '2026-12-12']);

    const reply = runCommand({ kind: CommandKind.Streak }, context(ana));

    expect(reply).toBe(streakStatus('Ana', 2));
  });

  it('!racha reports zero when the member never checked in', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');

    const reply = runCommand({ kind: CommandKind.Streak }, context(ana));

    expect(reply).toBe(streakStatus('Ana', 0));
  });

  it('!ranking lists members by current streak with totals and lists every member', () => {
    const members = Array.from({ length: 20 }, (_unused, index) => {
      return register(
        `52155${String(index).padStart(8, '0')}@s.whatsapp.net`,
        `Primo ${String(index).padStart(2, '0')}`,
      );
    });
    const [first, second] = members;
    if (first === undefined || second === undefined) {
      throw new Error('missing members');
    }
    submit(second.id, ['2026-12-10', '2026-12-11', '2026-12-12']);
    submit(first.id, ['2026-12-01', '2026-12-12']);

    const lines = requireReply(
      runCommand({ kind: CommandKind.Ranking }, context(first)),
    )
      .split('\n')
      .filter((line) => {
        return /^\d+\. /.test(line);
      });

    expect(lines).toHaveLength(20);
    expect(lines[0]).toMatch(/^1\. 3 total 3 racha 5215500000001$/);
    expect(lines[1]).toMatch(/^2\. 2 total 1 racha 5215500000000$/);
  });

  it('!ayuda shows admin commands only to admins', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');

    const memberHelp = requireReply(
      runCommand({ kind: CommandKind.Help }, context(ana)),
    );
    const adminHelp = requireReply(
      runCommand({ kind: CommandKind.Help }, context(ana, true)),
    );

    const listoAt = memberHelp.indexOf('!listo');
    const rachaAt = memberHelp.indexOf('!racha');
    expect(listoAt).toBeGreaterThanOrEqual(0);
    expect(listoAt).toBeLessThan(rachaAt);
    expect(memberHelp).not.toContain('cualquier');
    expect(memberHelp).toContain('!racha');
    expect(memberHelp).not.toContain('!yo');
    expect(memberHelp).not.toContain('!stats');
    expect(memberHelp).toContain('!zona');
    expect(memberHelp).toContain('!alias apodo número');
    expect(memberHelp).toContain('vincula un apodo a tu número');
    expect(memberHelp).not.toContain('!agregar');
    expect(adminHelp).toContain('!agregar');
    expect(adminHelp).toContain('!borrar');
    expect(adminHelp).toContain('!excusar');
  });

  it('resolves hoy against the target member zone, not the sender zone', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    const tokyo = register('819011111111@s.whatsapp.net', 'Kenji');
    repositories.members.setTimeZone(tokyo.id, timeZone('Asia/Tokyo'));

    runCommand(
      {
        kind: CommandKind.AddSubmission,
        member: { kind: MemberTargetKind.Reference, reference: 'Kenji' },
        date: { kind: CommandDateKind.Today },
      },
      context(admin, true),
    );

    expect(repositories.submissions.listDatesByMember().get(tokyo.id)).toEqual([
      '2026-12-13',
    ]);
  });

  it('refuses every admin command for non-admins', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const args = {
      member: { kind: MemberTargetKind.Reference, reference: 'Ana' },
      date: { kind: CommandDateKind.Today },
    } as const;

    expect(
      runCommand({ kind: CommandKind.Excuse, ...args }, context(ana)),
    ).toBe(ADMIN_ONLY);
    expect(
      runCommand({ kind: CommandKind.AddSubmission, ...args }, context(ana)),
    ).toBe(ADMIN_ONLY);
    expect(
      runCommand({ kind: CommandKind.RemoveSubmission, ...args }, context(ana)),
    ).toBe(ADMIN_ONLY);
    expect(repositories.submissions.listDatesByMember().size).toBe(0);
    expect(repositories.excusedDays.listDatesByMember().size).toBe(0);
  });

  it('!info lists every member as alias, name, number and time zone for an admin', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    register('5215511111111@s.whatsapp.net', 'Ana');
    repositories.aliases.set('red fox', '5215511111111');
    repositories.aliases.set('zorro', '5215511111111');

    const reply = requireReply(
      runCommand({ kind: CommandKind.Info }, context(admin, true)),
    );

    expect(reply).toBe(
      [
        '*Grupo* (2 miembros)',
        '',
        'zorro',
        'Ana',
        '5215511111111',
        'UTC-6',
        '',
        '',
        'Papá',
        '5215500000000',
        'UTC-6',
      ].join('\n'),
    );
  });

  it('!info is refused for a member who is not an admin', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');

    expect(runCommand({ kind: CommandKind.Info }, context(ana))).toBe(
      ADMIN_ONLY,
    );
  });

  it('links an alias to the sender phone', () => {
    const ana = register('5215511111111:7@s.whatsapp.net', 'Ana');

    const reply = runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(ana),
    );

    expect(reply).toBe('Listo: "red fox" ahora apunta a +5215511111111.');
    expect(repositories.aliases.findByAlias('red fox')).toEqual({
      alias: 'red fox',
      phone: '5215511111111',
    });
  });

  it('links an alias to an explicit phone', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');

    const reply = runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Phone, phone: '5215522222222' },
      },
      context(ana),
    );

    expect(reply).toBe('Listo: "red fox" ahora apunta a +5215522222222.');
    expect(repositories.aliases.findByAlias('red fox')?.phone).toBe(
      '5215522222222',
    );
  });

  it('treats the same alias and phone as success', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const beto = register('5215522222222@s.whatsapp.net', 'Beto');
    runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(ana),
    );

    const reply = runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Phone, phone: '5215511111111' },
      },
      context(beto),
    );

    expect(reply).toBe('Listo: "red fox" ahora apunta a +5215511111111.');
    expect(repositories.aliases.findByAlias('red fox')?.phone).toBe(
      '5215511111111',
    );
  });

  it('refuses to retarget an alias when the sender is not an admin', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const beto = register('5215522222222@s.whatsapp.net', 'Beto');
    runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(ana),
    );

    const reply = runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(beto),
    );

    expect(reply).toBe(
      'El apodo "red fox" ya apunta a otro número. Solo un administrador puede cambiarlo.',
    );
    expect(repositories.aliases.findByAlias('red fox')?.phone).toBe(
      '5215511111111',
    );
  });

  it('lets an admin point an alias at a different phone', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(ana),
    );

    const reply = runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Phone, phone: '5215522222222' },
      },
      context(admin, true),
    );

    expect(reply).toBe('Listo: "red fox" ahora apunta a +5215522222222.');
    expect(repositories.aliases.findByAlias('red fox')?.phone).toBe(
      '5215522222222',
    );
  });

  it('excuses the member the admin mentions', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');

    const reply = runCommand(
      {
        kind: CommandKind.Excuse,
        member: { kind: MemberTargetKind.Mention },
        date: { kind: CommandDateKind.Today },
      },
      context(admin, true, [ana.id]),
    );

    expect(reply).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
    expect(repositories.excusedDays.listDatesByMember().get(ana.id)).toEqual([
      '2026-12-12',
    ]);
  });

  it('adds and removes a day for the member the admin mentions', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const mention = {
      member: { kind: MemberTargetKind.Mention },
      date: { kind: CommandDateKind.Today },
    } as const;

    runCommand(
      { kind: CommandKind.AddSubmission, ...mention },
      context(admin, true, [ana.id]),
    );

    expect(repositories.submissions.listDatesByMember().get(ana.id)).toEqual([
      '2026-12-12',
    ]);

    runCommand(
      { kind: CommandKind.RemoveSubmission, ...mention },
      context(admin, true, [ana.id]),
    );

    expect(
      repositories.submissions.listDatesByMember().get(ana.id) ?? [],
    ).toEqual([]);
  });

  it('asks for a mention when the command has none', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');

    expect(
      runCommand(
        {
          kind: CommandKind.RemoveSubmission,
          member: { kind: MemberTargetKind.Mention },
          date: { kind: CommandDateKind.Today },
        },
        context(admin, true),
      ),
    ).toBe(
      invalidCommand(
        CommandParseError.MissingMention,
        CommandKind.RemoveSubmission,
      ),
    );
  });

  it('reports a mentioned person the bot has not seen', () => {
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    const stranger = asMemberId('5215599999999@s.whatsapp.net');

    expect(
      runCommand(
        {
          kind: CommandKind.Excuse,
          member: { kind: MemberTargetKind.Mention },
          date: { kind: CommandDateKind.Today },
        },
        context(admin, true, [stranger]),
      ),
    ).toBe(
      'No encontré a un solo miembro que coincida con "5215599999999". Usa su nombre completo o su número.',
    );
  });

  it('excuses the member an alias points at', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Sender },
      },
      context(ana),
    );

    const reply = runCommand(
      {
        kind: CommandKind.Excuse,
        member: { kind: MemberTargetKind.Reference, reference: 'red fox' },
        date: { kind: CommandDateKind.Today },
      },
      context(admin, true),
    );

    expect(reply).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('does not let an alias beat a matching display name', () => {
    const named = register('5215511111111@s.whatsapp.net', 'red fox');
    const other = register('5215522222222@s.whatsapp.net', 'Beto');
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');
    runCommand(
      {
        kind: CommandKind.Alias,
        alias: 'red fox',
        target: { kind: AliasTargetKind.Phone, phone: '5215522222222' },
      },
      context(other),
    );

    const reply = runCommand(
      {
        kind: CommandKind.Excuse,
        member: { kind: MemberTargetKind.Reference, reference: 'red fox' },
        date: { kind: CommandDateKind.Today },
      },
      context(admin, true),
    );

    expect(reply).toBe(
      'Listo: red fox queda excusado el 2026-12-12. Su racha no se rompe.',
    );
    expect(repositories.excusedDays.listDatesByMember().get(named.id)).toEqual([
      '2026-12-12',
    ]);
    expect(repositories.excusedDays.listDatesByMember().has(other.id)).toBe(
      false,
    );
  });

  it('keeps the member-not-found reply when the alias phone is not registered', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const admin = register('5215500000000@s.whatsapp.net', 'Papá');

    expect(
      runCommand(
        {
          kind: CommandKind.Alias,
          alias: 'fantasma',
          target: { kind: AliasTargetKind.Phone, phone: '5215599999999' },
        },
        context(ana),
      ),
    ).toBe('Listo: "fantasma" ahora apunta a +5215599999999.');
    expect(
      runCommand(
        {
          kind: CommandKind.Excuse,
          member: { kind: MemberTargetKind.Reference, reference: 'fantasma' },
          date: { kind: CommandDateKind.Today },
        },
        context(admin, true),
      ),
    ).toBe(
      'No encontré a un solo miembro que coincida con "fantasma". Usa su nombre completo o su número.',
    );
  });

  it('asks for a number when the sender id has no usable phone', () => {
    const lid = register('abc@lid', 'Lid');

    expect(
      runCommand(
        {
          kind: CommandKind.Alias,
          alias: 'zorro',
          target: { kind: AliasTargetKind.Sender },
        },
        context(lid),
      ),
    ).toBe(invalidCommand(CommandParseError.InvalidPhone, CommandKind.Alias));
    expect(repositories.aliases.findByAlias('zorro')).toBeUndefined();
  });
});
