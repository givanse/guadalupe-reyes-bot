import { MEMBER_DIRECT_COMMANDS } from '../commands/direct-commands.js';
import { CommandKind, CommandParseError } from '../types/command-types.js';
import type { LocalDate, TimeZoneId } from '../types/identifiers.js';
import type { RankingEntry } from '../types/stats-types.js';
import { ChatKind } from '../types/whatsapp-types.js';

export const COMMAND_NAMES: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: 'listo',
  [CommandKind.Me]: 'yo',
  [CommandKind.Streak]: 'racha',
  [CommandKind.Stats]: 'stats',
  [CommandKind.Ranking]: 'ranking',
  [CommandKind.TimeZone]: 'zona',
  [CommandKind.Help]: 'ayuda',
  [CommandKind.Identity]: 'id',
  [CommandKind.Alias]: 'alias',
  [CommandKind.Excuse]: 'excusar',
  [CommandKind.AddSubmission]: 'agregar',
  [CommandKind.RemoveSubmission]: 'borrar',
};

export const RELATIVE_DATE_WORDS = {
  today: 'hoy',
  yesterday: 'ayer',
} as const;

const DATE_PLACEHOLDER = '<fecha: AAAA-MM-DD, hoy o ayer>';

const COMMAND_SYNTAX: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: '!listo',
  [CommandKind.Me]: '!yo',
  [CommandKind.Streak]: '!racha',
  [CommandKind.Stats]: '!stats',
  [CommandKind.Ranking]: '!ranking',
  [CommandKind.TimeZone]:
    '!zona <zona horaria, por ejemplo America/Mexico_City>',
  [CommandKind.Help]: '!ayuda',
  [CommandKind.Identity]: '!id',
  [CommandKind.Alias]: '!alias <apodo> [número]',
  [CommandKind.Excuse]: `!excusar <miembro> ${DATE_PLACEHOLDER}`,
  [CommandKind.AddSubmission]: `!agregar <miembro> ${DATE_PLACEHOLDER}`,
  [CommandKind.RemoveSubmission]: `!borrar <miembro> ${DATE_PLACEHOLDER}`,
};

const COMMAND_DESCRIPTIONS: Record<CommandKind, string> = {
  [CommandKind.CheckIn]: 'registra tu ejercicio de hoy',
  [CommandKind.Me]: 'tu racha y tu progreso',
  [CommandKind.Streak]: 'tu racha actual, por mensaje privado',
  [CommandKind.Stats]: 'cómo va el grupo hoy',
  [CommandKind.Ranking]: 'la tabla de rachas',
  [CommandKind.TimeZone]: 'cambia tu zona horaria',
  [CommandKind.Help]: 'esta ayuda',
  [CommandKind.Identity]: 'tu id de WhatsApp',
  [CommandKind.Alias]: 'vincula un apodo a un número',
  [CommandKind.Excuse]: 'excusa un día sin romper la racha',
  [CommandKind.AddSubmission]: 'registra un día a mano',
  [CommandKind.RemoveSubmission]: 'borra el registro de un día',
};

const MEMBER_COMMANDS = [
  CommandKind.CheckIn,
  CommandKind.Me,
  CommandKind.Streak,
  CommandKind.Stats,
  CommandKind.Ranking,
  CommandKind.TimeZone,
  CommandKind.Identity,
  CommandKind.Alias,
  CommandKind.Help,
] as const;

const ADMIN_COMMANDS = [
  CommandKind.Excuse,
  CommandKind.AddSubmission,
  CommandKind.RemoveSubmission,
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
      return 'No reconozco esa zona horaria.';
    }
    case CommandParseError.InvalidPhone: {
      return 'El número tiene que tener entre 6 y 15 dígitos.';
    }
    case CommandParseError.InvalidAlias: {
      return 'Falta el apodo.';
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

export function help(isAdmin: boolean, chatKind: ChatKind): string {
  const describe = (kind: CommandKind): string => {
    return `• ${COMMAND_SYNTAX[kind]}: ${COMMAND_DESCRIPTIONS[kind]}`;
  };
  const memberOnlyDirect = chatKind === ChatKind.Direct && !isAdmin;
  const lines = [
    memberOnlyDirect
      ? '¡Hola! Por mensaje privado puedo hacer esto:'
      : '¡Hola! Para registrar tu ejercicio del día, manda !listo.',
    '',
    'Comandos:',
    ...(memberOnlyDirect ? MEMBER_DIRECT_COMMANDS : MEMBER_COMMANDS).map(
      describe,
    ),
  ];
  if (isAdmin) {
    lines.push('', 'Para administradores:', ...ADMIN_COMMANDS.map(describe));
  }
  return lines.join('\n');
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

export function timeZoneChanged(
  name: string,
  timeZone: TimeZoneId,
  today: LocalDate,
): string {
  return `Listo, ${name}: tu zona horaria ahora es ${timeZone}. Para ti hoy es ${today}.`;
}

export interface MeSummary {
  name: string;
  current: number;
  longest: number;
  total: number;
  submittedToday: boolean;
  today: LocalDate;
  timeZone: TimeZoneId;
}

export function me(summary: MeSummary): string {
  return [
    `${summary.name}, así vas:`,
    `🔥 Racha actual: ${days(summary.current)}`,
    `🏅 Mejor racha: ${days(summary.longest)}`,
    `📅 Total: ${days(summary.total)}`,
    summary.submittedToday
      ? '✅ Hoy ya cumpliste.'
      : '⏳ Hoy todavía no reportas. Manda !listo.',
    `Tu fecha: ${summary.today} (${summary.timeZone})`,
  ].join('\n');
}

export interface GroupStats {
  doneToday: number;
  memberCount: number;
  topStreak: RankingEntry | undefined;
  submissionsLast7Days: number;
}

export function stats(groupStats: GroupStats): string {
  const top =
    groupStats.topStreak === undefined
      ? NO_STREAKS_YET
      : `🔥 Mejor racha: ${groupStats.topStreak.member.displayName} con ${days(groupStats.topStreak.current)}`;
  return [
    `📊 Hoy van ${groupStats.doneToday} de ${groupStats.memberCount}.`,
    top,
    `📅 Últimos 7 días: ${plural(groupStats.submissionsLast7Days, 'registro', 'registros')}`,
  ].join('\n');
}

export function ranking(entries: readonly RankingEntry[]): string {
  if (entries.length === 0) {
    return NO_MEMBERS_YET;
  }
  return [
    '🏆 Ranking',
    ...entries.map((entry, index) => {
      return `${index + 1}. ${entry.member.displayName}: ${days(entry.current)} de racha, ${entry.total} en total`;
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
