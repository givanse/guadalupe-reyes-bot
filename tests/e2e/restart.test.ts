import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asMessageId } from '../../src/domain/identifiers.js';
import { createHarness, streakReply } from './harness.js';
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
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));

    await harness.say('Ana', '!ranking');

    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '    ✅  🔥',
        ` 1  2   2  ${harness.phone('Ana')}`,
        ` 2  1   1  ${harness.phone('Beto')}`,
        '```',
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

    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 1));

    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));
  });
});
