import { describe, expect, it } from 'vitest';
import { challengeDay } from '../../src/domain/challenge-day.js';
import type { LocalDate } from '../../src/types/identifiers.js';

describe('challengeDay', () => {
  it.each([
    ['2026-12-12', 1],
    ['2026-12-13', 2],
    ['2026-12-31', 20],
    ['2027-01-01', 21],
    ['2027-01-06', 26],
  ])('counts %s as day %i', (date, expected) => {
    expect(challengeDay(date as LocalDate)).toBe(expected);
  });

  it.each([
    ['2026-12-11', 1],
    ['2027-01-07', 26],
    ['2027-03-01', 26],
  ])('keeps %s within 1 and 26', (date, expected) => {
    expect(challengeDay(date as LocalDate)).toBe(expected);
  });
});
