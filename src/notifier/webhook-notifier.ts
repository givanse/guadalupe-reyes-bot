import type { Notifier, SessionAlert } from '../types/session-alert-types.js';

const WEBHOOK_TIMEOUT_MS = 10_000;
const ALERT_TITLE = 'Guadalupe Reyes bot';

export type FetchFunction = typeof fetch;

export class WebhookNotifier implements Notifier {
  private readonly url: string;
  private readonly fetchFunction: FetchFunction;

  constructor(url: string, fetchFunction: FetchFunction = fetch) {
    this.url = url;
    this.fetchFunction = fetchFunction;
  }

  async notify(alert: SessionAlert): Promise<void> {
    const response = await this.fetchFunction(this.url, {
      method: 'POST',
      headers: { Title: ALERT_TITLE },
      body: alert.message,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`alert webhook responded with ${response.status}`);
    }
  }
}

export class NoopNotifier implements Notifier {
  notify(): Promise<void> {
    return Promise.resolve();
  }
}
