import cron from 'node-cron';
import type { Clock } from '../clock.js';
import { loadSnapshots } from '../commands/handlers/ranking.js';
import { buildSummaryText } from '../commands/handlers/summary.js';
import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import type { Logger } from '../logger.js';
import type { TimeZoneId } from '../types/identifiers.js';
import type { WhatsAppTransport } from '../types/whatsapp-types.js';

export interface SummaryDeps {
  repositories: Repositories;
  clock: Clock;
  sender: Pick<WhatsAppTransport, 'sendText'>;
  config: Pick<Config, 'groupId'>;
  logger: Logger;
}

export interface SummaryScheduleOptions {
  cronExpression: string;
  timeZone: TimeZoneId;
}

export interface ScheduledSummary {
  stop(): void;
}

export async function runSummary(deps: SummaryDeps): Promise<void> {
  const snapshots = loadSnapshots(deps.repositories);
  if (snapshots.length === 0) {
    deps.logger.info('skipping summary because the group has no members');
    return;
  }
  await deps.sender.sendText(
    deps.config.groupId,
    buildSummaryText(snapshots, deps.clock.now()),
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
