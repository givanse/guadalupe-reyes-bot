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
        '📋 Resumen del día – UTC-6',
        '',
        '✅ Ya cumplieron (1 de 2):',
        `• ${harness.phone('Ana')} (2 días)`,
        '',
        '⏳ Pendientes:',
        harness.phone('Beto'),
        '',
        '🔥 Mejores rachas:',
        `1. ${harness.phone('Ana')}: 2 días`,
        `2. ${harness.phone('Beto')}: 1 día`,
      ].join('\n'),
    ]);
  });

  it('shows registered aliases in the summary', async () => {
    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!alias Red Fox');
    await harness.say('Beto', '!listo');

    const before = harness.replies().length;
    await harness.app.runSummaryNow();

    expect(harness.replies().slice(before)).toEqual([
      [
        '📋 Resumen del día – UTC-6',
        '',
        '✅ Ya cumplieron (2 de 2):',
        '• Red Fox (1 día)',
        `• ${harness.phone('Beto')} (1 día)`,
        '',
        '⏳ Pendientes:',
        '¡Todos cumplieron hoy! 🎉',
        '',
        '🔥 Mejores rachas:',
        '1. Red Fox: 1 día',
        `2. ${harness.phone('Beto')}: 1 día`,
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
        '    ✅  🔥',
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
        '📋 Resumen del día – UTC-6',
        '',
        '✅ Ya cumplieron (1 de 3):',
        `• ${harness.phone('Ana')} (1 día)`,
        '',
        '⏳ Pendientes:',
        `${harness.phone('Beto')}, ${harness.phone('Carla')}`,
        '',
        '🔥 Mejores rachas:',
        `1. ${harness.phone('Ana')}: 1 día`,
        `2. ${harness.phone('Beto')}: 1 día`,
      ].join('\n'),
    ]);
  });
});
