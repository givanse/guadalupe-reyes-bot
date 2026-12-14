import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../src/logger.js';
import { SessionAlertKind } from '../../src/types/session-alert-types.js';
import type {
  Notifier,
  SessionAlert,
} from '../../src/types/session-alert-types.js';
import { SessionMonitor } from '../../src/whatsapp/session-monitor.js';

const DELAY_MS = 5 * 60_000;

class RecordingNotifier implements Notifier {
  readonly alerts: SessionAlert[] = [];
  fail = false;

  notify(alert: SessionAlert): Promise<void> {
    this.alerts.push(alert);
    if (this.fail) {
      return Promise.reject(new Error('webhook down'));
    }
    return Promise.resolve();
  }
}

function kinds(notifier: RecordingNotifier): SessionAlertKind[] {
  return notifier.alerts.map((alert) => {
    return alert.kind;
  });
}

describe('SessionMonitor', () => {
  let notifier: RecordingNotifier;
  let monitor: SessionMonitor;

  beforeEach(() => {
    vi.useFakeTimers();
    notifier = new RecordingNotifier();
    monitor = new SessionMonitor({
      notifier,
      logger: createLogger('silent'),
      downAlertDelayMs: DELAY_MS,
    });
  });

  afterEach(() => {
    monitor.stop();
    vi.useRealTimers();
  });

  it('stays quiet when the connection returns before the delay', () => {
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS - 1);
    monitor.opened();
    vi.advanceTimersByTime(DELAY_MS * 2);

    expect(notifier.alerts).toEqual([]);
  });

  it('alerts once when the connection stays down past the delay', () => {
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS);
    monitor.closed();
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS * 3);

    expect(kinds(notifier)).toEqual([SessionAlertKind.Down]);
  });

  it('announces recovery only after a down alert', () => {
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS);
    monitor.opened();
    monitor.opened();

    expect(kinds(notifier)).toEqual([
      SessionAlertKind.Down,
      SessionAlertKind.Recovered,
    ]);
  });

  it('alerts again for a second outage', () => {
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS);
    monitor.opened();
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS);

    expect(kinds(notifier)).toEqual([
      SessionAlertKind.Down,
      SessionAlertKind.Recovered,
      SessionAlertKind.Down,
    ]);
  });

  it.each([SessionAlertKind.LoggedOut, SessionAlertKind.Replaced] as const)(
    'alerts immediately on %s and cancels the down alert',
    (kind) => {
      monitor.closed();
      monitor.fatal(kind, 'session lost');
      vi.advanceTimersByTime(DELAY_MS * 2);

      expect(notifier.alerts).toEqual([{ kind, message: 'session lost' }]);
    },
  );

  it('does not start a down alert after a fatal one', () => {
    monitor.fatal(SessionAlertKind.LoggedOut, 'session lost');
    monitor.closed();
    vi.advanceTimersByTime(DELAY_MS * 2);

    expect(kinds(notifier)).toEqual([SessionAlertKind.LoggedOut]);
  });

  it('cancels a pending down alert when stopped', () => {
    monitor.closed();
    monitor.stop();
    vi.advanceTimersByTime(DELAY_MS * 2);

    expect(notifier.alerts).toEqual([]);
  });

  it('survives a notifier that rejects', async () => {
    notifier.fail = true;
    monitor.fatal(SessionAlertKind.LoggedOut, 'session lost');
    await vi.advanceTimersByTimeAsync(0);

    expect(kinds(notifier)).toEqual([SessionAlertKind.LoggedOut]);
  });
});
