import { toLocalDate } from '../../../domain/day-boundary.js';
import { dayAlreadyExcused, dayExcused } from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';
import { resolveCommandDate } from '../../command-parser.js';
import { resolveMemberTarget } from './member-target.js';

export const excuseCommand: CommandDefinition<CommandKind.Excuse> = {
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
    return repositories.excusedDays.add(target.id, date)
      ? dayExcused(target.displayName, date)
      : dayAlreadyExcused(target.displayName, date);
  },
};
