import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { invalidCommand } from '../../src/messages/es.js';
import {
  CommandKind,
  CommandParseError,
} from '../../src/types/command-types.js';
import { createHarness } from './harness.js';
import type { Harness } from './harness.js';

const NOW = new Date('2026-12-12T12:00:00.000Z');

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
      /^Listo: "RED FOX" ahora apunta a \+\d{6,15}\.$/,
    );

    await harness.say('Admin', '!excusar RED FOX hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('matches an alias in a command without regard to case', async () => {
    await harness.say('Ana', '!alias Red Fox');
    await harness.say('Admin', '!excusar red fox hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );

    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toContain('Red Fox');
  });

  it('refuses a non-admin retarget and lets an admin change it', async () => {
    await harness.say('Ana', '!alias rojo');
    await harness.say('Beto', '!alias ROJO');

    expect(harness.lastReply()).toBe(
      'El apodo "ROJO" ya apunta a otro número. Solo un administrador puede cambiarlo.',
    );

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

  it('links an alias to the person mentioned in the command', async () => {
    await harness.say('Ana', '!racha');
    const phone = harness.memberId('Ana').split('@')[0];
    await harness.say('Beto', '!listo');

    await harness.sayMentioning('Beto', `!alias givanse @${phone}`, 'Ana');

    expect(harness.lastDirectReply('Beto')).toBe(
      `Listo: "givanse" ahora apunta a +${phone}.`,
    );

    await harness.say('Admin', '!excusar givanse hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('accepts an alias with spaces for a mentioned person and for the sender', async () => {
    await harness.say('Ana', '!listo');

    await harness.sayMentioning(
      'Beto',
      '!alias the red fox @5215500000001',
      'Ana',
    );
    await harness.say('Beto', '!alias the blue fox');
    await harness.say('Admin', '!excusar the red fox hoy');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Ana queda excusado el 2026-12-12. Su racha no se rompe.',
    );
    await harness.say('Admin', '!excusar the blue fox hoy');
    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: Beto queda excusado el 2026-12-12. Su racha no se rompe.',
    );
  });

  it('shows the alias in !ranking and !ranking-csv, and the phone number without one', async () => {
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!listo');
    await harness.say('Ana', '!alias The Red Fox 🦊');
    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '    ✅  🔥',
        ' 1  1   1  The Red Fox 🦊',
        ` 2  1   1  ${harness.phone('Beto')}`,
        '```',
      ].join('\n'),
    );

    await harness.say('Ana', '!ranking-csv');

    expect(harness.directFiles('Ana').at(-1)?.content).toContain(
      `1,The Red Fox 🦊,1,1,1\n2,${harness.phone('Beto')},1,1,1\n`,
    );
  });

  it('replaces the previous alias of a number when a new one is set', async () => {
    await harness.say('Ana', '!alias rojo');
    await harness.say('Ana', '!alias azul');
    await harness.say('Ana', '!listo');
    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '    ✅  🔥',
        ' 1  1   1  azul',
        '```',
      ].join('\n'),
    );

    await harness.say('Admin', '!excusar rojo hoy');

    expect(harness.lastDirectReply('Admin')).toMatch(/^No encontré/);
  });

  it('asks for a real mention when the @ is not a mention', async () => {
    await harness.say('Beto', '!alias givanse @gaston');

    expect(harness.lastDirectReply('Beto')).toBe(
      invalidCommand(CommandParseError.MissingMention, CommandKind.Alias),
    );
  });

  it('links an alias to the phone in the command', async () => {
    await harness.say('Ana', '!racha');
    const phone = harness.memberId('Ana').split('@')[0];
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
