import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from './harness.js';
import type { Harness } from './harness.js';

const NOW = new Date('2026-12-12T12:00:00.000Z');
const REFUSED =
  'El apodo "rojo" ya apunta a otro número. Solo un administrador puede cambiarlo.';

describe('alias command', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: NOW });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('excuses a member through an alias set by that member', async () => {
    await harness.say('Ana', '!alias  RED   FOX');

    expect(harness.lastReply()).toMatch(
      /^Listo: "red fox" ahora apunta a \+\d{6,15}\.$/,
    );

    await harness.say('Admin', '!excusar red fox hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('refuses a non-admin retarget and lets an admin change it', async () => {
    await harness.say('Ana', '!alias rojo');
    await harness.say('Beto', '!alias rojo');

    expect(harness.lastReply()).toBe(REFUSED);

    await harness.say('Admin', '!excusar rojo hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );

    await harness.say('Admin', '!alias rojo');
    await harness.say('Admin', '!excusar rojo hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Admin queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('uses a display name when it matches the alias text', async () => {
    await harness.say('red fox', '!racha');
    await harness.say('Ana', '!alias red fox');
    await harness.say('Admin', '!excusar red fox hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: red fox queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('links an alias to the phone in the command', async () => {
    await harness.say('Ana', '!id');
    const phone = harness.lastReply().replace('Tu id es: ', '').split('@')[0];
    if (phone === undefined || phone === '') {
      throw new Error('missing sender phone');
    }

    await harness.say('Beto', `!alias zorro +${phone}`);

    expect(harness.lastReply()).toBe(
      `Listo: "zorro" ahora apunta a +${phone}.`,
    );

    await harness.say('Admin', '!excusar zorro hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });
});
