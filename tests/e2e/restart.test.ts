import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asMessageId } from '../../src/domain/identifiers.js';
import { streakReply, createHarness, meReply } from './harness.js';
import type { Harness } from './harness.js';

const DEC_10 = new Date('2026-12-10T12:00:00.000Z');

describe('restart', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: DEC_10 });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('keeps members, streaks, and check-ins after a restart', async () => {
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!listo');
    harness.clock.advanceDays(1);
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));

    await harness.restart();
    await harness.say('Ana', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 2,
        longest: 2,
        total: 2,
        submittedToday: true,
        today: '2026-12-11',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Ana', '!ranking');

    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking',
        '1. Ana: 2 días de racha, 2 en total',
        '2. Beto: 1 día de racha, 1 en total',
      ].join('\n'),
    );
  });

  it('does not count a redelivered message id again after a restart', async () => {
    const replay = asMessageId('replay-lunes');
    await harness.say('Ana', '!listo', replay);
    await harness.say('Beto', '!listo');
    harness.clock.advanceDays(1);
    await harness.restart();

    expect(harness.replies()).toEqual([]);

    await harness.say('Ana', '!listo otra vez', replay);

    expect(harness.replies()).toEqual([]);

    await harness.say('Ana', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: false,
        today: '2026-12-11',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));
  });
});
