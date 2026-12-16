import type { TimeZoneId } from '../types/identifiers.js';
import type { MemberSnapshot, ZoneSummary } from '../types/stats-types.js';
import { challengeDay } from './challenge-day.js';
import { toLocalDate } from './day-boundary.js';
import { buildDailyStatus } from './stats.js';
import { formatUtcOffset, utcOffsetMinutes } from './utc-offset.js';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

interface ZoneGroup {
  timeZone: TimeZoneId;
  snapshots: MemberSnapshot[];
}

function hoursLeftInDay(now: Date, offsetMinutes: number): number {
  const localMs = now.getTime() + offsetMinutes * MS_PER_MINUTE;
  const intoDay = ((localMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return Math.ceil((MS_PER_DAY - intoDay) / MS_PER_HOUR);
}

export function buildZoneSummaries(
  snapshots: readonly MemberSnapshot[],
  now: Date,
): ZoneSummary[] {
  const groups = new Map<number, ZoneGroup>();
  for (const snapshot of snapshots) {
    const timeZone = snapshot.member.timeZone;
    const offset = utcOffsetMinutes(timeZone, now);
    const group = groups.get(offset) ?? { timeZone, snapshots: [] };
    group.snapshots.push(snapshot);
    groups.set(offset, group);
  }
  return [...groups]
    .sort(([a], [b]) => {
      return a - b;
    })
    .map(([offset, group]) => {
      const status = buildDailyStatus(group.snapshots, now);
      return {
        offsetLabel: formatUtcOffset(offset),
        day: challengeDay(toLocalDate(now, group.timeZone)),
        hoursLeft: hoursLeftInDay(now, offset),
        done: status.done,
        pending: status.pending,
      };
    });
}
