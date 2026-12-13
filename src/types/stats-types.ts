import type { LocalDate } from './identifiers.js';
import type { Member } from './member-types.js';

export interface MemberSnapshot {
  member: Member;
  submitted: LocalDate[];
  excused: LocalDate[];
}

export interface RankingEntry {
  member: Member;
  current: number;
  longest: number;
  total: number;
  submittedToday: boolean;
  last7Days: number;
}

export interface DailyStatus {
  done: RankingEntry[];
  pending: RankingEntry[];
}
