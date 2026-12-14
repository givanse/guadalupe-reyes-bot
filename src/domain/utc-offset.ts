import type { TimeZoneId } from '../types/identifiers.js';

const LONG_OFFSET = /^GMT([+-])(\d{2}):(\d{2})$/;

export function utcOffsetLabel(timeZone: TimeZoneId, at: Date): string {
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
    return 'UTC+0';
  }
  const minutes = match[3] === '00' ? '' : `:${match[3]}`;
  return `UTC${match[1]}${Number(match[2])}${minutes}`;
}
