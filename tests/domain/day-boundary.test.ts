import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareLocalDates,
  toLocalDate,
} from '../../src/domain/day-boundary.js';
import type { LocalDate, TimeZoneId } from '../../src/types/identifiers.js';

function zone(value: string): TimeZoneId {
  return value as TimeZoneId;
}

function day(value: string): LocalDate {
  return value as LocalDate;
}

describe('toLocalDate', () => {
  it.each([
    ['UTC', '2026-12-12T23:59:59.999Z', '2026-12-12'],
    ['UTC', '2026-12-13T00:00:00.000Z', '2026-12-13'],
    ['Asia/Dubai', '2026-12-12T19:59:59.999Z', '2026-12-12'],
    ['Asia/Dubai', '2026-12-12T20:00:00.000Z', '2026-12-13'],
    ['Pacific/Auckland', '2026-12-12T10:59:59.999Z', '2026-12-12'],
    ['Pacific/Auckland', '2026-12-12T11:00:00.000Z', '2026-12-13'],
    ['America/Montevideo', '2026-12-13T02:59:59.999Z', '2026-12-12'],
    ['America/Montevideo', '2026-12-13T03:00:00.000Z', '2026-12-13'],
  ])('in %s maps %s to %s around local midnight', (tz, instant, expected) => {
    expect(toLocalDate(new Date(instant), zone(tz))).toBe(expected);
  });

  it('maps the same instant to different dates in different zones', () => {
    const instant = new Date('2026-12-12T22:00:00.000Z');
    expect(toLocalDate(instant, zone('UTC'))).toBe('2026-12-12');
    expect(toLocalDate(instant, zone('America/Montevideo'))).toBe('2026-12-12');
    expect(toLocalDate(instant, zone('Asia/Dubai'))).toBe('2026-12-13');
  });

  it('puts date line zones two calendar days apart for the same instant', () => {
    const instant = new Date('2026-12-12T10:30:00.000Z');
    expect(toLocalDate(instant, zone('Pacific/Kiritimati'))).toBe('2026-12-13');
    expect(toLocalDate(instant, zone('Pacific/Pago_Pago'))).toBe('2026-12-11');
  });

  it.each([
    ['2026-03-08T04:59:59.999Z', '2026-03-07'],
    ['2026-03-08T05:00:00.000Z', '2026-03-08'],
    ['2026-03-09T03:59:59.999Z', '2026-03-08'],
    ['2026-03-09T04:00:00.000Z', '2026-03-09'],
  ])(
    'handles the spring forward day in America/New_York: %s is %s',
    (instant, expected) => {
      expect(toLocalDate(new Date(instant), zone('America/New_York'))).toBe(
        expected,
      );
    },
  );

  it.each([
    ['2026-11-01T03:59:59.999Z', '2026-10-31'],
    ['2026-11-01T04:00:00.000Z', '2026-11-01'],
    ['2026-11-02T04:59:59.999Z', '2026-11-01'],
    ['2026-11-02T05:00:00.000Z', '2026-11-02'],
  ])(
    'handles the fall back day in America/New_York: %s is %s',
    (instant, expected) => {
      expect(toLocalDate(new Date(instant), zone('America/New_York'))).toBe(
        expected,
      );
    },
  );

  it('handles a leap day and the local rollover out of it', () => {
    expect(toLocalDate(new Date('2028-02-29T12:00:00.000Z'), zone('UTC'))).toBe(
      '2028-02-29',
    );
    expect(
      toLocalDate(new Date('2028-02-29T20:00:00.000Z'), zone('Asia/Dubai')),
    ).toBe('2028-03-01');
  });

  it('rolls into the new year in a zone ahead of UTC', () => {
    expect(
      toLocalDate(new Date('2026-12-31T20:00:00.000Z'), zone('Asia/Dubai')),
    ).toBe('2027-01-01');
    expect(toLocalDate(new Date('2026-12-31T20:00:00.000Z'), zone('UTC'))).toBe(
      '2026-12-31',
    );
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-12', 0, '2026-12-12'],
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-02-01', -1, '2026-01-31'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2028-02-29', 365, '2029-02-28'],
    ['2026-12-12', 30, '2027-01-11'],
    ['2026-12-12', -365, '2025-12-12'],
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-11-01', 1, '2026-11-02'],
  ])('%s plus %i days is %s', (date, days, expected) => {
    expect(addDays(day(date), days)).toBe(expected);
  });
});

describe('compareLocalDates', () => {
  it('orders dates chronologically', () => {
    expect(
      compareLocalDates(day('2026-12-11'), day('2026-12-12')),
    ).toBeLessThan(0);
    expect(
      compareLocalDates(day('2027-01-01'), day('2026-12-31')),
    ).toBeGreaterThan(0);
    expect(compareLocalDates(day('2026-12-12'), day('2026-12-12'))).toBe(0);
  });
});
