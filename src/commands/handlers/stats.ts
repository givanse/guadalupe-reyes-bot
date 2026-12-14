import type { Repositories } from '../../db/create-repositories.js';
import { buildRanking } from '../../domain/stats.js';
import { stats } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import type { MemberSnapshot } from '../../types/stats-types.js';

export function loadSnapshots(repositories: Repositories): MemberSnapshot[] {
  const submitted = repositories.submissions.listDatesByMember();
  const excused = repositories.excusedDays.listDatesByMember();
  return repositories.members.list().map((member) => {
    return {
      member,
      submitted: submitted.get(member.id) ?? [],
      excused: excused.get(member.id) ?? [],
    };
  });
}

export const statsCommand: CommandDefinition<CommandKind.Stats> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    const ranking = buildRanking(
      loadSnapshots(context.repositories),
      context.now,
    );
    const leader = ranking[0];
    return stats({
      doneToday: ranking.filter((entry) => {
        return entry.submittedToday;
      }).length,
      memberCount: ranking.length,
      topStreak:
        leader !== undefined && leader.current > 0 ? leader : undefined,
      submissionsLast7Days: ranking.reduce((sum, entry) => {
        return sum + entry.last7Days;
      }, 0),
    });
  },
};
