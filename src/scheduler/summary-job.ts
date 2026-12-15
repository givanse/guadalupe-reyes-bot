import cron from 'node-cron';
import type { Clock } from '../clock.js';
import { loadSnapshots } from '../commands/handlers/ranking.js';
import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import { buildDailyStatus, buildRanking } from '../domain/stats.js';
import { utcOffsetLabel } from '../domain/utc-offset.js';
import type { Logger } from '../logger.js';
import { summary } from '../messages/es.js';
import type { TimeZoneId } from '../types/identifiers.js';
import type { MemberSnapshot } from '../types/stats-types.js';
import type { WhatsAppTransport } from '../types/whatsapp-types.js';

const TOP_STREAKS = 3;

export interface SummaryDeps {
  repositories: Repositories;
  clock: Clock;
  sender: Pick<WhatsAppTransport, 'sendText'>;
  config: Pick<Config, 'groupId' | 'summaryTimeZone'>;
  logger: Logger;
}

export interface SummaryScheduleOptions {
  cronExpression: string;
  timeZone: TimeZoneId;
}

export interface ScheduledSummary {
  stop(): void;
}

export function buildSummaryText(
  snapshots: readonly MemberSnapshot[],
  now: Date,
  summaryTimeZone: TimeZoneId,
): string {
  const status = buildDailyStatus(snapshots, now);
  const topStreaks = buildRanking(snapshots, now)
    .filter((entry) => {
      return entry.current > 0;
    })
    .slice(0, TOP_STREAKS);
  return summary(
    status.done,
    status.pending,
    topStreaks,
    utcOffsetLabel(summaryTimeZone, now),
  );
}

export async function runSummary(deps: SummaryDeps): Promise<void> {
  const snapshots = loadSnapshots(deps.repositories);
  if (snapshots.length === 0) {
    deps.logger.info('skipping summary because the group has no members');
    return;
  }
  await deps.sender.sendText(
    deps.config.groupId,
    buildSummaryText(
      snapshots,
      deps.clock.now(),
      deps.config.summaryTimeZone,
    ),
  );
  deps.logger.info({ members: snapshots.length }, 'posted daily summary');
}

export function scheduleSummary(
  deps: SummaryDeps & SummaryScheduleOptions,
): ScheduledSummary {
  const task = cron.schedule(
    deps.cronExpression,
    async () => {
      try {
        await runSummary(deps);
      } catch (error) {
        deps.logger.error({ err: error }, 'failed to post daily summary');
      }
    },
    { timezone: deps.timeZone, name: 'daily-summary', noOverlap: true },
  );
  return {
    stop() {
      void task.stop();
    },
  };
}
