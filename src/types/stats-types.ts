import type { LocalDate } from './identifiers.js';
import type { Member } from './member-types.js';

export interface MemberSnapshot {
  member: Member;
  label: string;
  submitted: LocalDate[];
  excused: LocalDate[];
}

export interface RankingEntry {
  member: Member;
  label: string;
  current: number;
  longest: number;
  total: number;
  submittedToday: boolean;
}

export interface DailyStatus {
  done: RankingEntry[];
  pending: RankingEntry[];
}

export interface ZoneSummary {
  offsetLabel: string;
  day: number;
  hoursLeft: number;
  done: RankingEntry[];
  pending: RankingEntry[];
}
