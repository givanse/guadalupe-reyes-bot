import type { Repositories } from '../../db/create-repositories.js';
import { buildRanking } from '../../domain/stats.js';
import { ranking } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import type { MemberSnapshot } from '../../types/stats-types.js';

const MAX_RANKING_LINES = 16;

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

export const rankingCommand: CommandDefinition<CommandKind.Ranking> = {
  adminOnly: false,
  publicReply: true,
  handle(_command, context) {
    return ranking(
      buildRanking(loadSnapshots(context.repositories), context.now).slice(
        0,
        MAX_RANKING_LINES,
      ),
    );
  },
};
