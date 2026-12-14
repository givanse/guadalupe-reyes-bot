import { MEMBER_DIRECT_COMMANDS } from '../commands/direct-commands.js';
import { CommandKind, CommandParseError } from '../types/command-types.js';
import type { LocalDate, TimeZoneId } from '../types/identifiers.js';
import type { RankingEntry } from '../types/stats-types.js';
import { ChatKind } from '../types/whatsapp-types.js';

export const COMMAND_NAMES: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: 'listo',
  [CommandKind.Streak]: 'racha',
  [CommandKind.Ranking]: 'ranking',
  [CommandKind.RankingCsv]: 'ranking-csv',
  [CommandKind.TimeZone]: 'zona',
  [CommandKind.Help]: 'ayuda',
  [CommandKind.Identity]: 'id',
  [CommandKind.Alias]: 'alias',
  [CommandKind.Excuse]: 'excusar',
  [CommandKind.AddSubmission]: 'agregar',
  [CommandKind.RemoveSubmission]: 'borrar',
  [CommandKind.Group]: 'group',
};

export const RELATIVE_DATE_WORDS = {
  today: 'hoy',
  yesterday: 'ayer',
} as const;

const DATE_PLACEHOLDER = '<fecha: AAAA-MM-DD, hoy o ayer>';

const COMMAND_SYNTAX: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: '!listo',
  [CommandKind.Streak]: '!racha',
  [CommandKind.Ranking]: '!ranking',
  [CommandKind.RankingCsv]: '!ranking-csv',
  [CommandKind.TimeZone]: '!zona <zona horaria, por ejemplo UTC-6>',
  [CommandKind.Help]: '!ayuda',
  [CommandKind.Identity]: '!id',
  [CommandKind.Alias]: '!alias <apodo> [número]\n!alias @persona <apodo>',
  [CommandKind.Excuse]: `!excusar <miembro> ${DATE_PLACEHOLDER}`,
  [CommandKind.AddSubmission]: `!agregar <miembro> ${DATE_PLACEHOLDER}`,
  [CommandKind.RemoveSubmission]: `!borrar <miembro> ${DATE_PLACEHOLDER}`,
  [CommandKind.Group]: '!group',
};

const COMMAND_DESCRIPTIONS: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: 'registra tu ejercicio de hoy',
  [CommandKind.Streak]: 'tu racha actual, por mensaje privado',
  [CommandKind.Ranking]: 'la tabla de rachas',
  [CommandKind.RankingCsv]: 'la tabla de rachas en un archivo CSV',
  [CommandKind.TimeZone]: 'cambia tu zona horaria',
  [CommandKind.Help]: 'esta ayuda',
  [CommandKind.Identity]: 'tu id de WhatsApp',
  [CommandKind.Alias]: 'vincula un apodo a un número o a alguien mencionado',
  [CommandKind.Excuse]: 'excusa un día sin romper la racha',
  [CommandKind.AddSubmission]: 'registra un día a mano',
  [CommandKind.RemoveSubmission]: 'borra el registro de un día',
  [CommandKind.Group]: 'lista los miembros con su alias, zona horaria y número',
};

const MEMBER_COMMANDS = [
  CommandKind.CheckIn,
  CommandKind.Streak,
  CommandKind.Ranking,
  CommandKind.RankingCsv,
  CommandKind.TimeZone,
  CommandKind.Identity,
  CommandKind.Alias,
  CommandKind.Help,
] as const;

const ADMIN_COMMANDS = [
  CommandKind.Excuse,
  CommandKind.AddSubmission,
  CommandKind.RemoveSubmission,
  CommandKind.Group,
] as const;

export const ADMIN_ONLY = 'Ese comando es solo para administradores.';

export const NO_MEMBERS_YET = 'Todavía no hay nadie registrado.';

export const NO_STREAKS_YET =
  'Nadie tiene racha todavía. ¡Hoy es buen día para empezar!';

export const SUMMARY_NOBODY_DONE = 'Nadie ha reportado todavía.';

export const SUMMARY_NOBODY_PENDING = '¡Todos cumplieron hoy! 🎉';

export function plural(
  count: number,
  singular: string,
  pluralForm: string,
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function days(count: number): string {
  return plural(count, 'día', 'días');
}

export function usage(kind: CommandKind): string {
  return `Uso: ${COMMAND_SYNTAX[kind]}`;
}

function parseErrorReason(error: CommandParseError): string {
  switch (error) {
    case CommandParseError.MissingArguments: {
      return 'Faltan datos.';
    }
    case CommandParseError.InvalidDate: {
      return 'No entendí la fecha. Usa AAAA-MM-DD, hoy o ayer.';
    }
    case CommandParseError.InvalidTimeZone: {
      return 'No reconozco esa zona horaria. Escríbela como UTC-6 o UTC+5:30.';
    }
    case CommandParseError.InvalidPhone: {
      return 'El número tiene que tener entre 6 y 15 dígitos.';
    }
    case CommandParseError.InvalidAlias: {
      return 'Falta el apodo.';
    }
    case CommandParseError.MissingMention: {
      return 'Menciona a la persona escribiendo @ y eligiéndola de la lista.';
    }
    default: {
      const unreachable: never = error;
      return unreachable;
    }
  }
}

export function invalidCommand(
  error: CommandParseError,
  kind: CommandKind,
): string {
  return `${parseErrorReason(error)}\n${usage(kind)}`;
}

export const UNSUPPORTED_IN_DIRECT =
  'Eso no se puede usar por mensaje privado.';

interface HelpEntry {
  syntax: string;
  description: string;
}

const ADMIN_EXTRA_HELP: readonly HelpEntry[] = [
  {
    syntax: '!zona @persona <zona horaria>',
    description: 'cambia la zona horaria de otra persona',
  },
];

function helpEntryOf(kind: CommandKind): HelpEntry {
  return {
    syntax: COMMAND_SYNTAX[kind],
    description: COMMAND_DESCRIPTIONS[kind],
  };
}

function helpSection(title: string, entries: readonly HelpEntry[]): string {
  const rendered = entries.map((entry) => {
    const syntax = entry.syntax
      .split('\n')
      .map((line) => {
        return `\`${line}\``;
      })
      .join('\n');
    return `${syntax}\n${entry.description}`;
  });
  return [`*${title}*`, ...rendered].join('\n\n');
}

export function help(isAdmin: boolean, chatKind: ChatKind): string {
  const memberOnlyDirect = chatKind === ChatKind.Direct && !isAdmin;
  const sections = [
    memberOnlyDirect
      ? '*¡Hola!* Por mensaje privado puedo hacer esto:'
      : '*¡Hola!* Para registrar tu ejercicio del día, manda `!listo`.',
    helpSection(
      'Comandos',
      (memberOnlyDirect ? MEMBER_DIRECT_COMMANDS : MEMBER_COMMANDS).map(
        helpEntryOf,
      ),
    ),
  ];
  if (isAdmin) {
    sections.push(
      helpSection('Para administradores', [
        ...ADMIN_COMMANDS.map(helpEntryOf),
        ...ADMIN_EXTRA_HELP,
      ]),
    );
  }
  return sections.join('\n\n');
}

export interface GroupConfigRow {
  alias: string;
  timeZone: string;
  number: string;
}

const GROUP_CONFIG_HEADERS = ['alias', 'zona horaria', 'número'] as const;
const GROUP_CONFIG_GAP = '  ';

export function groupConfig(rows: readonly GroupConfigRow[]): string {
  const table = [
    [...GROUP_CONFIG_HEADERS],
    ...rows.map((row) => {
      return [row.alias, row.timeZone, row.number];
    }),
  ];
  const widths = GROUP_CONFIG_HEADERS.map((_header, column) => {
    return Math.max(
      ...table.map((cells) => {
        return (cells[column] ?? '').length;
      }),
    );
  });
  const lines = table.map((cells) => {
    return cells
      .map((cell, column) => {
        return column === cells.length - 1
          ? cell
          : cell.padEnd(widths[column] ?? 0);
      })
      .join(GROUP_CONFIG_GAP);
  });
  return [
    `*Grupo* (${plural(rows.length, 'miembro', 'miembros')})`,
    ['```', ...lines, '```'].join('\n'),
  ].join('\n\n');
}

export const CHECK_IN_REACTION = '💪';

export function streakStatus(name: string, currentStreak: number): string {
  return `¡Bien, ${name}! 💪 Llevas ${days(currentStreak)} de racha.`;
}

export function alreadyCheckedIn(name: string, currentStreak: number): string {
  return `Hoy ya cumpliste, ${name}. Llevas ${days(currentStreak)} de racha.`;
}

export function identity(id: string): string {
  return `Tu id es: ${id}`;
}

const OFFSET_ID = /^([+-])(\d{2}):(\d{2})$/;

export function timeZoneLabel(timeZone: TimeZoneId): string {
  const match = OFFSET_ID.exec(timeZone);
  if (match === null) {
    return timeZone;
  }
  const minutes = match[3] === '00' ? '' : `:${match[3]}`;
  return `UTC${match[1]}${Number(match[2])}${minutes}`;
}

export function timeZoneChanged(
  name: string,
  timeZone: TimeZoneId,
  today: LocalDate,
): string {
  return `Listo, ${name}: tu zona horaria ahora es ${timeZoneLabel(timeZone)}. Para ti hoy es ${today}.`;
}

export function timeZoneChangedFor(
  name: string,
  timeZone: TimeZoneId,
  today: LocalDate,
): string {
  return `Listo: la zona horaria de ${name} ahora es ${timeZoneLabel(timeZone)}. Para esa persona hoy es ${today}.`;
}

export function ranking(entries: readonly RankingEntry[]): string {
  if (entries.length === 0) {
    return NO_MEMBERS_YET;
  }
  return [
    '🏆 Ranking',
    ...entries.map((entry, index) => {
      return `${index + 1}. ${entry.total} total ${entry.current} racha ${entry.member.displayName}`;
    }),
  ].join('\n');
}

export function summary(
  done: readonly RankingEntry[],
  pending: readonly RankingEntry[],
  topStreaks: readonly RankingEntry[],
): string {
  const memberCount = done.length + pending.length;
  const doneLines =
    done.length === 0
      ? [SUMMARY_NOBODY_DONE]
      : done.map((entry) => {
          return `• ${entry.member.displayName} (${days(entry.current)})`;
        });
  const pendingLine =
    pending.length === 0
      ? SUMMARY_NOBODY_PENDING
      : pending
          .map((entry) => {
            return entry.member.displayName;
          })
          .join(', ');
  const topLines =
    topStreaks.length === 0
      ? [NO_STREAKS_YET]
      : topStreaks.map((entry, index) => {
          return `${index + 1}. ${entry.member.displayName}: ${days(entry.current)}`;
        });
  return [
    '📋 Resumen del día',
    '',
    `✅ Ya cumplieron (${done.length} de ${memberCount}):`,
    ...doneLines,
    '',
    '⏳ Pendientes:',
    pendingLine,
    '',
    '🔥 Mejores rachas:',
    ...topLines,
  ].join('\n');
}

export function aliasPointsTo(alias: string, phone: string): string {
  return `Listo: "${alias}" ahora apunta a +${phone}.`;
}

export function aliasChangeRefused(alias: string): string {
  return `El apodo "${alias}" ya apunta a otro número. Solo un administrador puede cambiarlo.`;
}

export function memberNotFound(reference: string): string {
  return `No encontré a un solo miembro que coincida con "${reference}". Usa su nombre completo o su número.`;
}

export function futureDate(name: string, date: LocalDate): string {
  return `No puedo agregar el ${date}: para ${name} esa fecha todavía no llega.`;
}

export function submissionAdded(name: string, date: LocalDate): string {
  return `Listo: agregué el ${date} a ${name}.`;
}

export function submissionAlreadyExists(name: string, date: LocalDate): string {
  return `${name} ya tenía registrado el ${date}.`;
}

export function submissionRemoved(name: string, date: LocalDate): string {
  return `Listo: borré el registro del ${date} de ${name}.`;
}

export function nothingToRemove(name: string, date: LocalDate): string {
  return `${name} no tiene registro el ${date}, no hay nada que borrar.`;
}

export function dayExcused(name: string, date: LocalDate): string {
  return `Listo: ${name} queda excusado el ${date}. Su racha no se rompe.`;
}

export function dayAlreadyExcused(name: string, date: LocalDate): string {
  return `${name} ya estaba excusado el ${date}.`;
}

export function unsupportedInDirect(isAdmin: boolean): string {
  return `${UNSUPPORTED_IN_DIRECT}\n\n${help(isAdmin, ChatKind.Direct)}`;
}
