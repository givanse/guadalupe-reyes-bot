import { describe, expect, it } from 'vitest';
import {
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import {
  alreadyCheckedIn,
  attendance,
  days,
  help,
  invalidCommand,
  noAttendanceYet,
  plural,
  streakStatus,
  timeZoneChanged,
  timeZoneLabel,
  UNSUPPORTED_IN_DIRECT,
  unsupportedInDirect,
} from '../../src/messages/es.js';
import { AttendanceStatus } from '../../src/types/attendance-types.js';
import type { AttendanceDay } from '../../src/types/attendance-types.js';
import {
  CommandKind,
  CommandParseError,
} from '../../src/types/command-types.js';
import type { LocalDate } from '../../src/types/identifiers.js';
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
    expect(text).toContain('!asistencia');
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
        '`!zona UTC+0`',
        'cambia tu zona horaria',
        '',
        '`!alias apodo número`',
        '`!alias apodo @persona`',
        'vincula un apodo a tu número, a otro número o a alguien mencionado',
        '',
        '`!asistencia alias`',
        '`!asistencia @persona`',
        'los días que cumplió o faltó una persona',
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

  it('shows yyyy-mm-dd as the date format on admin member-date commands', () => {
    const text = help(true, ChatKind.Group);

    expect(text).toContain('`!excusar @persona yyyy-mm-dd`');
    expect(text).toContain('`!excusar alias yyyy-mm-dd`');
    expect(text).toContain('`!agregar @persona yyyy-mm-dd`');
    expect(text).toContain('`!agregar alias yyyy-mm-dd`');
    expect(text).toContain('`!borrar @persona yyyy-mm-dd`');
    expect(text).toContain('`!borrar alias yyyy-mm-dd`');
  });

  it('shows the admin forms of !zona only to admins', () => {
    expect(help(true, ChatKind.Group)).toContain(
      [
        '`!zona alias UTC+0`',
        '`!zona @persona UTC+0`',
        'cambia la zona horaria de otra persona',
      ].join('\n'),
    );
    expect(help(false, ChatKind.Group)).not.toContain('!zona alias');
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

    expect(text).toContain('!excusar @persona');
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
    expect(missing).toContain('!alias apodo número');
    expect(phone).toContain('entre 6 y 15 dígitos');
    expect(alias).toContain('Falta el apodo.');
    expect(alias).toContain('!alias apodo número');
  });
});

describe('attendance', () => {
  function day(date: string, status: AttendanceStatus): AttendanceDay {
    return { date: date as LocalDate, status };
  }

  it('prints one row per month with day numbers, misses and excused days', () => {
    expect(
      attendance('Ana', [
        day('2026-12-12', AttendanceStatus.Checked),
        day('2026-12-13', AttendanceStatus.Checked),
        day('2026-12-14', AttendanceStatus.Missed),
        day('2026-12-15', AttendanceStatus.Excused),
        day('2026-12-16', AttendanceStatus.Checked),
        day('2027-01-01', AttendanceStatus.Checked),
        day('2027-01-02', AttendanceStatus.Checked),
        day('2027-01-03', AttendanceStatus.Missed),
      ]),
    ).toBe(
      ['📅 Asistencia de Ana', 'Dic 12 13 ❌ 🟡 16', 'Ene 01 02 ❌'].join('\n'),
    );
  });

  it('explains that there is nothing to show yet', () => {
    expect(noAttendanceYet('Ana')).toBe(
      'Ana todavía no tiene días registrados.',
    );
  });
});
