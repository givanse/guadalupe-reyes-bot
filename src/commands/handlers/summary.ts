import { buildZoneSummaries } from '../../domain/zone-summary.js';
import { summary } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';
import type { MemberSnapshot } from '../../types/stats-types.js';
import { loadSnapshots } from './ranking.js';

export function buildSummaryText(
  snapshots: readonly MemberSnapshot[],
  now: Date,
): string {
  return summary(buildZoneSummaries(snapshots, now));
}

export const summaryCommand: CommandDefinition<CommandKind.Summary> = {
  adminOnly: false,
  publicReply: true,
  handle(_command, context) {
    return buildSummaryText(loadSnapshots(context.repositories), context.now);
  },
};
