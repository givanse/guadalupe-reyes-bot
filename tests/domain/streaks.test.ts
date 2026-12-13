import { describe, expect, it } from 'vitest';
import { computeStreaks } from '../../src/domain/streaks.js';
import type { LocalDate } from '../../src/types/identifiers.js';

function days(...values: string[]): LocalDate[] {
  return values as LocalDate[];
}

const TODAY = '2026-12-12' as LocalDate;

describe('computeStreaks', () => {
  it('returns zeros for an empty history', () => {
    expect(
      computeStreaks({ submitted: [], excused: [], today: TODAY }),
    ).toEqual({ current: 0, longest: 0, total: 0, submittedToday: false });
  });

  it('counts a single submission today', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-12'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 1, longest: 1, total: 1, submittedToday: true });
  });

  it('counts a consecutive run ending today', () => {
    expect(
      computeStreaks({
        submitted: days(
          '2026-12-08',
          '2026-12-09',
          '2026-12-10',
          '2026-12-11',
          '2026-12-12',
        ),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 5, longest: 5, total: 5, submittedToday: true });
  });

  it('breaks the run at a missed day', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 2, longest: 2, total: 4, submittedToday: true });
  });

  it('counts duplicate dates once', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-11', '2026-12-11', '2026-12-12', '2026-12-12'),
        excused: days('2026-12-10', '2026-12-10'),
        today: TODAY,
      }),
    ).toEqual({ current: 2, longest: 2, total: 2, submittedToday: true });
  });

  it('accepts unsorted input', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-12', '2026-12-08', '2026-12-10', '2026-12-11'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 3, longest: 3, total: 4, submittedToday: true });
  });

  it('keeps yesterday alive while today is still pending', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-09', '2026-12-10', '2026-12-11'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 3, longest: 3, total: 3, submittedToday: false });
  });

  it('extends the streak when today is submitted', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 4, longest: 4, total: 4, submittedToday: true });
  });

  it('drops the current streak to 0 when yesterday was missed and today is pending', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-09', '2026-12-10'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 0, longest: 2, total: 2, submittedToday: false });
  });

  it('bridges a run across an excused day without counting it', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12'),
        excused: days('2026-12-10'),
        today: TODAY,
      }),
    ).toEqual({ current: 4, longest: 4, total: 4, submittedToday: true });
  });

  it('adds nothing for excused days at the end of the walk', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-09'),
        excused: days('2026-12-10', '2026-12-11'),
        today: TODAY,
      }),
    ).toEqual({ current: 1, longest: 1, total: 1, submittedToday: false });
  });

  it('keeps the streak when today is excused and yesterday was submitted', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-10', '2026-12-11'),
        excused: days('2026-12-12'),
        today: TODAY,
      }),
    ).toEqual({ current: 2, longest: 2, total: 2, submittedToday: false });
  });

  it('counts a submitted day that is also excused once', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-11', '2026-12-12'),
        excused: days('2026-12-12'),
        today: TODAY,
      }),
    ).toEqual({ current: 2, longest: 2, total: 2, submittedToday: true });
  });

  it('gives 0 for an excused-only history', () => {
    expect(
      computeStreaks({
        submitted: [],
        excused: days('2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'),
        today: TODAY,
      }),
    ).toEqual({ current: 0, longest: 0, total: 0, submittedToday: false });
  });

  it('does not join runs whose excused day sits next to a gap', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-01', '2026-12-04'),
        excused: days('2026-12-03'),
        today: TODAY,
      }),
    ).toEqual({ current: 0, longest: 1, total: 2, submittedToday: false });
  });

  it('reports an older longer run as longest', () => {
    expect(
      computeStreaks({
        submitted: days(
          '2026-12-01',
          '2026-12-02',
          '2026-12-03',
          '2026-12-04',
          '2026-12-05',
          '2026-12-10',
          '2026-12-11',
          '2026-12-12',
        ),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 3, longest: 5, total: 8, submittedToday: true });
  });

  it('uses the excused bridge for the longest run too', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-01', '2026-12-02', '2026-12-04', '2026-12-11'),
        excused: days('2026-12-03'),
        today: TODAY,
      }),
    ).toEqual({ current: 1, longest: 3, total: 4, submittedToday: false });
  });

  it('runs across a year boundary', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'),
        excused: [],
        today: '2027-01-02' as LocalDate,
      }),
    ).toEqual({ current: 4, longest: 4, total: 4, submittedToday: true });
  });

  it('runs through a leap day', () => {
    expect(
      computeStreaks({
        submitted: days('2028-02-28', '2028-02-29', '2028-03-01'),
        excused: [],
        today: '2028-03-01' as LocalDate,
      }),
    ).toEqual({ current: 3, longest: 3, total: 3, submittedToday: true });
  });

  it('treats Feb 28 and Mar 1 as consecutive in a non-leap year', () => {
    expect(
      computeStreaks({
        submitted: days('2027-02-28', '2027-03-01'),
        excused: [],
        today: '2027-03-01' as LocalDate,
      }),
    ).toEqual({ current: 2, longest: 2, total: 2, submittedToday: true });
  });

  it('ignores dates after today', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'),
        excused: days('2026-12-15'),
        today: TODAY,
      }),
    ).toEqual({ current: 2, longest: 2, total: 2, submittedToday: true });
  });

  it('gives zeros when only future dates exist', () => {
    expect(
      computeStreaks({
        submitted: days('2026-12-13', '2026-12-14'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual({ current: 0, longest: 0, total: 0, submittedToday: false });
  });
});
