import {
  compareLocalDates,
  toLocalDate,
} from '../../../domain/day-boundary.js';
import { asMessageId } from '../../../domain/identifiers.js';
import {
  futureDate,
  memberNotFound,
  submissionAdded,
  submissionAlreadyExists,
} from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';
import { SubmissionRecordResult } from '../../../types/submission-types.js';
import { resolveCommandDate } from '../../command-parser.js';

export const addSubmissionCommand: CommandDefinition<CommandKind.AddSubmission> =
  {
    adminOnly: true,
    publicReply: false,
    handle(command, context) {
      const { repositories } = context;
      const target = repositories.members.findByReference(
        command.memberReference,
      );
      if (target === undefined) {
        return memberNotFound(command.memberReference);
      }
      const today = toLocalDate(context.now, target.timeZone);
      const date = resolveCommandDate(command.date, today);
      if (compareLocalDates(date, today) > 0) {
        return futureDate(target.displayName, date);
      }
      const result = repositories.submissions.record({
        memberId: target.id,
        localDate: date,
        messageId: asMessageId(`admin:${target.id}:${date}`),
        submittedAt: context.now,
      });
      switch (result) {
        case SubmissionRecordResult.Recorded: {
          return submissionAdded(target.displayName, date);
        }
        case SubmissionRecordResult.AlreadySubmittedForDay:
        case SubmissionRecordResult.DuplicateMessage: {
          return submissionAlreadyExists(target.displayName, date);
        }
        default: {
          const unreachable: never = result;
          return unreachable;
        }
      }
    },
  };
