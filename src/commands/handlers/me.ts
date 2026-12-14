import { toLocalDate } from '../../domain/day-boundary.js';
import { computeStreaks } from '../../domain/streaks.js';
import { me } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const meCommand: CommandDefinition<CommandKind.Me> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    const { sender, repositories } = context;
    const today = toLocalDate(context.now, sender.timeZone);
    const streaks = computeStreaks({
      submitted:
        repositories.submissions.listDatesByMember().get(sender.id) ?? [],
      excused:
        repositories.excusedDays.listDatesByMember().get(sender.id) ?? [],
      today,
    });
    return me({
      name: sender.displayName,
      ...streaks,
      today,
      timeZone: sender.timeZone,
    });
  },
};
