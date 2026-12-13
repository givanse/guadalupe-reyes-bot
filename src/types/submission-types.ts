import type { LocalDate, MemberId, MessageId } from './identifiers.js';

export interface Submission {
  memberId: MemberId;
  localDate: LocalDate;
  messageId: MessageId;
  submittedAt: Date;
}

export enum SubmissionRecordResult {
  Recorded = 'recorded',
  AlreadySubmittedForDay = 'already_submitted_for_day',
  DuplicateMessage = 'duplicate_message',
}
