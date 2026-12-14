import type { Repositories } from '../../db/create-repositories.js';
import { challengeDay } from '../../domain/challenge-day.js';
import { toLocalDate } from '../../domain/day-boundary.js';
import { rankingLabel } from '../../domain/member-label.js';
import { buildRanking } from '../../domain/stats.js';
import { ranking } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import type { MemberSnapshot } from '../../types/stats-types.js';

export function loadSnapshots(repositories: Repositories): MemberSnapshot[] {
  const submitted = repositories.submissions.listDatesByMember();
  const excused = repositories.excusedDays.listDatesByMember();
  const aliases = repositories.aliases.list();
  return repositories.members.list().map((member) => {
    return {
      member,
      label: rankingLabel(member.id, aliases),
      submitted: submitted.get(member.id) ?? [],
      excused: excused.get(member.id) ?? [],
    };
  });
}

export const rankingCommand: CommandDefinition<CommandKind.Ranking> = {
  adminOnly: false,
  publicReply: true,
  handle(_command, context) {
    const today = toLocalDate(context.now, context.sender.timeZone);
    return ranking(
      buildRanking(loadSnapshots(context.repositories), context.now),
      challengeDay(today),
    );
  },
};
