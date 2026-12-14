import { toLocalDate } from '../../domain/day-boundary.js';
import { rankingCsv } from '../../domain/ranking-csv.js';
import { buildRanking } from '../../domain/stats.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import { loadSnapshots } from './ranking.js';

export const rankingCsvCommand: CommandDefinition<CommandKind.RankingCsv> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    const entries = buildRanking(
      loadSnapshots(context.repositories),
      context.now,
    );
    const today = toLocalDate(context.now, context.sender.timeZone);
    context.attach({
      fileName: `ranking-${today}.csv`,
      mimeType: 'text/csv',
      content: rankingCsv(entries),
    });
    return null;
  },
};
