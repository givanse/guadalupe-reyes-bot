import { MEMBER_DIRECT_COMMANDS } from '../commands/direct-commands.js';
import { CHALLENGE_TOTAL_DAYS } from '../domain/challenge-day.js';
import { AttendanceStatus } from '../types/attendance-types.js';
import type { AttendanceDay } from '../types/attendance-types.js';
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
  [CommandKind.Alias]: 'alias',
  [CommandKind.Excuse]: 'excusar',
  [CommandKind.AddSubmission]: 'agregar',
  [CommandKind.RemoveSubmission]: 'borrar',
  [CommandKind.Info]: 'info',
  [CommandKind.Attendance]: 'asistencia',
};

export const RELATIVE_DATE_WORDS = {
  today: 'hoy',
  yesterday: 'ayer',
} as const;

const DATE_PLACEHOLDER = 'yyyy-mm-dd';
const UTC_OFFSET_PLACEHOLDER = 'UTC+0';

const COMMAND_SYNTAX: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: '!listo',
  [CommandKind.Streak]: '!racha',
  [CommandKind.Ranking]: '!ranking',
  [CommandKind.RankingCsv]: '!ranking-csv',
  [CommandKind.TimeZone]: `!zona ${UTC_OFFSET_PLACEHOLDER}`,
  [CommandKind.Help]: '!ayuda',
  [CommandKind.Alias]: '!alias apodo número\n!alias apodo @persona',
  [CommandKind.Excuse]: `!excusar @persona ${DATE_PLACEHOLDER}\n!excusar alias ${DATE_PLACEHOLDER}`,
  [CommandKind.AddSubmission]: `!agregar @persona ${DATE_PLACEHOLDER}\n!agregar alias ${DATE_PLACEHOLDER}`,
  [CommandKind.RemoveSubmission]: `!borrar @persona ${DATE_PLACEHOLDER}\n!borrar alias ${DATE_PLACEHOLDER}`,
  [CommandKind.Info]: '!info',
  [CommandKind.Attendance]: '!asistencia alias\n!asistencia @persona',
};

const COMMAND_DESCRIPTIONS: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: 'registra tu ejercicio de hoy',
  [CommandKind.Streak]: 'tu racha actual, por mensaje privado',
  [CommandKind.Ranking]: 'la tabla de rachas',
  [CommandKind.RankingCsv]: 'la tabla de rachas en un archivo CSV',
  [CommandKind.TimeZone]: 'cambia tu zona horaria',
  [CommandKind.Help]: 'esta ayuda',
  [CommandKind.Alias]: 'vincula un apodo a tu número, a otro número o a alguien mencionado',
  [CommandKind.Excuse]: 'excusa un día sin romper la racha',
  [CommandKind.AddSubmission]: 'registra un día a mano',
  [CommandKind.RemoveSubmission]: 'borra el registro de un día',
  [CommandKind.Info]: 'lista los miembros con su alias, nombre, zona horaria y número',
  [CommandKind.Attendance]: 'los días que cumplió o faltó una persona',
};

const MEMBER_COMMANDS = [
  CommandKind.CheckIn,
  CommandKind.Streak,
  CommandKind.Ranking,
  CommandKind.RankingCsv,
  CommandKind.TimeZone,
  CommandKind.Alias,
  CommandKind.Attendance,
  CommandKind.Help,
] as const;

const ADMIN_COMMANDS = [
  CommandKind.Excuse,
  CommandKind.AddSubmission,
  CommandKind.RemoveSubmission,
  CommandKind.Info,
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
    syntax: `!zona alias ${UTC_OFFSET_PLACEHOLDER}\n!zona @persona ${UTC_OFFSET_PLACEHOLDER}`,
    description: 'cambia la zona horaria de otra persona',
  },
];

function helpEntryOf(kind: CommandKind): HelpEntry {
  return {
    syntax: COMMAND_SYNTAX[kind],
    description: COMMAND_DESCRIPTIONS[kind],
  };
}

function helpEntriesFor(
  kinds: readonly CommandKind[],
  extras: readonly HelpEntry[] = [],
): HelpEntry[] {
  return [...kinds.map(helpEntryOf), ...extras];
}

function formatHelpEntry(entry: HelpEntry): string {
  const syntax = entry.syntax
    .split('\n')
    .map((line) => {
      return `\`${line}\``;
    })
    .join('\n');
  return `${syntax}\n${entry.description}`;
}

function helpSection(title: string, entries: readonly HelpEntry[]): string {
  const rendered = entries.map(formatHelpEntry);
  return [`*${title}*`, ...rendered].join('\n\n');
}

function markdownSection(title: string, entries: readonly HelpEntry[]): string {
  const rendered = entries.map((entry) => {
    const syntax = entry.syntax
      .split('\n')
      .map((line) => {
        return `\`${line}\``;
      })
      .join('\n');
    return `${syntax}\n\n${entry.description}`;
  });
  return [`## ${title}`, ...rendered].join('\n\n');
}

export function help(isAdmin: boolean, chatKind: ChatKind): string {
  const memberOnlyDirect = chatKind === ChatKind.Direct && !isAdmin;
  const sections = [
    memberOnlyDirect
      ? '*¡Hola!* Por mensaje privado puedo hacer esto:'
      : '*¡Hola!* Para registrar tu ejercicio del día, manda `!listo`.',
    helpSection(
      'Comandos',
      helpEntriesFor(
        memberOnlyDirect ? MEMBER_DIRECT_COMMANDS : MEMBER_COMMANDS,
      ),
    ),
  ];
  if (isAdmin) {
    sections.push(
      helpSection(
        'Para administradores',
        helpEntriesFor(ADMIN_COMMANDS, ADMIN_EXTRA_HELP),
      ),
    );
  }
  return sections.join('\n\n');
}

export function commandsMarkdown(): string {
  return [
    '# Commands',
    '',
    'Generated from `src/messages/es.ts`. Do not edit by hand. Run `npm run commands:md`.',
    '',
    markdownSection('Comandos', helpEntriesFor(MEMBER_COMMANDS)),
    '',
    markdownSection(
      'Para administradores',
      helpEntriesFor(ADMIN_COMMANDS, ADMIN_EXTRA_HELP),
    ),
    '',
  ].join('\n');
}

export interface MemberInfoRow {
  alias: string;
  name: string;
  number: string;
  timeZone: string;
}

export function memberInfo(rows: readonly MemberInfoRow[]): string {
  const entries = rows.map((row) => {
    return [row.alias, row.name, row.number, row.timeZone].join('\n');
  });
  return [
    `*Grupo* (${plural(rows.length, 'miembro', 'miembros')})`,
    ...entries,
  ].join('\n\n');
}

export const CHECK_IN_REACTION = '💪';

export function streakStatus(name: string, currentStreak: number): string {
  return `¡Bien, ${name}! 💪 Llevas ${days(currentStreak)} de racha.`;
}

const MONTH_NAMES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

function attendanceToken(day: AttendanceDay): string {
  switch (day.status) {
    case AttendanceStatus.Checked: {
      return day.date.slice(8);
    }
    case AttendanceStatus.Missed: {
      return '❌';
    }
    case AttendanceStatus.Excused: {
      return '🟡';
    }
    default: {
      const unreachable: never = day.status;
      return unreachable;
    }
  }
}

export function noAttendanceYet(name: string): string {
  return `${name} todavía no tiene días registrados.`;
}

export function attendance(
  name: string,
  attendanceDays: readonly AttendanceDay[],
): string {
  const tokensByMonth = new Map<string, string[]>();
  for (const day of attendanceDays) {
    const month = day.date.slice(0, 7);
    const tokens = tokensByMonth.get(month) ?? [];
    tokens.push(attendanceToken(day));
    tokensByMonth.set(month, tokens);
  }
  const rows = [...tokensByMonth].map(([month, tokens]) => {
    const monthName = MONTH_NAMES[Number(month.slice(5)) - 1];
    return `${monthName} ${tokens.join(' ')}`;
  });
  return [`📅 Asistencia de ${name}`, ...rows].join('\n');
}

export function alreadyCheckedIn(name: string, currentStreak: number): string {
  return `Hoy ya cumpliste, ${name}. Llevas ${days(currentStreak)} de racha.`;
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

const RANKING_POSITION_WIDTH = 2;
const RANKING_GAP_AFTER_POSITION = 2;
const RANKING_GAP_BETWEEN_STATS = 3;
const RANKING_GAP_BEFORE_LABEL = 2;
const RANKING_EMOJI_COLUMNS = 2;

function rankingPositionWidth(count: number): number {
  return Math.max(RANKING_POSITION_WIDTH, String(count).length);
}

function rankingStatWidth(entries: readonly RankingEntry[]): number {
  let width = 1;
  for (const entry of entries) {
    width = Math.max(
      width,
      String(entry.total).length,
      String(entry.current).length,
    );
  }
  return width;
}

function rankingTableHeader(positionWidth: number, statWidth: number): string {
  const beforeCheck = positionWidth + RANKING_GAP_AFTER_POSITION - 1;
  const betweenEmoji =
    statWidth + RANKING_GAP_BETWEEN_STATS - RANKING_EMOJI_COLUMNS;
  return `${' '.repeat(beforeCheck)}✅${' '.repeat(betweenEmoji)}🔥`;
}

function rankingTableRow(
  position: number,
  entry: RankingEntry,
  positionWidth: number,
  statWidth: number,
): string {
  const rank = String(position).padStart(positionWidth);
  const total = String(entry.total).padStart(statWidth);
  const current = String(entry.current).padStart(statWidth);
  return `${rank}${' '.repeat(RANKING_GAP_AFTER_POSITION)}${total}${' '.repeat(RANKING_GAP_BETWEEN_STATS)}${current}${' '.repeat(RANKING_GAP_BEFORE_LABEL)}${entry.label}`;
}

export function ranking(entries: readonly RankingEntry[], day: number): string {
  if (entries.length === 0) {
    return NO_MEMBERS_YET;
  }
  const positionWidth = rankingPositionWidth(entries.length);
  const statWidth = rankingStatWidth(entries);
  const rows = entries.map((entry, index) => {
    return rankingTableRow(index + 1, entry, positionWidth, statWidth);
  });
  return [
    `🏆 Ranking – día ${day} / ${CHALLENGE_TOTAL_DAYS}`,
    '```',
    rankingTableHeader(positionWidth, statWidth),
    ...rows,
    '```',
  ].join('\n');
}

export function summary(
  done: readonly RankingEntry[],
  pending: readonly RankingEntry[],
  topStreaks: readonly RankingEntry[],
  timeZoneLabel: string,
): string {
  const memberCount = done.length + pending.length;
  const doneLines =
    done.length === 0
      ? [SUMMARY_NOBODY_DONE]
      : done.map((entry) => {
          return `• ${entry.label} (${days(entry.current)})`;
        });
  const pendingLine =
    pending.length === 0
      ? SUMMARY_NOBODY_PENDING
      : pending
          .map((entry) => {
            return entry.label;
          })
          .join(', ');
  const topLines =
    topStreaks.length === 0
      ? [NO_STREAKS_YET]
      : topStreaks.map((entry, index) => {
          return `${index + 1}. ${entry.label}: ${days(entry.current)}`;
        });
  return [
    `📋 Resumen del día – ${timeZoneLabel}`,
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
