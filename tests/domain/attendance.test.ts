import { describe, expect, it } from 'vitest';
import { attendanceDays } from '../../src/domain/attendance.js';
import { AttendanceStatus } from '../../src/types/attendance-types.js';
import type { LocalDate } from '../../src/types/identifiers.js';

function dates(...values: string[]): LocalDate[] {
  return values as LocalDate[];
}

const TODAY = '2026-12-15' as LocalDate;

function statuses(
  input: Parameters<typeof attendanceDays>[0],
): [string, AttendanceStatus][] {
  return attendanceDays(input).map((entry) => {
    return [entry.date, entry.status];
  });
}

describe('attendanceDays', () => {
  it('returns nothing when there are no submissions', () => {
    expect(
      attendanceDays({
        submitted: [],
        excused: dates('2026-12-14'),
        today: TODAY,
      }),
    ).toEqual([]);
  });

  it('runs from the first submission to today and marks skipped days as missed', () => {
    expect(
      statuses({
        submitted: dates('2026-12-12', '2026-12-13', '2026-12-15'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual([
      ['2026-12-12', AttendanceStatus.Checked],
      ['2026-12-13', AttendanceStatus.Checked],
      ['2026-12-14', AttendanceStatus.Missed],
      ['2026-12-15', AttendanceStatus.Checked],
    ]);
  });

  it('marks excused days and ignores excused days before the first submission', () => {
    expect(
      statuses({
        submitted: dates('2026-12-13', '2026-12-15'),
        excused: dates('2026-12-10', '2026-12-14'),
        today: TODAY,
      }),
    ).toEqual([
      ['2026-12-13', AttendanceStatus.Checked],
      ['2026-12-14', AttendanceStatus.Excused],
      ['2026-12-15', AttendanceStatus.Checked],
    ]);
  });

  it('omits today while it is still pending', () => {
    expect(
      statuses({
        submitted: dates('2026-12-13'),
        excused: [],
        today: TODAY,
      }),
    ).toEqual([
      ['2026-12-13', AttendanceStatus.Checked],
      ['2026-12-14', AttendanceStatus.Missed],
    ]);
  });

  it('shows today as excused when it is excused', () => {
    expect(
      statuses({
        submitted: dates('2026-12-14'),
        excused: dates('2026-12-15'),
        today: TODAY,
      }),
    ).toEqual([
      ['2026-12-14', AttendanceStatus.Checked],
      ['2026-12-15', AttendanceStatus.Excused],
    ]);
  });

  it('ignores dates after today', () => {
    expect(
      statuses({
        submitted: dates('2026-12-14', '2026-12-20'),
        excused: dates('2026-12-18'),
        today: TODAY,
      }),
    ).toEqual([['2026-12-14', AttendanceStatus.Checked]]);
  });

  it('crosses a month boundary one day at a time', () => {
    expect(
      statuses({
        submitted: dates('2026-12-31', '2027-01-02'),
        excused: [],
        today: '2027-01-02' as LocalDate,
      }),
    ).toEqual([
      ['2026-12-31', AttendanceStatus.Checked],
      ['2027-01-01', AttendanceStatus.Missed],
      ['2027-01-02', AttendanceStatus.Checked],
    ]);
  });
});
