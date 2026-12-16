import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { streakReply, createHarness } from './harness.js';
import type { Harness } from './harness.js';

describe('daily summary', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('posts one summary that scores each member on their own local today', async () => {
    harness.clock.set(new Date('2026-12-11T12:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 1));

    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));

    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-12.',
    );

    await harness.say('Beto', '!listo');
    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 1));

    harness.clock.set(new Date('2026-12-12T20:30:00.000Z'));
    const before = harness.replies().length;
    await harness.app.runSummaryNow();

    expect(harness.replies().slice(before)).toEqual([
      [
        '📋 Resumen del día',
        '',
        '`UTC+0` Día 1',
        '✅ Ya cumplieron (1 de 1)',
        '',
        '`UTC+4` Día 2',
        '✅ Ya cumplieron (0 de 1)',
        '⏳ Les quedan 24 horas:',
        harness.phone('Beto'),
      ].join('\n'),
    ]);
  });

  it('shows registered aliases for pending members in the summary', async () => {
    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Ana', '!alias Red Fox');
    await harness.say('Beto', '!listo');

    const before = harness.replies().length;
    await harness.app.runSummaryNow();

    expect(harness.replies().slice(before)).toEqual([
      [
        '📋 Resumen del día',
        '',
        '`UTC+0` Día 1',
        '✅ Ya cumplieron (1 de 2)',
        '⏳ Les quedan 6 horas:',
        'Red Fox',
      ].join('\n'),
    ]);
  });

  it('lists a member who only chats in the ranking and the pending list', async () => {
    harness.clock.set(new Date('2026-12-11T12:00:00.000Z'));
    await harness.say('Beto', '!listo');

    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Carla', 'hola a todos');
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!ranking');

    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '   ✅  🔥',
        ` 1  1   1  ${harness.phone('Ana')}`,
        ` 2  1   1  ${harness.phone('Beto')}`,
        ` 3  0   0  ${harness.phone('Carla')}`,
        '```',
      ].join('\n'),
    );

    const before = harness.replies().length;
    await harness.app.runSummaryNow();

    expect(harness.replies().slice(before)).toEqual([
      [
        '📋 Resumen del día',
        '',
        '`UTC+0` Día 1',
        '✅ Ya cumplieron (1 de 3)',
        '⏳ Les quedan 6 horas:',
        `${harness.phone('Beto')}, ${harness.phone('Carla')}`,
      ].join('\n'),
    ]);
  });

  it('!resumen answers in the group with the current summary', async () => {
    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Beto', 'hola');

    await harness.say('Beto', '!resumen');

    expect(harness.lastGroupReply()).toBe(
      [
        '📋 Resumen del día',
        '',
        '`UTC+0` Día 1',
        '✅ Ya cumplieron (1 de 2)',
        '⏳ Les quedan 6 horas:',
        harness.phone('Beto'),
      ].join('\n'),
    );
  });
});
