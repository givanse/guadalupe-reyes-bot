import type { LocalDate } from './identifiers.js';

export enum AttendanceStatus {
  Checked = 'checked',
  Missed = 'missed',
  Excused = 'excused',
}

export interface AttendanceDay {
  date: LocalDate;
  status: AttendanceStatus;
}
