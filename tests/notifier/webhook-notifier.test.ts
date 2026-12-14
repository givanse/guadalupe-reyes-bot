import { describe, expect, it, vi } from 'vitest';
import { WebhookNotifier } from '../../src/notifier/webhook-notifier.js';
import type { FetchFunction } from '../../src/notifier/webhook-notifier.js';
import { SessionAlertKind } from '../../src/types/session-alert-types.js';

function fakeFetch(status: number): ReturnType<typeof vi.fn<FetchFunction>> {
  return vi.fn<FetchFunction>(() => {
    return Promise.resolve(new Response(null, { status }));
  });
}

describe('WebhookNotifier', () => {
  it('posts the alert message as a plain text body', async () => {
    const fetchFunction = fakeFetch(200);
    const notifier = new WebhookNotifier(
      'https://ntfy.sh/family-bot',
      fetchFunction,
    );

    await notifier.notify({
      kind: SessionAlertKind.LoggedOut,
      message: 'WhatsApp logged this device out.',
    });

    expect(fetchFunction).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFunction.mock.calls[0] ?? [];
    expect(url).toBe('https://ntfy.sh/family-bot');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('WhatsApp logged this device out.');
    expect(init?.headers).toEqual({ Title: 'Guadalupe Reyes bot' });
  });

  it('rejects when the webhook answers with an error status', async () => {
    const notifier = new WebhookNotifier(
      'https://ntfy.sh/family-bot',
      fakeFetch(500),
    );

    await expect(
      notifier.notify({ kind: SessionAlertKind.Down, message: 'down' }),
    ).rejects.toThrow('500');
  });
});
