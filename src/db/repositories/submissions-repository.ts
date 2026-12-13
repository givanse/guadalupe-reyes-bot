import { and, asc, eq } from 'drizzle-orm';
import { asMemberId, parseLocalDate } from '../../domain/identifiers.js';
import type { LocalDate, MemberId } from '../../types/identifiers.js';
import type { SubmissionsRepository } from '../../types/repository-types.js';
import {
  SubmissionRecordResult,
  type Submission,
} from '../../types/submission-types.js';
import type { AppDatabase } from '../client.js';
import { submissions } from '../schema.js';

interface MemberDateRow {
  memberId: string;
  localDate: string;
}

export function groupDatesByMember(
  rows: readonly MemberDateRow[],
): Map<MemberId, LocalDate[]> {
  const grouped = new Map<MemberId, LocalDate[]>();
  for (const row of rows) {
    const localDate = parseLocalDate(row.localDate);
    if (localDate === null) {
      throw new Error(
        `Stored local date "${row.localDate}" for member ${row.memberId} is invalid`,
      );
    }
    const memberId = asMemberId(row.memberId);
    const dates = grouped.get(memberId) ?? [];
    dates.push(localDate);
    grouped.set(memberId, dates);
  }
  return grouped;
}

export function createSubmissionsRepository(
  database: AppDatabase,
): SubmissionsRepository {
  const { orm } = database;

  function record(submission: Submission): SubmissionRecordResult {
    return orm.transaction((tx) => {
      const sameMessage = tx
        .select({ messageId: submissions.messageId })
        .from(submissions)
        .where(eq(submissions.messageId, submission.messageId))
        .get();
      if (sameMessage !== undefined) {
        return SubmissionRecordResult.DuplicateMessage;
      }
      const sameDay = tx
        .select({ messageId: submissions.messageId })
        .from(submissions)
        .where(
          and(
            eq(submissions.memberId, submission.memberId),
            eq(submissions.localDate, submission.localDate),
          ),
        )
        .get();
      if (sameDay !== undefined) {
        return SubmissionRecordResult.AlreadySubmittedForDay;
      }
      tx.insert(submissions)
        .values({
          memberId: submission.memberId,
          localDate: submission.localDate,
          messageId: submission.messageId,
          submittedAt: submission.submittedAt,
        })
        .run();
      return SubmissionRecordResult.Recorded;
    });
  }

  function remove(memberId: MemberId, localDate: LocalDate): boolean {
    const result = orm
      .delete(submissions)
      .where(
        and(
          eq(submissions.memberId, memberId),
          eq(submissions.localDate, localDate),
        ),
      )
      .run();
    return result.changes > 0;
  }

  function listDatesByMember(): Map<MemberId, LocalDate[]> {
    return groupDatesByMember(
      orm
        .select({
          memberId: submissions.memberId,
          localDate: submissions.localDate,
        })
        .from(submissions)
        .orderBy(asc(submissions.memberId), asc(submissions.localDate))
        .all(),
    );
  }

  return { record, remove, listDatesByMember };
}
