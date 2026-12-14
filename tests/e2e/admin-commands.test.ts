import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asMemberId } from '../../src/domain/identifiers.js';
import { streakReply, createHarness, meReply } from './harness.js';
import type { Harness } from './harness.js';

const DEC_10 = new Date('2026-12-10T12:00:00.000Z');
const ADMIN_ONLY = 'Ese comando es solo para administradores.';
function notFound(reference: string): string {
  return `No encontré a un solo miembro que coincida con "${reference}". Usa su nombre completo o su número.`;
}

describe('admin commands', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: DEC_10 });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('refuses excuse, add, and remove from a member who is not an admin', async () => {
    await harness.say('Ana', '!listo');
    harness.clock.advanceDays(1);
    await harness.say('Maria', '!excusar Ana hoy');
    await harness.say('Maria', '!agregar Ana hoy');
    await harness.say('Maria', '!borrar Ana 2026-12-10');

    expect(harness.replies().slice(0, 3)).toEqual([
      ADMIN_ONLY,
      ADMIN_ONLY,
      ADMIN_ONLY,
    ]);

    harness.clock.advanceDays(1);
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 1));

    await harness.say('Ana', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ana',
        current: 1,
        longest: 1,
        total: 2,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });

  it('keeps a streak alive when an admin excuses the gap day', async () => {
    await harness.say('Beto', '!listo');
    harness.clock.advanceDays(1);
    await harness.say('Admin', '!excusar Beto hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Beto queda excusado el 2026-12-11. Su racha no se rompe.',
    );

    harness.clock.advanceDays(1);
    await harness.say('Beto', '!listo');
    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 2));

    await harness.say('Beto', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Beto',
        current: 2,
        longest: 2,
        total: 2,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });

  it('removes a check-in and adds it back, including a relative date', async () => {
    await harness.say('Ceci', '!listo');
    await harness.say('Admin', '!borrar Ceci hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: borré el registro del 2026-12-10 de Ceci.',
    );

    await harness.say('Ceci', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ceci',
        current: 0,
        longest: 0,
        total: 0,
        submittedToday: false,
        today: '2026-12-10',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Admin', '!agregar Ceci 2026-12-10');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: agregué el 2026-12-10 a Ceci.',
    );

    await harness.say('Ceci', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ceci',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-10',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Admin', '!agregar Ceci ayer');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: agregué el 2026-12-09 a Ceci.',
    );

    await harness.say('Ceci', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ceci',
        current: 2,
        longest: 2,
        total: 2,
        submittedToday: true,
        today: '2026-12-10',
        timeZone: 'UTC',
      }),
    );

    await harness.say('Admin', '!borrar Ceci ayer');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: borré el registro del 2026-12-09 de Ceci.',
    );

    await harness.say('Ceci', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Ceci',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-10',
        timeZone: 'UTC',
      }),
    );
  });

  it('tells an admin when the member name matches nobody', async () => {
    await harness.say('Admin', '!agregar Fantasma hoy');

    expect(harness.lastDirectReply('Admin')).toBe(notFound('Fantasma'));
  });

  it('tells an admin when the member name matches more than one person', async () => {
    await harness.transport.receive({
      chatId: harness.groupId,
      senderId: asMemberId('5215590000001@s.whatsapp.net'),
      senderName: 'Gemelo',
      text: '!listo',
      sentAt: harness.clock.now(),
    });
    await harness.transport.receive({
      chatId: harness.groupId,
      senderId: asMemberId('5215590000002@s.whatsapp.net'),
      senderName: 'Gemelo',
      text: '!listo',
      sentAt: harness.clock.now(),
    });
    await harness.say('Admin', '!borrar Gemelo hoy');

    expect(harness.lastDirectReply('Admin')).toBe(notFound('Gemelo'));

    await harness.say('Admin', '!ranking');

    expect(harness.lastReply()).toBe(
      [
        '🏆 Ranking',
        '1. Gemelo: 1 día de racha, 1 en total',
        '2. Gemelo: 1 día de racha, 1 en total',
        '3. Admin: 0 días de racha, 0 en total',
      ].join('\n'),
    );
  });
});
