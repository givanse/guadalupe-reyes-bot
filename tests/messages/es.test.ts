import { describe, expect, it } from 'vitest';
import {
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import {
  alreadyCheckedIn,
  days,
  help,
  invalidCommand,
  plural,
  streakStatus,
  timeZoneChanged,
  timeZoneLabel,
  UNSUPPORTED_IN_DIRECT,
  unsupportedInDirect,
} from '../../src/messages/es.js';
import {
  CommandKind,
  CommandParseError,
} from '../../src/types/command-types.js';
import { ChatKind } from '../../src/types/whatsapp-types.js';

describe('help', () => {
  it('lists the group commands in the group', () => {
    const text = help(false, ChatKind.Group);

    expect(text).toContain('!listo');
    expect(text).toContain('!racha');
    expect(text).not.toContain('!excusar');
  });

  it('lists only the direct message commands for a member in a direct message', () => {
    const text = help(false, ChatKind.Direct);

    expect(text).toContain('!racha');
    expect(text).toContain('!ranking');
    expect(text).toContain('!zona');
    expect(text).toContain('!alias');
    expect(text).toContain('!ayuda');
    expect(text).not.toContain('!listo');
    expect(text).not.toContain('!excusar');
  });

  it('lists every command for an admin in a direct message', () => {
    const text = help(true, ChatKind.Direct);

    expect(text).toContain('!listo');
    expect(text).toContain('!excusar');
  });

  it('formats the help with bold headings, monospace commands and blank lines', () => {
    expect(help(false, ChatKind.Direct)).toBe(
      [
        '*¡Hola!* Por mensaje privado puedo hacer esto:',
        '',
        '*Comandos*',
        '',
        '`!racha`',
        'tu racha actual, por mensaje privado',
        '',
        '`!ranking`',
        'la tabla de rachas',
        '',
        '`!ranking-csv`',
        'la tabla de rachas en un archivo CSV',
        '',
        '`!zona <zona horaria, por ejemplo UTC-6>`',
        'cambia tu zona horaria',
        '',
        '`!alias <apodo> [número]`',
        '`!alias @persona <apodo>`',
        'vincula un apodo a un número o a alguien mencionado',
        '',
        '`!ayuda`',
        'esta ayuda',
      ].join('\n'),
    );
  });

  it('adds the admin commands as their own section after the member commands', () => {
    const text = help(true, ChatKind.Group);

    expect(text).toContain('*Para administradores*\n\n`!excusar ');
    expect(text.indexOf('*Comandos*')).toBeLessThan(
      text.indexOf('*Para administradores*'),
    );
  });

  it('shows the admin form of !zona only to admins', () => {
    expect(help(true, ChatKind.Group)).toContain(
      '`!zona @persona <zona horaria>`\ncambia la zona horaria de otra persona',
    );
    expect(help(false, ChatKind.Group)).not.toContain('!zona @persona');
    expect(help(false, ChatKind.Direct)).not.toContain('!zona @persona');
  });

  it('puts the unsupported notice before the direct message help', () => {
    expect(unsupportedInDirect(false)).toBe(
      `${UNSUPPORTED_IN_DIRECT}\n\n${help(false, ChatKind.Direct)}`,
    );
  });
});

describe('es messages', () => {
  it('pluralizes days', () => {
    expect(days(0)).toBe('0 días');
    expect(days(1)).toBe('1 día');
    expect(days(3)).toBe('3 días');
  });

  it('pluralizes arbitrary nouns', () => {
    expect(plural(1, 'registro', 'registros')).toBe('1 registro');
    expect(plural(12, 'registro', 'registros')).toBe('12 registros');
  });

  it('interpolates the name and streak in the check-in reply', () => {
    const one = streakStatus('Tía Lupe', 1);
    const many = streakStatus('Tía Lupe', 5);

    expect(one).toContain('Tía Lupe');
    expect(one).toContain('1 día');
    expect(one).not.toContain('1 días');
    expect(many).toContain('5 días');
    expect(one.startsWith('¡')).toBe(true);
  });

  it('says the day is already recorded and includes the streak', () => {
    expect(alreadyCheckedIn('Ana', 1)).toBe(
      'Hoy ya cumpliste, Ana. Llevas 1 día de racha.',
    );
    expect(alreadyCheckedIn('Ana', 3)).toBe(
      'Hoy ya cumpliste, Ana. Llevas 3 días de racha.',
    );
  });

  it('interpolates zone and date in the time zone confirmation', () => {
    const zone = parseTimeZoneId('Europe/Madrid');
    const date = parseLocalDate('2026-12-13');
    if (zone === null || date === null) {
      throw new Error('bad fixture');
    }

    const text = timeZoneChanged('Ana', zone, date);

    expect(text).toContain('Ana');
    expect(text).toContain('Europe/Madrid');
    expect(text).toContain('2026-12-13');
  });

  it.each([
    ['-06:00', 'UTC-6'],
    ['+05:30', 'UTC+5:30'],
    ['+00:00', 'UTC+0'],
    ['Europe/Madrid', 'Europe/Madrid'],
  ])('labels the zone %s as %s', (id, label) => {
    const zone = parseTimeZoneId(id);
    if (zone === null) {
      throw new Error('bad fixture');
    }

    expect(timeZoneLabel(zone)).toBe(label);
  });

  it('includes the usage line of the intended command when invalid', () => {
    const text = invalidCommand(
      CommandParseError.InvalidDate,
      CommandKind.Excuse,
    );

    expect(text).toContain('!excusar <miembro>');
    expect(text).toContain('hoy');
  });

  it('explains alias parse errors and shows the usage', () => {
    const missing = invalidCommand(
      CommandParseError.MissingArguments,
      CommandKind.Alias,
    );
    const phone = invalidCommand(
      CommandParseError.InvalidPhone,
      CommandKind.Alias,
    );
    const alias = invalidCommand(
      CommandParseError.InvalidAlias,
      CommandKind.Alias,
    );

    expect(missing).toContain('Faltan datos.');
    expect(missing).toContain('!alias <apodo> [número]');
    expect(phone).toContain('entre 6 y 15 dígitos');
    expect(alias).toContain('Falta el apodo.');
    expect(alias).toContain('!alias <apodo> [número]');
  });
});
