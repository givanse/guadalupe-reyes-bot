import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import {
  buildSummaryText,
  runSummary,
  scheduleSummary,
} from '../../src/scheduler/summary-job.js';
import type { SummaryDeps } from '../../src/scheduler/summary-job.js';
import type {
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import type { Member } from '../../src/types/member-types.js';
import type { MemberSnapshot } from '../../src/types/stats-types.js';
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
const MEXICO = timeZone('America/Mexico_City');
const TOKYO = timeZone('Asia/Tokyo');

function member(
  id: string,
  displayName: string,
  zone: TimeZoneId = MEXICO,
): Member {
  return { id: asMemberId(id), displayName, timeZone: zone };
}

function snapshot(
  target: Member,
  submitted: readonly string[],
): MemberSnapshot {
  return {
    member: target,
    label: target.displayName,
    submitted: submitted.map(day),
    excused: [],
  };
}

function section(text: string, heading: string): string {
  const start = text.indexOf(heading);
  if (start === -1) {
    throw new Error(`missing section ${heading}`);
  }
  const end = text.indexOf('\n\n', start);
  return text.slice(start, end === -1 ? undefined : end);
}

describe('buildSummaryText', () => {
  const now = new Date('2026-12-12T18:00:00.000Z');
  const ana = member('5215511111111@s.whatsapp.net', 'Ana');
  const beto = member('5215522222222@s.whatsapp.net', 'Beto');
  const carla = member('5215533333333@s.whatsapp.net', 'Carla');
  const dani = member('5215544444444@s.whatsapp.net', 'Dani');
  const kenji = member('819011111111@s.whatsapp.net', 'Kenji', TOKYO);

  it('lists who is done with streaks, who is pending and the top 3 streaks', () => {
    const text = buildSummaryText(
      [
        snapshot(ana, ['2026-12-10', '2026-12-11', '2026-12-12']),
        snapshot(beto, [
          '2026-12-08',
          '2026-12-09',
          '2026-12-10',
          '2026-12-11',
        ]),
        snapshot(carla, ['2026-12-12']),
        snapshot(dani, ['2026-12-11', '2026-12-12']),
      ],
      now,
      MEXICO,
    );

    expect(text).toContain('📋 Resumen del día – UTC-6');

    const done = section(text, '✅');
    expect(done).toContain('3 de 4');
    expect(done).toContain('Ana (3 días)');
    expect(done).toContain('Carla (1 día)');
    expect(done).toContain('Dani (2 días)');
    expect(done).not.toContain('Beto');

    const pending = section(text, '⏳');
    expect(pending).toContain('Beto');
    expect(pending).not.toMatch(/Ana|Carla|Dani/);

    const top = section(text, '🔥').split('\n').slice(1);
    expect(top).toEqual([
      '1. Beto: 4 días',
      '2. Ana: 3 días',
      '3. Dani: 2 días',
    ]);
  });

  it('uses each member zone to decide what today is', () => {
    const text = buildSummaryText(
      [snapshot(ana, ['2026-12-12']), snapshot(kenji, ['2026-12-12'])],
      now,
      MEXICO,
    );

    expect(section(text, '✅')).toContain('Ana');
    expect(section(text, '⏳')).toContain('Kenji');
  });

  it('leaves out members without a current streak from the top', () => {
    const text = buildSummaryText(
      [snapshot(ana, []), snapshot(beto, [])],
      now,
      MEXICO,
    );

    const top = section(text, '🔥');
    expect(top).not.toMatch(/Ana|Beto/);
    expect(section(text, '⏳')).toContain('Ana, Beto');
  });
});

describe('runSummary', () => {
  let database: AppDatabase;
  let repositories: Repositories;
  let clock: FakeClock;
  let sender: RecordingSender;
  let deps: SummaryDeps;

  function register(id: string, displayName: string): MemberId {
    return repositories.members.registerOrTouch({
      id: asMemberId(id),
      displayName,
      defaultTimeZone: MEXICO,
    }).id;
  }

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
    clock = new FakeClock(new Date('2026-12-12T18:00:00.000Z'));
    sender = new RecordingSender();
    deps = {
      repositories,
      clock,
      sender,
      config: { groupId: GROUP, summaryTimeZone: MEXICO },
      logger: pino({ level: 'silent' }),
    };
  });

  afterEach(() => {
    database.close();
    vi.useRealTimers();
  });

  it('posts one message to the group with stored members', async () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    register('5215522222222@s.whatsapp.net', 'Beto');
    repositories.submissions.record({
      memberId: ana,
      localDate: day('2026-12-12'),
      messageId: asMessageId('m1'),
      submittedAt: clock.now(),
    });

    await runSummary(deps);

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.chatId).toBe(GROUP);
    const text = sender.sent[0]?.text ?? '';
    expect(text).toContain('📋 Resumen del día – UTC-6');
    expect(section(text, '✅')).toContain('5215511111111 (1 día)');
    expect(section(text, '⏳')).toContain('5215522222222');
  });

  it('uses a registered alias in the posted summary', async () => {
    const ana = register('5215511111111@s.whatsapp.net', 'Ana');
    register('5215522222222@s.whatsapp.net', 'Beto');
    repositories.aliases.set('Red Fox', '5215511111111');
    repositories.submissions.record({
      memberId: ana,
      localDate: day('2026-12-12'),
      messageId: asMessageId('m1'),
      submittedAt: clock.now(),
    });

    await runSummary(deps);

    const text = sender.sent[0]?.text ?? '';
    expect(section(text, '✅')).toContain('Red Fox (1 día)');
    expect(section(text, '⏳')).toContain('5215522222222');
  });

  it('does not post when the group has no members', async () => {
    await runSummary(deps);

    expect(sender.sent).toEqual([]);
  });

  it('scheduleSummary posts on the cron tick until stopped', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-12T18:00:00.000Z') });
    register('5215511111111@s.whatsapp.net', 'Ana');

    const scheduled = scheduleSummary({
      ...deps,
      cronExpression: '* * * * * *',
      timeZone: MEXICO,
    });
    await vi.advanceTimersByTimeAsync(1500);
    scheduled.stop();
    const postedWhileRunning = sender.sent.length;
    await vi.advanceTimersByTimeAsync(5000);

    expect(postedWhileRunning).toBeGreaterThanOrEqual(1);
    expect(sender.sent).toHaveLength(postedWhileRunning);
  });
});
