import { toLocalDate } from '../../domain/day-boundary.js';
import { jidDigits } from '../../domain/jid.js';
import {
  ADMIN_ONLY,
  invalidCommand,
  memberNotFound,
  timeZoneChanged,
  timeZoneChangedFor,
} from '../../messages/es.js';
import {
  CommandParseError,
  TimeZoneTargetKind,
} from '../../types/command-types.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const timeZoneCommand: CommandDefinition<CommandKind.TimeZone> = {
  adminOnly: false,
  publicReply: false,
  handle(command, context) {
    const { repositories, now } = context;
    switch (command.target.kind) {
      case TimeZoneTargetKind.Sender: {
        repositories.members.setTimeZone(context.sender.id, command.timeZone);
        return timeZoneChanged(
          context.sender.displayName,
          command.timeZone,
          toLocalDate(now, command.timeZone),
        );
      }
      case TimeZoneTargetKind.Mention: {
        if (!context.isAdmin) {
          return ADMIN_ONLY;
        }
        const mentionedId = context.message.mentionedIds[0];
        if (mentionedId === undefined) {
          return invalidCommand(CommandParseError.MissingMention, command.kind);
        }
        const target = repositories.members.findById(mentionedId);
        if (target === undefined) {
          return memberNotFound(jidDigits(mentionedId));
        }
        repositories.members.setTimeZone(target.id, command.timeZone);
        return timeZoneChangedFor(
          target.displayName,
          command.timeZone,
          toLocalDate(now, command.timeZone),
        );
      }
      default: {
        const unreachable: never = command.target;
        return unreachable;
      }
    }
  },
};
