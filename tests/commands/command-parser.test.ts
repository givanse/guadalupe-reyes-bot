import { describe, expect, it } from 'vitest';
import {
  looksLikeCommand,
  parseCommand,
} from '../../src/commands/command-parser.js';
import {
  CommandDateKind,
  AliasTargetKind,
  CommandKind,
  CommandParseError,
  CommandParseResultKind,
  MemberTargetKind,
  TimeZoneTargetKind,
} from '../../src/types/command-types.js';

describe('parseCommand', () => {
  it('parses !asistencia with an alias that has spaces', () => {
    expect(parseCommand('!asistencia  white   mouse')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Attendance,
        member: { kind: MemberTargetKind.Reference, reference: 'white mouse' },
      },
    });
  });

  it('parses !asistencia with a mention', () => {
    expect(parseCommand('!asistencia @5215511111111')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Attendance,
        member: { kind: MemberTargetKind.Mention },
      },
    });
  });

  it('requires a member for !asistencia', () => {
    expect(parseCommand('!asistencia')).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.MissingArguments,
      commandKind: CommandKind.Attendance,
    });
  });

  it('parses the hyphenated !ranking-csv as its own command', () => {
    expect(parseCommand('!ranking-csv')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.RankingCsv },
    });
    expect(parseCommand('!Ranking-CSV')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.RankingCsv },
    });
  });

  it('parses !info as a command without arguments', () => {
    expect(parseCommand('!info')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.Info },
    });
  });

  it('does not read !ranking-unknown as !ranking', () => {
    expect(parseCommand('!ranking-unknown')).toEqual({
      kind: CommandParseResultKind.NotACommand,
    });
  });

  it.each([
    ['!racha', CommandKind.Streak],
    ['!ranking', CommandKind.Ranking],
    ['!resumen', CommandKind.Summary],
    ['!ayuda', CommandKind.Help],
  ])('parses %s', (text, kind) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind },
    });
  });

  it('ignores case and surrounding whitespace', () => {
    expect(parseCommand('   !RACHA  ')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.Streak },
    });
    expect(parseCommand('\t!RaNkInG\n')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.Ranking },
    });
  });

  it('parses !zona with a valid IANA zone', () => {
    expect(parseCommand('!zona America/Mexico_City')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'America/Mexico_City',
        target: { kind: TimeZoneTargetKind.Sender },
      },
    });
  });

  it.each([
    ['UTC-6', '-06:00'],
    ['utc+5:30', '+05:30'],
    ['UTC +4', '+04:00'],
    ['GMT-0930', '-09:30'],
    ['-6', '-06:00'],
    ['+14', '+14:00'],
  ])('parses !zona %s as the UTC offset %s', (zone, offset) => {
    expect(parseCommand(`!zona ${zone}`)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: offset,
        target: { kind: TimeZoneTargetKind.Sender },
      },
    });
  });

  it.each(['UTC+15', 'UTC-6:75', 'UTC-', 'UTC--6', '6'])(
    'rejects the offset "%s"',
    (zone) => {
      expect(parseCommand(`!zona ${zone}`)).toEqual({
        kind: CommandParseResultKind.Invalid,
        error: CommandParseError.InvalidTimeZone,
        commandKind: CommandKind.TimeZone,
      });
    },
  );

  it('parses !zona with a mention as a zone for another person', () => {
    expect(parseCommand('!zona @5215511111111 america/Mexico_City')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'America/Mexico_City',
        target: {
          kind: TimeZoneTargetKind.Member,
          member: { kind: MemberTargetKind.Mention },
        },
      },
    });
  });

  it.each([
    ['!zona white mouse utc+1', 'white mouse', '+01:00'],
    ['!zona white mouse UTC +1', 'white mouse', '+01:00'],
    ['!zona Beto Asia/Dubai', 'Beto', 'Asia/Dubai'],
  ])(
    'parses "%s" as a zone for the member named by reference',
    (text, reference, timeZone) => {
      expect(parseCommand(text)).toEqual({
        kind: CommandParseResultKind.Parsed,
        command: {
          kind: CommandKind.TimeZone,
          timeZone,
          target: {
            kind: TimeZoneTargetKind.Member,
            member: { kind: MemberTargetKind.Reference, reference },
          },
        },
      });
    },
  );

  it.each(['!zona @5215511111111', '!zona @gaston   '])(
    'reports missing arguments for the mention without a zone in "%s"',
    (text) => {
      expect(parseCommand(text)).toEqual({
        kind: CommandParseResultKind.Invalid,
        error: CommandParseError.MissingArguments,
        commandKind: CommandKind.TimeZone,
      });
    },
  );

  it('canonicalizes the casing of the zone', () => {
    expect(parseCommand('!ZONA europe/madrid')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'Europe/Madrid',
        target: { kind: TimeZoneTargetKind.Sender },
      },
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
        member: { kind: MemberTargetKind.Reference, reference: 'Ana' },
        date: { kind: CommandDateKind.Absolute, date: '2026-12-10' },
      },
    });
  });

  it.each([
    ['excusar', CommandKind.Excuse],
    ['agregar', CommandKind.AddSubmission],
    ['borrar', CommandKind.RemoveSubmission],
  ])('parses !%s with a mention and a date', (name, kind) => {
    expect(parseCommand(`!${name} @5215511111111 ayer`)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind,
        member: { kind: MemberTargetKind.Mention },
        date: { kind: CommandDateKind.Yesterday },
      },
    });
  });

  it('requires a date after the mention', () => {
    expect(parseCommand('!excusar @5215511111111')).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.MissingArguments,
      commandKind: CommandKind.Excuse,
    });
  });

  it('joins every token between the command and the date as the member', () => {
    expect(parseCommand('!agregar  Tía   Lupe   2026-12-10')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.AddSubmission,
        member: { kind: MemberTargetKind.Reference, reference: 'Tía Lupe' },
        date: { kind: CommandDateKind.Absolute, date: '2026-12-10' },
      },
    });
  });

  it('keeps hoy and ayer as relative dates', () => {
    expect(parseCommand('!excusar Beto HOY')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Excuse,
        member: { kind: MemberTargetKind.Reference, reference: 'Beto' },
        date: { kind: CommandDateKind.Today },
      },
    });
    expect(parseCommand('!borrar Beto ayer')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.RemoveSubmission,
        member: { kind: MemberTargetKind.Reference, reference: 'Beto' },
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
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'America/Montevideo',
        target: { kind: TimeZoneTargetKind.Sender },
      },
    });
  });

  it('parses !excusar with a two-word member name', () => {
    expect(parseCommand('!excusar Maria Lopez 2026-12-01')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Excuse,
        member: { kind: MemberTargetKind.Reference, reference: 'Maria Lopez' },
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
    ['!alias red fox', 'red fox', null],
    ['!alias red fox 5512345678', 'red fox', '5512345678'],
    ['!alias red fox 55 1234 5678', 'red fox', '5512345678'],
    ['!alias red fox 55 1234-5678', 'red fox', '5512345678'],
    ['!alias red fox 55-1234-5678', 'red fox', '5512345678'],
    ['!alias red fox +55 1234 5678', 'red fox', '5512345678'],
    ['!alias red fox +55-1234-5678', 'red fox', '5512345678'],
    ['!alias red fox +52 155-1111-1111', 'red fox', '5215511111111'],
    ['!alias fox 123456', 'fox', '123456'],
    ['!alias fox 123456789012345', 'fox', '123456789012345'],
    ['!alias  RED   FOX  ', 'RED FOX', null],
    ['!alias Zorro 🦊', 'Zorro 🦊', null],
    ['!alias 🦊 5512345678', '🦊', '5512345678'],
    ['!ALIAS Red Fox', 'Red Fox', null],
  ])('parses %s', (text, alias, phone) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Alias,
        alias,
        target:
          phone === null
            ? { kind: AliasTargetKind.Sender }
            : { kind: AliasTargetKind.Phone, phone },
      },
    });
  });

  it.each([
    ['!alias givanse @5215511111111', 'givanse'],
    ['!alias Red   Fox @gaston', 'Red Fox'],
    ['!alias 🦊 Fox @gaston', '🦊 Fox'],
    ['!alias   GIVANSE   @5215511111111  ', 'GIVANSE'],
  ])('parses %s as an alias for a mentioned person', (text, alias) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Alias,
        alias,
        target: { kind: AliasTargetKind.Mention },
      },
    });
  });

  it.each([
    '!alias @5215511111111',
    '!alias 5512345678 @5215511111111',
    '!alias +55 1234 5678 @5215511111111',
    '!alias @5215511111111 givanse',
  ])('reports a missing shorthand for the mention in "%s"', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.InvalidAlias,
      commandKind: CommandKind.Alias,
    });
  });

  it.each(['!alias', '!alias   '])(
    'reports missing arguments for "%s"',
    (text) => {
      expect(parseCommand(text)).toEqual({
        kind: CommandParseResultKind.Invalid,
        error: CommandParseError.MissingArguments,
        commandKind: CommandKind.Alias,
      });
    },
  );

  it.each([
    '!alias 5512345678',
    '!alias 55 1234 5678',
    '!alias +5512345678',
    '!alias +55 1234 5678',
    '!alias 12345',
  ])('reports a missing shorthand for "%s"', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.InvalidAlias,
      commandKind: CommandKind.Alias,
    });
  });

  it.each([
    '!alias fox 12345',
    '!alias red fox 12 34',
    '!alias fox 1234567890123456',
  ])('reports an invalid phone for "%s"', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.InvalidPhone,
      commandKind: CommandKind.Alias,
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
    '!yo',
    '!stats',
    'Basket 2 hrs. !listos',
    'Basket 2 hrs. !vamos',
    'hola !yo',
    '!ranking-unknown por favor',
  ])('treats "%s" as not a command', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.NotACommand,
    });
  });

  it.each([
    '!listo',
    'Basket 2 hrs. !listo',
    'ya terminé !listo hoy',
    '!listo Basket 2 hrs.',
    '  Basket 2 hrs. !LISTO  ',
    'foto de la bici !listo💪',
  ])('parses "%s" as a check-in wherever the command sits', (text) => {
    expect(parseCommand(text)).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.CheckIn },
    });
  });

  it('uses the words after a later !zona as the zone', () => {
    expect(parseCommand('porfa !zona America/Mexico_City')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'America/Mexico_City',
        target: { kind: TimeZoneTargetKind.Sender },
      },
    });
  });

  it('keeps words before a later !zona out of the arguments', () => {
    expect(parseCommand('mi zona es !zona America/Mexico_City')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.TimeZone,
        timeZone: 'America/Mexico_City',
        target: { kind: TimeZoneTargetKind.Sender },
      },
    });
  });

  it('requires a zone after !zona when the command is last', () => {
    expect(parseCommand('America/Mexico_City !zona')).toEqual({
      kind: CommandParseResultKind.Invalid,
      error: CommandParseError.MissingArguments,
      commandKind: CommandKind.TimeZone,
    });
  });

  it('parses a later !asistencia with the member named after it', () => {
    expect(parseCommand('oye !asistencia white mouse')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: {
        kind: CommandKind.Attendance,
        member: { kind: MemberTargetKind.Reference, reference: 'white mouse' },
      },
    });
  });

  it('finds a known command after an unknown !token at the start', () => {
    expect(parseCommand('!vamos !listo')).toEqual({
      kind: CommandParseResultKind.Parsed,
      command: { kind: CommandKind.CheckIn },
    });
  });
});

describe('looksLikeCommand', () => {
  it.each(['!vamos', '!listo', 'Basket 2 hrs. !listo', 'porfa !zona UTC-6'])(
    'treats "%s" as command-like',
    (text) => {
      expect(looksLikeCommand(text)).toBe(true);
    },
  );

  it.each(['hola a todos', 'Basket 2 hrs. !listos', 'hoy corrí 5k !yo', ''])(
    'treats "%s" as ordinary text',
    (text) => {
      expect(looksLikeCommand(text)).toBe(false);
    },
  );
});
