import { toLocalDate } from '../../domain/day-boundary.js';
import {
  ADMIN_ONLY,
  timeZoneChanged,
  timeZoneChangedFor,
} from '../../messages/es.js';
import { TimeZoneTargetKind } from '../../types/command-types.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import { resolveMemberTarget } from './admin/member-target.js';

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
      case TimeZoneTargetKind.Member: {
        if (!context.isAdmin) {
          return ADMIN_ONLY;
        }
        const target = resolveMemberTarget(
          command.kind,
          command.target.member,
          context,
        );
        if (typeof target === 'string') {
          return target;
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
