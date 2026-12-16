import { describe, expect, it } from 'vitest';
import { asMemberId, parseTimeZoneId } from '../../src/domain/identifiers.js';
import { buildZoneSummaries } from '../../src/domain/zone-summary.js';
import type { LocalDate, TimeZoneId } from '../../src/types/identifiers.js';
import type { MemberSnapshot } from '../../src/types/stats-types.js';

function timeZone(value: string): TimeZoneId {
  const parsed = parseTimeZoneId(value);
  if (parsed === null) {
    throw new Error(`bad time zone ${value}`);
  }
  return parsed;
}

function snapshot(
  name: string,
  zone: string,
  submitted: readonly string[],
): MemberSnapshot {
  return {
    member: {
      id: asMemberId(`${name}@s.whatsapp.net`),
      displayName: name,
      timeZone: timeZone(zone),
    },
    label: name,
    submitted: submitted as LocalDate[],
    excused: [],
  };
}

describe('buildZoneSummaries', () => {
  const now = new Date('2026-12-16T23:00:00.000Z');

  it('groups members by UTC offset in ascending order', () => {
    const zones = buildZoneSummaries(
      [
        snapshot('Kenji', 'Asia/Dhaka', []),
        snapshot('Ana', 'America/Mexico_City', []),
        snapshot('Beto', '-06:00', []),
        snapshot('Carla', 'America/Bogota', []),
      ],
      now,
    );

    expect(
      zones.map((zone) => {
        return zone.offsetLabel;
      }),
    ).toEqual(['UTC-6', 'UTC-5', 'UTC+6']);
    expect(
      zones[0]?.pending.map((entry) => {
        return entry.label;
      }),
    ).toEqual(['Ana', 'Beto']);
  });

  it('reports hours left in each zone and flags zones on the next day', () => {
    const zones = buildZoneSummaries(
      [
        snapshot('Ana', 'America/Mexico_City', ['2026-12-16']),
        snapshot('Bogota', 'America/Bogota', []),
        snapshot('Kenji', 'Asia/Dhaka', []),
      ],
      now,
    );

    expect(
      zones.map((zone) => {
        return [zone.day, zone.hoursLeft];
      }),
    ).toEqual([
      [5, 7],
      [5, 6],
      [6, 19],
    ]);
  });

  it('rounds partial hours up so the summary run reads as a whole hour', () => {
    const justAfter = new Date('2026-12-16T23:00:00.500Z');

    const zones = buildZoneSummaries(
      [snapshot('Ana', 'America/Mexico_City', [])],
      justAfter,
    );

    expect(zones[0]?.hoursLeft).toBe(7);
  });

  it('returns nothing when there are no members', () => {
    expect(buildZoneSummaries([], now)).toEqual([]);
  });
});
