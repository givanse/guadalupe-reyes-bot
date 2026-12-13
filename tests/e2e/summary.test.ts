import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkInReply, createHarness } from './harness.js';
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
    await harness.say('Ana', 'bici');

    expect(harness.lastReply()).toBe(checkInReply('Ana', 1));

    harness.clock.set(new Date('2026-12-12T18:00:00.000Z'));
    await harness.say('Ana', 'bici');

    expect(harness.lastReply()).toBe(checkInReply('Ana', 2));

    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-12.',
    );

    await harness.say('Beto', 'pesas');

    expect(harness.lastReply()).toBe(checkInReply('Beto', 1));

    harness.clock.set(new Date('2026-12-12T20:30:00.000Z'));
    const before = harness.replies().length;
    await harness.app.runSummaryNow();

    expect(harness.replies().slice(before)).toEqual([
      [
        '📋 Resumen del día',
        '',
        '✅ Ya cumplieron (1 de 2):',
        '• Ana (2 días)',
        '',
        '⏳ Pendientes:',
        'Beto',
        '',
        '🔥 Mejores rachas:',
        '1. Ana: 2 días',
        '2. Beto: 1 día',
      ].join('\n'),
    ]);
  });
});
