import { toLocalDate } from '../../domain/day-boundary.js';
import { timeZoneChanged } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const timeZoneCommand: CommandDefinition<CommandKind.TimeZone> = {
  adminOnly: false,
  publicReply: false,
  handle(command, context) {
    context.repositories.members.setTimeZone(
      context.sender.id,
      command.timeZone,
    );
    return timeZoneChanged(
      context.sender.displayName,
      command.timeZone,
      toLocalDate(context.now, command.timeZone),
    );
  },
};
