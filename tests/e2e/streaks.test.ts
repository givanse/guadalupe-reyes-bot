import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, streakReply } from './harness.js';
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

  it('builds streaks across members and shows them in !racha and !ranking', async () => {
    await checkInThreeDays(harness);

    expect(harness.replies()).toEqual([]);
    expect(harness.transport.reactions).toHaveLength(7);

    await harness.say('Ana', '!racha');
    expect(harness.lastReply()).toBe(streakReply('Ana', 3));

    await harness.say('Beto', '!racha');
    expect(harness.lastReply()).toBe(streakReply('Beto', 1));

    await harness.say('Ceci', '!racha');
    expect(harness.lastReply()).toBe(streakReply('Ceci', 2));

    await harness.say('Ana', '!ranking');
    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '    ✅  🔥',
        ` 1  3   3  ${harness.phone('Ana')}`,
        ` 2  2   2  ${harness.phone('Ceci')}`,
        ` 3  2   1  ${harness.phone('Beto')}`,
        '```',
      ].join('\n'),
    );
  });

  it('sends the ranking as a CSV file by direct message', async () => {
    await checkInThreeDays(harness);
    harness.transport.clearSent();

    await harness.say('Beto', '!ranking-csv');

    expect(harness.replies()).toEqual([]);
    expect(harness.transport.files).toHaveLength(1);
    expect(harness.directFiles('Beto')).toEqual([
      {
        fileName: 'ranking-2026-12-12.csv',
        mimeType: 'text/csv',
        content: [
          '\uFEFFposicion,nombre,racha,racha_maxima,total',
          `1,${harness.phone('Ana')},3,3,3`,
          `2,${harness.phone('Ceci')},2,2,2`,
          `3,${harness.phone('Beto')},1,1,2`,
          '',
        ].join('\n'),
      },
    ]);
  });

  it('keeps yesterday streak alive while today is still pending', async () => {
    await checkInThreeDays(harness);
    harness.clock.advanceDays(1);

    await harness.say('Ana', '!racha');
    expect(harness.lastReply()).toBe(streakReply('Ana', 3));

    await harness.say('Beto', '!racha');
    expect(harness.lastReply()).toBe(streakReply('Beto', 1));
  });

  it('drops the streak once the missed day is no longer yesterday', async () => {
    await checkInThreeDays(harness);
    harness.clock.advanceDays(2);

    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 0));
  });
});
