import type { LocalDate } from '../types/identifiers.js';
import { addDays, compareLocalDates } from './day-boundary.js';

export interface StreakInput {
  submitted: readonly LocalDate[];
  excused: readonly LocalDate[];
  today: LocalDate;
}

export interface StreakSummary {
  current: number;
  longest: number;
  total: number;
  submittedToday: boolean;
}

function upTo(dates: readonly LocalDate[], today: LocalDate): Set<LocalDate> {
  return new Set(
    dates.filter((date) => {
      return compareLocalDates(date, today) <= 0;
    }),
  );
}

export function computeStreaks(input: StreakInput): StreakSummary {
  const submitted = upTo(input.submitted, input.today);
  const excused = upTo(input.excused, input.today);
  const submittedToday = submitted.has(input.today);

  let current = 0;
  let cursor = submittedToday ? input.today : addDays(input.today, -1);
  while (submitted.has(cursor) || excused.has(cursor)) {
    if (submitted.has(cursor)) {
      current += 1;
    }
    cursor = addDays(cursor, -1);
  }

  const covered = [...new Set([...submitted, ...excused])].sort(
    compareLocalDates,
  );
  let longest = 0;
  let run = 0;
  let previous: LocalDate | undefined;
  for (const date of covered) {
    if (previous === undefined || addDays(previous, 1) !== date) {
      run = 0;
    }
    if (submitted.has(date)) {
      run += 1;
    }
    longest = Math.max(longest, run);
    previous = date;
  }

  return { current, longest, total: submitted.size, submittedToday };
}
