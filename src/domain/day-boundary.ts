import type { LocalDate, TimeZoneId } from '../types/identifiers.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const formatters = new Map<TimeZoneId, Intl.DateTimeFormat>();

function formatterFor(timeZone: TimeZoneId): Intl.DateTimeFormat {
  const existing = formatters.get(timeZone);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  formatters.set(timeZone, created);
  return created;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

export function toLocalDate(instant: Date, timeZone: TimeZoneId): LocalDate {
  let year = '';
  let month = '';
  let day = '';
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type === 'year') {
      year = part.value;
    } else if (part.type === 'month') {
      month = part.value;
    } else if (part.type === 'day') {
      day = part.value;
    }
  }
  return `${pad(Number(year), 4)}-${month}-${day}` as LocalDate;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split('-').map(Number);
  const base = new Date(0);
  base.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day ?? 1);
  const shifted = new Date(base.getTime() + days * MS_PER_DAY);
  return `${pad(shifted.getUTCFullYear(), 4)}-${pad(shifted.getUTCMonth() + 1, 2)}-${pad(shifted.getUTCDate(), 2)}` as LocalDate;
}

function toUtcMillis(date: LocalDate): number {
  const [year, month, day] = date.split('-').map(Number);
  const base = new Date(0);
  base.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day ?? 1);
  return base.getTime();
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcMillis(to) - toUtcMillis(from)) / MS_PER_DAY);
}

export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}
