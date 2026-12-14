import type { LocalDate, MemberId, TimeZoneId } from './identifiers.js';
import type { Member } from './member-types.js';
import type {
  Submission,
  SubmissionRecordResult,
} from './submission-types.js';

export interface RegisterMemberInput {
  id: MemberId;
  displayName: string;
  defaultTimeZone: TimeZoneId;
}

export interface MembersRepository {
  findById(id: MemberId): Member | undefined;
  findByReference(reference: string): Member | undefined;
  list(): Member[];
  registerOrTouch(input: RegisterMemberInput): Member;
  setTimeZone(id: MemberId, timeZone: TimeZoneId): void;
}

export interface AliasRecord {
  alias: string;
  phone: string;
}

export interface AliasesRepository {
  findByAlias(alias: string): AliasRecord | undefined;
  list(): AliasRecord[];
  set(alias: string, phone: string): void;
}

export interface SubmissionsRepository {
  record(submission: Submission): SubmissionRecordResult;
  remove(memberId: MemberId, localDate: LocalDate): boolean;
  listDatesByMember(): Map<MemberId, LocalDate[]>;
}

export interface ExcusedDaysRepository {
  add(memberId: MemberId, localDate: LocalDate): boolean;
  remove(memberId: MemberId, localDate: LocalDate): boolean;
  listDatesByMember(): Map<MemberId, LocalDate[]>;
}
