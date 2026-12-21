import { toLocalDate } from '../../domain/day-boundary.js';
import {
  ALREADY_CHECKED_IN_REACTION,
  alreadyCheckedIn,
  CHECK_IN_REACTION,
} from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import { SubmissionRecordResult } from '../../types/submission-types.js';
import { currentStreak } from './streak.js';

export const checkInCommand: CommandDefinition<CommandKind.CheckIn> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    const { sender, repositories, message } = context;
    const localDate = toLocalDate(message.sentAt, sender.timeZone);
    const result = repositories.submissions.record({
      memberId: sender.id,
      localDate,
      messageId: message.messageId,
      submittedAt: message.sentAt,
    });
    switch (result) {
      case SubmissionRecordResult.Recorded: {
        context.react(CHECK_IN_REACTION);
        return null;
      }
      case SubmissionRecordResult.AlreadySubmittedForDay: {
        context.react(ALREADY_CHECKED_IN_REACTION);
        return alreadyCheckedIn(
          sender.displayName,
          currentStreak(repositories, sender.id, localDate),
        );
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
