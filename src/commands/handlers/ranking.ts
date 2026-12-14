import { buildRanking } from '../../domain/stats.js';
import { ranking } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import { loadSnapshots } from './stats.js';

const MAX_RANKING_LINES = 16;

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
