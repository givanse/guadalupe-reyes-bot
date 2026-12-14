import { toLocalDate } from '../../../domain/day-boundary.js';
import {
  memberNotFound,
  nothingToRemove,
  submissionRemoved,
} from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';
import { resolveCommandDate } from '../../command-parser.js';

export const removeSubmissionCommand: CommandDefinition<CommandKind.RemoveSubmission> =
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
      const date = resolveCommandDate(
        command.date,
        toLocalDate(context.now, target.timeZone),
      );
      return repositories.submissions.remove(target.id, date)
        ? submissionRemoved(target.displayName, date)
        : nothingToRemove(target.displayName, date);
    },
  };
