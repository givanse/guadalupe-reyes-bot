import { toLocalDate } from '../../domain/day-boundary.js';
import { computeStreaks } from '../../domain/streaks.js';
import { alreadyCheckedIn, submissionRecorded } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import { SubmissionRecordResult } from '../../types/submission-types.js';

export const checkInCommand: CommandDefinition<CommandKind.CheckIn> = {
  adminOnly: false,
  handle(_command, context) {
    const { sender, repositories, message } = context;
    const localDate = toLocalDate(message.sentAt, sender.timeZone);
    const result = repositories.submissions.record({
      memberId: sender.id,
      localDate,
      messageId: message.messageId,
      submittedAt: message.sentAt,
    });
    function currentStreak(): number {
      return computeStreaks({
        submitted:
          repositories.submissions.listDatesByMember().get(sender.id) ?? [],
        excused:
          repositories.excusedDays.listDatesByMember().get(sender.id) ?? [],
        today: localDate,
      }).current;
    }
    switch (result) {
      case SubmissionRecordResult.Recorded: {
        return submissionRecorded(sender.displayName, currentStreak());
      }
      case SubmissionRecordResult.AlreadySubmittedForDay: {
        return alreadyCheckedIn(sender.displayName, currentStreak());
      }
      case SubmissionRecordResult.DuplicateMessage: {
        return null;
      }
      default: {
        const unreachable: never = result;
        return unreachable;
      }
    }
  },
};
