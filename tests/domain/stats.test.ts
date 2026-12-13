import { describe, expect, it } from 'vitest';
import { buildDailyStatus, buildRanking } from '../../src/domain/stats.js';
import type {
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import type { Member } from '../../src/types/member-types.js';
import type {
  MemberSnapshot,
  RankingEntry,
} from '../../src/types/stats-types.js';

function member(id: string, displayName: string, timeZone = 'UTC'): Member {
  return {
    id: id as MemberId,
    displayName,
    timeZone: timeZone as TimeZoneId,
  };
}

function snapshot(
  who: Member,
  submitted: string[],
  excused: string[] = [],
): MemberSnapshot {
  return {
    member: who,
    submitted: submitted as LocalDate[],
    excused: excused as LocalDate[],
  };
}

function ids(entries: RankingEntry[]): string[] {
  return entries.map((entry) => {
    return entry.member.id;
  });
}

const NOON_UTC = new Date('2026-12-12T12:00:00.000Z');

describe('buildRanking', () => {
  it('sorts by current, then total, then display name in Spanish order, then id', () => {
    const snapshots = [
      snapshot(member('carla', 'Carla'), ['2026-12-12']),
      snapshot(member('ana-2', 'Ana'), [
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]),
      snapshot(member('zoe', 'Zoe'), [
        '2026-11-01',
        '2026-11-02',
        '2026-11-03',
        '2026-11-04',
        '2026-11-05',
        '2026-11-06',
        '2026-11-07',
        '2026-11-08',
        '2026-12-11',
        '2026-12-12',
      ]),
      snapshot(member('alvaro', 'Álvaro'), [
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]),
      snapshot(member('beto', 'Beto'), [
        '2026-12-01',
        '2026-12-02',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]),
      snapshot(member('ana-1', 'Ana'), [
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
      ]),
    ];

    expect(ids(buildRanking(snapshots, NOON_UTC))).toEqual([
      'beto',
      'alvaro',
      'ana-1',
      'ana-2',
      'zoe',
      'carla',
    ]);
  });

  it('reports each member stats against their own local today', () => {
    const now = new Date('2026-12-12T22:00:00.000Z');
    const utc = member('utc', 'Uno');
    const dubai = member('dubai', 'Dos', 'Asia/Dubai');
    const montevideo = member('mvd', 'Tres', 'America/Montevideo');

    const ranking = buildRanking(
      [
        snapshot(dubai, ['2026-12-12']),
        snapshot(utc, ['2026-12-12']),
        snapshot(montevideo, ['2026-12-13']),
      ],
      now,
    );

    expect(ranking).toEqual([
      {
        member: dubai,
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: false,
        last7Days: 1,
      },
      {
        member: utc,
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        last7Days: 1,
      },
      {
        member: montevideo,
        current: 0,
        longest: 0,
        total: 0,
        submittedToday: false,
        last7Days: 0,
      },
    ]);
  });

  it('treats the same date as pending on one side of the date line and future on the other', () => {
    const now = new Date('2026-12-12T10:30:00.000Z');
    const ahead = member('ahead', 'Kiri', 'Pacific/Kiritimati');
    const behind = member('behind', 'Pago', 'Pacific/Pago_Pago');

    const ranking = buildRanking(
      [snapshot(behind, ['2026-12-12']), snapshot(ahead, ['2026-12-12'])],
      now,
    );

    expect(
      ranking.map((entry) => {
        return [
          entry.member.id,
          entry.current,
          entry.total,
          entry.submittedToday,
        ];
      }),
    ).toEqual([
      ['ahead', 1, 1, false],
      ['behind', 0, 0, false],
    ]);
  });

  it('counts distinct submissions in the 7 local days ending today', () => {
    const ranking = buildRanking(
      [
        snapshot(member('edges', 'Edges'), [
          '2026-12-05',
          '2026-12-06',
          '2026-12-06',
          '2026-12-12',
          '2026-12-13',
        ]),
        snapshot(member('old', 'Old'), ['2026-11-30', '2026-12-01']),
      ],
      NOON_UTC,
    );

    expect(
      ranking.map((entry) => {
        return [entry.member.id, entry.last7Days];
      }),
    ).toEqual([
      ['edges', 2],
      ['old', 0],
    ]);
  });

  it('places the 7 day window on the member local today', () => {
    const now = new Date('2026-12-12T22:00:00.000Z');
    const [entry] = buildRanking(
      [
        snapshot(member('dubai', 'Dubai', 'Asia/Dubai'), [
          '2026-12-06',
          '2026-12-07',
          '2026-12-13',
        ]),
      ],
      now,
    );

    expect(entry?.last7Days).toBe(2);
  });
});

describe('buildDailyStatus', () => {
  it('splits members into done and pending, each in ranking order', () => {
    const now = new Date('2026-12-12T22:00:00.000Z');
    const status = buildDailyStatus(
      [
        snapshot(member('dario', 'Darío'), []),
        snapshot(member('ana', 'Ana'), ['2026-12-12']),
        snapshot(member('eva', 'Eva', 'Asia/Dubai'), ['2026-12-12']),
        snapshot(member('carla', 'Carla'), ['2026-12-11']),
        snapshot(member('beto', 'Beto'), [
          '2026-12-10',
          '2026-12-11',
          '2026-12-12',
        ]),
      ],
      now,
    );

    expect(ids(status.done)).toEqual(['beto', 'ana']);
    expect(ids(status.pending)).toEqual(['carla', 'eva', 'dario']);
  });

  it('returns empty lists when there are no members', () => {
    expect(buildDailyStatus([], NOON_UTC)).toEqual({ done: [], pending: [] });
  });
});
