import { AttendanceStatus } from '../types/attendance-types.js';
import type { AttendanceDay } from '../types/attendance-types.js';
import type { LocalDate } from '../types/identifiers.js';
import { addDays, compareLocalDates } from './day-boundary.js';

export interface AttendanceInput {
  submitted: readonly LocalDate[];
  excused: readonly LocalDate[];
  today: LocalDate;
}

function upTo(dates: readonly LocalDate[], today: LocalDate): Set<LocalDate> {
  return new Set(
    dates.filter((date) => {
      return compareLocalDates(date, today) <= 0;
    }),
  );
}

export function attendanceDays(input: AttendanceInput): AttendanceDay[] {
  const submitted = upTo(input.submitted, input.today);
  const excused = upTo(input.excused, input.today);
  const first = [...submitted].sort(compareLocalDates)[0];
  if (first === undefined) {
    return [];
  }
  const result: AttendanceDay[] = [];
  for (
    let date = first;
    compareLocalDates(date, input.today) <= 0;
    date = addDays(date, 1)
  ) {
    if (submitted.has(date)) {
      result.push({ date, status: AttendanceStatus.Checked });
    } else if (excused.has(date)) {
      result.push({ date, status: AttendanceStatus.Excused });
    } else if (date !== input.today) {
      result.push({ date, status: AttendanceStatus.Missed });
    }
  }
  return result;
}
