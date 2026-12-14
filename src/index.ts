import fs from 'node:fs';
import { createApp } from './app.js';
import { systemClock } from './clock.js';
import { ConfigError, loadConfig } from './config.js';
import type { Config } from './config.js';
import { openDatabase } from './db/client.js';
import { createLogger } from './logger.js';
import { NoopNotifier, WebhookNotifier } from './notifier/webhook-notifier.js';
import { BaileysTransport } from './whatsapp/baileys-transport.js';

if (fs.existsSync('.env')) {
  process.loadEnvFile();
}

function loadAppConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      for (const issue of error.issues) {
        console.error(issue);
      }
      process.exit(1);
    }
    throw error;
  }
}

const config = loadAppConfig();
const logger = createLogger(config.logLevel);
const database = openDatabase(config.databasePath);
const transport = new BaileysTransport({
  authDir: config.authDir,
  logger,
  notifier:
    config.alertWebhookUrl === null
      ? new NoopNotifier()
      : new WebhookNotifier(config.alertWebhookUrl),
});
const app = createApp({
  config,
  transport,
  clock: systemClock,
  database,
  logger,
});

let stopping = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (stopping) {
    return;
  }
  stopping = true;
  logger.info({ signal }, 'shutting down');
  try {
    await app.stop();
    database.close();
  } catch (error) {
    logger.error({ err: error }, 'shutdown failed');
    process.exit(1);
  }
  process.exit(0);
}

function onSignal(signal: NodeJS.Signals): void {
  void shutdown(signal);
}

process.on('SIGINT', onSignal);
process.on('SIGTERM', onSignal);
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled rejection');
});

await app.start();
