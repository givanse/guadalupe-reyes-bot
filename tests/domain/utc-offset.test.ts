import { describe, expect, it } from 'vitest';
import { parseTimeZoneId } from '../../src/domain/identifiers.js';
import {
  utcOffsetLabel,
  utcOffsetMinutes,
} from '../../src/domain/utc-offset.js';

const WINTER = new Date('2026-12-14T12:00:00.000Z');
const SUMMER = new Date('2026-07-14T12:00:00.000Z');

function zone(value: string): NonNullable<ReturnType<typeof parseTimeZoneId>> {
  const parsed = parseTimeZoneId(value);
  if (parsed === null) {
    throw new Error('bad fixture');
  }
  return parsed;
}

describe('utcOffsetLabel', () => {
  it.each([
    ['UTC', WINTER, 'UTC+0'],
    ['America/Mexico_City', WINTER, 'UTC-6'],
    ['Asia/Kolkata', WINTER, 'UTC+5:30'],
    ['-06:00', WINTER, 'UTC-6'],
    ['+05:30', SUMMER, 'UTC+5:30'],
    ['Europe/Madrid', WINTER, 'UTC+1'],
    ['Europe/Madrid', SUMMER, 'UTC+2'],
  ])('writes %s on %s as %s', (id, at, label) => {
    expect(utcOffsetLabel(zone(id), at)).toBe(label);
  });
});

describe('utcOffsetMinutes', () => {
  it.each([
    ['UTC', 0],
    ['America/Mexico_City', -360],
    ['Asia/Kolkata', 330],
    ['-06:00', -360],
  ])('reads %s as %i minutes', (id, minutes) => {
    expect(utcOffsetMinutes(zone(id), WINTER)).toBe(minutes);
  });
});
