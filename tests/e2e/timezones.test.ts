import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { streakReply, createHarness, meReply } from './harness.js';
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
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 1));

    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-13.',
    );

    await harness.say('Beto', '!listo');
    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 1));

    harness.clock.set(new Date('2026-12-13T12:00:00.000Z'));
    await harness.say('Ana', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: false,
        today: '2026-12-13',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Beto', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Beto',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-13',
        timeZone: 'Asia/Dubai',
      }),
    );
  });

  it('rolls Asia/Dubai forward at 20:00 UTC while UTC is still the same day', async () => {
    harness.clock.set(new Date('2026-12-12T19:30:00.000Z'));
    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-12.',
    );

    await harness.say('Beto', '!listo');
    await harness.say('Ana', '!listo');

    expect(harness.replies().slice(1)).toEqual([]);
    expect(harness.transport.reactions).toHaveLength(2);

    harness.clock.set(new Date('2026-12-12T20:00:00.000Z'));
    await harness.say('Ana', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Beto', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Beto',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: false,
        today: '2026-12-13',
        timeZone: 'Asia/Dubai',
      }),
    );
  });
});
