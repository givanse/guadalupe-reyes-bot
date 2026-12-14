import { toLocalDate } from '../../domain/day-boundary.js';
import { computeStreaks } from '../../domain/streaks.js';
import type { Repositories } from '../../db/create-repositories.js';
import { streakStatus } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import type { LocalDate, MemberId } from '../../types/identifiers.js';

export function currentStreak(
  repositories: Repositories,
  memberId: MemberId,
  today: LocalDate,
): number {
  return computeStreaks({
    submitted: repositories.submissions.listDatesByMember().get(memberId) ?? [],
    excused: repositories.excusedDays.listDatesByMember().get(memberId) ?? [],
    today,
  }).current;
}

export const streakCommand: CommandDefinition<CommandKind.Streak> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    const { sender, repositories } = context;
    const today = toLocalDate(context.now, sender.timeZone);
    return streakStatus(
      sender.displayName,
      currentStreak(repositories, sender.id, today),
    );
  },
};
