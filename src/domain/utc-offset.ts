import type { TimeZoneId } from '../types/identifiers.js';

const LONG_OFFSET = /^GMT([+-])(\d{2}):(\d{2})$/;
const MINUTES_PER_HOUR = 60;

export function utcOffsetMinutes(timeZone: TimeZoneId, at: Date): number {
  const part = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(at)
    .find((candidate) => {
      return candidate.type === 'timeZoneName';
    });
  const match = LONG_OFFSET.exec(part?.value ?? '');
  if (match === null) {
    return 0;
  }
  const magnitude = Number(match[2]) * MINUTES_PER_HOUR + Number(match[3]);
  return match[1] === '-' ? -magnitude : magnitude;
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const magnitude = Math.abs(offsetMinutes);
  const hours = Math.floor(magnitude / MINUTES_PER_HOUR);
  const minutes = magnitude % MINUTES_PER_HOUR;
  const minutesPart =
    minutes === 0 ? '' : `:${String(minutes).padStart(2, '0')}`;
  return `UTC${sign}${hours}${minutesPart}`;
}

export function utcOffsetLabel(timeZone: TimeZoneId, at: Date): string {
  return formatUtcOffset(utcOffsetMinutes(timeZone, at));
}
