import type { Clock } from './clock.js';
import type { Config } from './config.js';
import type { AppDatabase } from './db/client.js';
import { createRepositories } from './db/create-repositories.js';
import { runMigrations } from './db/migrate.js';
import type { Logger } from './logger.js';
import { runSummary, scheduleSummary } from './scheduler/summary-job.js';
import type { ScheduledSummary, SummaryDeps } from './scheduler/summary-job.js';
import type { WhatsAppTransport } from './types/whatsapp-types.js';
import { createAdminRegistry } from './whatsapp/admin-registry.js';
import { createMessageHandler } from './whatsapp/message-handler.js';
import { createRosterSync } from './whatsapp/roster-sync.js';

export interface AppDeps {
  config: Config;
  transport: WhatsAppTransport;
  clock: Clock;
  database: AppDatabase;
  logger: Logger;
  enableScheduler?: boolean;
}

export interface App {
  start(): Promise<void>;
  stop(): Promise<void>;
  runSummaryNow(): Promise<void>;
}

export function createApp(deps: AppDeps): App {
  const { config, transport, clock, database, logger } = deps;
  const repositories = createRepositories(database);
  const summaryDeps: SummaryDeps = {
    repositories,
    clock,
    sender: transport,
    config,
    logger,
  };
  let scheduled: ScheduledSummary | null = null;

  async function start(): Promise<void> {
    runMigrations(database);
    const admins = createAdminRegistry(config.adminIds);
    const handler = createMessageHandler({
      config,
      admins,
      repositories,
      clock,
      sender: transport,
      logger,
    });
    transport.onRosterChange(
      createRosterSync({
        config,
        repositories,
        admins,
        transport,
        logger,
      }),
    );
    await transport.start(handler);
    if (deps.enableScheduler !== false) {
      scheduled = scheduleSummary({
        ...summaryDeps,
        cronExpression: config.summaryCron,
        timeZone: config.summaryTimeZone,
      });
      logger.info(
        { cron: config.summaryCron, timeZone: config.summaryTimeZone },
        'daily summary scheduled',
      );
    }
  }

  async function stop(): Promise<void> {
    scheduled?.stop();
    scheduled = null;
    await transport.stop();
  }

  async function runSummaryNow(): Promise<void> {
    await runSummary(summaryDeps);
  }

  return { start, stop, runSummaryNow };
}
