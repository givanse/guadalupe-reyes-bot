import type { Clock } from '../../src/clock.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export class FakeClock implements Clock {
  private current: Date;

  constructor(initial: Date = new Date('2026-12-12T12:00:00.000Z')) {
    this.current = new Date(initial.getTime());
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  set(date: Date): void {
    this.current = new Date(date.getTime());
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  advanceDays(days: number): void {
    this.advanceMs(days * MS_PER_DAY);
  }
}
