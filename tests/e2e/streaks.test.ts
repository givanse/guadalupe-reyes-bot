import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkInReply, createHarness, meReply } from './harness.js';
import type { Harness } from './harness.js';

const DEC_10 = new Date('2026-12-10T12:00:00.000Z');

async function checkInThreeDays(harness: Harness): Promise<void> {
  await harness.say('Ana', '!listo');
  await harness.say('Beto', '!listo');
  harness.clock.advanceDays(1);
  await harness.say('Ana', '!listo');
  await harness.say('Ceci', '!listo');
  harness.clock.advanceDays(1);
  await harness.say('Ana', '!listo');
  await harness.say('Beto', '!listo');
  await harness.say('Ceci', '!listo');
}

describe('streaks', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: DEC_10 });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('builds streaks across members and shows them in !yo and !ranking', async () => {
    await checkInThreeDays(harness);

    expect(harness.replies()).toEqual([
      checkInReply('Ana', 1),
      checkInReply('Beto', 1),
      checkInReply('Ana', 2),
      checkInReply('Ceci', 1),
      checkInReply('Ana', 3),
      checkInReply('Beto', 1),
      checkInReply('Ceci', 2),
    ]);

    await harness.say('Ana', '!yo');
    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 3,
        longest: 3,
        total: 3,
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
        total: 2,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Ceci', '!yo');
    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ceci',
        current: 2,
        longest: 2,
        total: 2,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Ana', '!ranking');
    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking',
        '1. Ana: 3 días de racha, 3 en total',
        '2. Ceci: 2 días de racha, 2 en total',
        '3. Beto: 1 día de racha, 2 en total',
      ].join('\n'),
    );
  });

  it('keeps yesterday streak alive while today is still pending', async () => {
    await checkInThreeDays(harness);
    harness.clock.advanceDays(1);

    await harness.say('Ana', '!yo');
    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 3,
        longest: 3,
        total: 3,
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
        total: 2,
        submittedToday: false,
        today: '2026-12-13',
        timeZone: 'UTC',
      }),
    );
  });

  it('drops the streak once the missed day is no longer yesterday', async () => {
    await checkInThreeDays(harness);
    harness.clock.advanceDays(2);

    await harness.say('Beto', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Beto',
        current: 0,
        longest: 1,
        total: 2,
        submittedToday: false,
        today: '2026-12-14',
        timeZone: 'UTC',
      }),
    );
  });
});
