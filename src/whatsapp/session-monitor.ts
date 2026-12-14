import type { Logger } from '../logger.js';
import { SessionAlertKind } from '../types/session-alert-types.js';
import type { Notifier } from '../types/session-alert-types.js';

export const DOWN_ALERT_DELAY_MS = 5 * 60_000;

export type FatalSessionAlertKind =
  SessionAlertKind.LoggedOut | SessionAlertKind.Replaced;

const LOG_LEVEL_BY_KIND = {
  [SessionAlertKind.LoggedOut]: 'error',
  [SessionAlertKind.Replaced]: 'error',
  [SessionAlertKind.Down]: 'error',
  [SessionAlertKind.Recovered]: 'info',
} as const satisfies Record<SessionAlertKind, 'error' | 'info'>;

export interface SessionMonitorOptions {
  notifier: Notifier;
  logger: Logger;
  downAlertDelayMs?: number;
}

export class SessionMonitor {
  private readonly notifier: Notifier;
  private readonly logger: Logger;
  private readonly downAlertDelayMs: number;
  private downTimer: NodeJS.Timeout | null = null;
  private downAlerted = false;
  private failed = false;

  constructor(options: SessionMonitorOptions) {
    this.notifier = options.notifier;
    this.logger = options.logger;
    this.downAlertDelayMs = options.downAlertDelayMs ?? DOWN_ALERT_DELAY_MS;
  }

  opened(): void {
    this.clearTimer();
    if (!this.downAlerted) {
      return;
    }
    this.downAlerted = false;
    this.raise(
      SessionAlertKind.Recovered,
      'WhatsApp connection restored. The bot is back online.',
    );
  }

  closed(): void {
    if (this.failed || this.downAlerted || this.downTimer !== null) {
      return;
    }
    const minutes = Math.round(this.downAlertDelayMs / 60_000);
    this.downTimer = setTimeout(() => {
      this.downTimer = null;
      this.downAlerted = true;
      this.raise(
        SessionAlertKind.Down,
        `WhatsApp has been disconnected for over ${minutes} minutes. The bot keeps retrying.`,
      );
    }, this.downAlertDelayMs);
    this.downTimer.unref();
  }

  fatal(kind: FatalSessionAlertKind, message: string): void {
    this.clearTimer();
    this.downAlerted = false;
    this.failed = true;
    this.raise(kind, message);
  }

  stop(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.downTimer !== null) {
      clearTimeout(this.downTimer);
      this.downTimer = null;
    }
  }

  private raise(kind: SessionAlertKind, message: string): void {
    this.logger[LOG_LEVEL_BY_KIND[kind]]({ alert: kind }, message);
    this.notifier.notify({ kind, message }).catch((error: unknown) => {
      this.logger.error({ err: error, alert: kind }, 'failed to send alert');
    });
  }
}
