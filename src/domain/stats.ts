import type {
  DailyStatus,
  MemberSnapshot,
  RankingEntry,
} from '../types/stats-types.js';
import { addDays, compareLocalDates, toLocalDate } from './day-boundary.js';
import { computeStreaks } from './streaks.js';

function toEntry(snapshot: MemberSnapshot, now: Date): RankingEntry {
  const today = toLocalDate(now, snapshot.member.timeZone);
  const streaks = computeStreaks({
    submitted: snapshot.submitted,
    excused: snapshot.excused,
    today,
  });
  const windowStart = addDays(today, -6);
  const last7Days = new Set(
    snapshot.submitted.filter((date) => {
      return (
        compareLocalDates(date, windowStart) >= 0 &&
        compareLocalDates(date, today) <= 0
      );
    }),
  ).size;
  return { member: snapshot.member, ...streaks, last7Days };
}

function compareEntries(a: RankingEntry, b: RankingEntry): number {
  if (a.current !== b.current) {
    return b.current - a.current;
  }
  if (a.total !== b.total) {
    return b.total - a.total;
  }
  const byName = a.member.displayName.localeCompare(b.member.displayName, 'es');
  if (byName !== 0) {
    return byName;
  }
  if (a.member.id < b.member.id) {
    return -1;
  }
  if (a.member.id > b.member.id) {
    return 1;
  }
  return 0;
}

export function buildRanking(
  snapshots: readonly MemberSnapshot[],
  now: Date,
): RankingEntry[] {
  return snapshots
    .map((snapshot) => {
      return toEntry(snapshot, now);
    })
    .sort(compareEntries);
}

export function buildDailyStatus(
  snapshots: readonly MemberSnapshot[],
  now: Date,
): DailyStatus {
  const ranking = buildRanking(snapshots, now);
  return {
    done: ranking.filter((entry) => {
      return entry.submittedToday;
    }),
    pending: ranking.filter((entry) => {
      return !entry.submittedToday;
    }),
  };
}
