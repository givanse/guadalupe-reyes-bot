import type { Clock } from '../clock.js';

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

export class SimClock implements Clock {
  private current: Date;

  constructor(initial: Date = new Date()) {
    this.current = new Date(initial.getTime());
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  set(instant: Date): void {
    this.current = new Date(instant.getTime());
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * MS_PER_MINUTE);
  }

  advanceDays(days: number): void {
    this.current = new Date(this.current.getTime() + days * MS_PER_DAY);
  }
}
