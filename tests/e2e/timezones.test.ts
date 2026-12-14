import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  alreadyCheckedInReply,
  createHarness,
  streakReply,
} from './harness.js';
import type { Harness } from './harness.js';

describe('time zones', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('stores the same instant on a later local day in Asia/Dubai than in UTC', async () => {
    harness.clock.set(new Date('2026-12-12T22:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-13.',
    );

    await harness.say('Beto', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);

    harness.clock.set(new Date('2026-12-13T12:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!listo');

    expect(harness.transport.reactions).toHaveLength(3);
    expect(harness.lastReply()).toBe(alreadyCheckedInReply('Beto', 1));

    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));
  });

  it('rolls Asia/Dubai forward at 20:00 UTC while UTC is still the same day', async () => {
    harness.clock.set(new Date('2026-12-12T19:30:00.000Z'));
    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-12.',
    );

    await harness.say('Beto', '!listo');
    await harness.say('Ana', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);

    harness.clock.set(new Date('2026-12-12T20:00:00.000Z'));
    await harness.say('Ana', '!listo');

    expect(harness.lastReply()).toBe(alreadyCheckedInReply('Ana', 1));

    await harness.say('Beto', '!listo');

    expect(harness.transport.reactions).toHaveLength(3);

    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 2));
  });
});
