import { toLocalDate } from '../../../domain/day-boundary.js';
import { nothingToRemove, submissionRemoved } from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';
import { resolveCommandDate } from '../../command-parser.js';
import { resolveMemberTarget } from './member-target.js';

export const removeSubmissionCommand: CommandDefinition<CommandKind.RemoveSubmission> =
  {
    adminOnly: true,
    publicReply: false,
    handle(command, context) {
      const { repositories } = context;
      const target = resolveMemberTarget(command.kind, command.member, context);
      if (typeof target === 'string') {
        return target;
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
