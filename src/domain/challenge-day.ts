import type { LocalDate } from '../types/identifiers.js';
import { daysBetween } from './day-boundary.js';

export const CHALLENGE_START = '2026-12-12' as LocalDate;
export const CHALLENGE_TOTAL_DAYS = 26;

export function challengeDay(today: LocalDate): number {
  const day = daysBetween(CHALLENGE_START, today) + 1;
  return Math.min(Math.max(day, 1), CHALLENGE_TOTAL_DAYS);
}
