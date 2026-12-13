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
import { ADMIN_ONLY } from '../../src/messages/es.js';
import { CommandDateKind, CommandKind } from '../../src/types/command-types.js';
import type { CommandContext } from '../../src/types/command-types.js';
import type {
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import type { Member } from '../../src/types/member-types.js';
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

  function context(sender: Member, isAdmin = false): CommandContext {
    return {
      sender,
      isAdmin,
      now: clock.now(),
      repositories,
      message: {
        messageId: asMessageId(`ctx-${sender.id}`),
        sentAt: clock.now(),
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

  it('!yo reports current and longest streak, total, today and zone', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    submit(ana.id, [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-10',
      '2026-12-11',
    ]);

    const reply = runCommand({ kind: CommandKind.Me }, context(ana));

    expect(reply).toContain('Ana');
    expect(reply).toContain('2 días');
    expect(reply).toContain('4 días');
    expect(reply).toContain('6 días');
    expect(reply).toContain('2026-12-12');
    expect(reply).toContain('America/Mexico_City');
    expect(reply).toContain('todavía no');
    expect(reply).toContain('Manda !listo');
  });

  it('!yo says today is done after a submission today', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    submit(ana.id, ['2026-12-12']);

    const reply = runCommand({ kind: CommandKind.Me }, context(ana));

    expect(reply).toContain('1 día');
    expect(reply).not.toContain('todavía no');
    expect(reply).not.toContain('!listo');
  });

  it('!stats reports done today of N, the top streak and the last 7 days', () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    const beto = register('5215522222222@s.whatsapp.net', 'Beto');
    register('5215533333333@s.whatsapp.net', 'Carla');
    submit(ana.id, ['2026-12-01', '2026-12-11', '2026-12-12']);
    submit(beto.id, ['2026-12-09', '2026-12-10', '2026-12-11']);

    const reply = runCommand({ kind: CommandKind.Stats }, context(ana));

    expect(reply).toContain('1 de 3');
    expect(reply).toContain('Beto con 3 días');
    expect(reply).toContain('5 registros');
  });

  it('!ranking lists members by current streak with totals, capped at 16', () => {
    const members = Array.from({ length: 17 }, (_unused, index) => {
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

    expect(lines).toHaveLength(16);
    expect(lines[0]).toMatch(/^1\. Primo 01: 3 días .*3 en total/);
    expect(lines[1]).toMatch(/^2\. Primo 00: 1 día .*2 en total/);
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
    const yoAt = memberHelp.indexOf('!yo');
    expect(listoAt).toBeGreaterThanOrEqual(0);
    expect(listoAt).toBeLessThan(yoAt);
    expect(memberHelp).not.toContain('cualquier');
    expect(memberHelp).toContain('!yo');
    expect(memberHelp).toContain('!zona');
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
        memberReference: 'Kenji',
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
      memberReference: 'Ana',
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
});
