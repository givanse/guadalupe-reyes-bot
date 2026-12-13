import { describe, expect, it } from 'vitest';
import { parseCommand } from '../../src/commands/command-parser.js';
import {
  CommandDateKind,
  CommandKind,
  CommandParseError,
  CommandParseResultKind,
} from '../../src/types/command-types.js';

describe('parseCommand', () => {
  it.each([
    ['!yo', CommandKind.Me],
    ['!stats', CommandKind.Stats],
    ['!ranking', CommandKind.Ranking],
    ['!ayuda', CommandKind.Help],
    ['!id', CommandKind.Identity],
  ])('parses %s', (text, kind) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind },
    });
  });

  it('ignores case and surrounding whitespace', () => {
    expect(parseCommand('   !YO  ')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.Me },
    });
    expect(parseCommand('\t!RaNkInG\n')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.Ranking },
    });
  });

  it('parses !zona with a valid IANA zone', () => {
    expect(parseCommand('!zona America/Mexico_City')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.TimeZone, timeZone: 'America/Mexico_City' },
    });
  });

  it('canonicalizes the casing of the zone', () => {
    expect(parseCommand('!ZONA europe/madrid')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.TimeZone, timeZone: 'Europe/Madrid' },
    });
  });

  it('rejects an unknown zone', () => {
    expect(parseCommand('!zona Mars/Olympus')).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.InvalidTimeZone,
      commandKind: CommandKind.TimeZone,
    });
  });

  it('requires a zone for !zona', () => {
    expect(parseCommand('!zona')).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.MissingArguments,
      commandKind: CommandKind.TimeZone,
    });
  });

  it.each([
    ['excusar', CommandKind.Excuse],
    ['agregar', CommandKind.AddSubmission],
    ['borrar', CommandKind.RemoveSubmission],
  ])('parses !%s with a member and an absolute date', (name, kind) => {
    expect(parseCommand(`!${name} Ana 2026-12-10`)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind,
        memberReference: 'Ana',
        date: { kind: CommandDateKind.Absolute, date: '2026-12-10' },
      },
    });
  });

  it('joins every token between the command and the date as the member', () => {
    expect(parseCommand('!agregar  Tía   Lupe   2026-12-10')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.AddSubmission,
        memberReference: 'Tía Lupe',
        date: { kind: CommandDateKind.Absolute, date: '2026-12-10' },
      },
    });
  });

  it('keeps hoy and ayer as relative dates', () => {
    expect(parseCommand('!excusar Beto HOY')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Excuse,
        memberReference: 'Beto',
        date: { kind: CommandDateKind.Today },
      },
    });
    expect(parseCommand('!borrar Beto ayer')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.RemoveSubmission,
        memberReference: 'Beto',
        date: { kind: CommandDateKind.Yesterday },
      },
    });
  });

  it.each(['!agregar', '!agregar Ana', '!agregar 2026-12-10'])(
    'reports missing arguments for "%s"',
    (text) => {
      expect(parseCommand(text)).toEqual({
        kind: CommandParseResultKind.Invalid,
        error: CommandParseError.MissingArguments,
        commandKind: CommandKind.AddSubmission,
      });
    },
  );

  it.each([
    '!listo',
    '!Listo!',
    '!LISTO',
    '!listo💪',
    '!listo💪 hoy',
    '!listo hice pesas',
  ])('parses "%s" as a check-in and drops the rest', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.CheckIn },
    });
  });

  it('parses !zona America/Montevideo', () => {
    expect(parseCommand('!zona America/Montevideo')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.TimeZone, timeZone: 'America/Montevideo' },
    });
  });

  it('parses !excusar with a two-word member name', () => {
    expect(parseCommand('!excusar Maria Lopez 2026-12-01')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Excuse,
        memberReference: 'Maria Lopez',
        date: { kind: CommandDateKind.Absolute, date: '2026-12-01' },
      },
    });
  });

  it.each([
    '!excusar Ana mañana',
    '!excusar Ana 2026-02-30',
    '!excusar Ana 12/10/2026',
  ])('reports an invalid date for "%s"', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.InvalidDate,
      commandKind: CommandKind.Excuse,
    });
  });

  it.each([
    'listo, 30 minutos de bici',
    '¡Listo!',
    'hoy corrí 5k !yo',
    '',
    '!hola',
    '!',
    '!   ',
    '!!! qué bien',
    '!vamos que se puede',
    '!listos',
    '!vamos',
  ])(
    'treats "%s" as not a command',
    (text) => {
      expect(parseCommand(text)).toEqual({
        kind: CommandParseResultKind.NotACommand,
      });
    },
  );
});
