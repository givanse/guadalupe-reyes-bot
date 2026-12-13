import { addDays } from '../domain/day-boundary.js';
import { parseLocalDate, parseTimeZoneId } from '../domain/identifiers.js';
import { COMMAND_NAMES, RELATIVE_DATE_WORDS } from '../messages/es.js';
import {
  CommandDateKind,
  CommandKind,
  CommandParseError,
  CommandParseResultKind,
} from '../types/command-types.js';
import type {
  Command,
  CommandDate,
  CommandParseResult,
} from '../types/command-types.js';
import type { LocalDate, TimeZoneId } from '../types/identifiers.js';

const COMMAND_PREFIX = '!';

const KINDS_BY_NAME = new Map<string, CommandKind>(
  Object.values(CommandKind).map((kind) => {
    return [COMMAND_NAMES[kind], kind];
  }),
);

type ArgumentsResult =
  | { ok: true; command: Command }
  | { ok: false; error: CommandParseError };

function parseCommandDate(token: string): CommandDate | null {
  const word = token.toLowerCase();
  if (word === RELATIVE_DATE_WORDS.today) {
    return { kind: CommandDateKind.Today };
  }
  if (word === RELATIVE_DATE_WORDS.yesterday) {
    return { kind: CommandDateKind.Yesterday };
  }
  const date = parseLocalDate(token);
  return date === null ? null : { kind: CommandDateKind.Absolute, date };
}

function canonicalTimeZone(value: string): TimeZoneId | null {
  const timeZone = parseTimeZoneId(value);
  if (timeZone === null) {
    return null;
  }
  return parseTimeZoneId(
    new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone,
  );
}

function parseMemberDate(
  kind:
    | CommandKind.Excuse
    | CommandKind.AddSubmission
    | CommandKind.RemoveSubmission,
  args: readonly string[],
): ArgumentsResult {
  const dateToken = args.at(-1);
  if (args.length < 2 || dateToken === undefined) {
    return { ok: false, error: CommandParseError.MissingArguments };
  }
  const date = parseCommandDate(dateToken);
  if (date === null) {
    return { ok: false, error: CommandParseError.InvalidDate };
  }
  return {
    ok: true,
    command: { kind, memberReference: args.slice(0, -1).join(' '), date },
  };
}

function parseArguments(
  kind: CommandKind,
  args: readonly string[],
): ArgumentsResult {
  switch (kind) {
    case CommandKind.CheckIn:
    case CommandKind.Me:
    case CommandKind.Stats:
    case CommandKind.Ranking:
    case CommandKind.Help:
    case CommandKind.Identity: {
      return { ok: true, command: { kind } };
    }
    case CommandKind.TimeZone: {
      if (args.length === 0) {
        return { ok: false, error: CommandParseError.MissingArguments };
      }
      const timeZone = canonicalTimeZone(args.join(' '));
      if (timeZone === null) {
        return { ok: false, error: CommandParseError.InvalidTimeZone };
      }
      return { ok: true, command: { kind, timeZone } };
    }
    case CommandKind.Excuse:
    case CommandKind.AddSubmission:
    case CommandKind.RemoveSubmission: {
      return parseMemberDate(kind, args);
    }
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

function commandName(body: string): string | null {
  const match = /^\p{L}+/u.exec(body);
  if (match === null) {
    return null;
  }
  return match[0];
}

function argumentTokens(rest: string): string[] {
  return rest.split(/\s+/).filter((token) => {
    return token !== '';
  });
}

export function parseCommand(text: string): CommandParseResult {
  const trimmed = text.trim();
  if (!trimmed.startsWith(COMMAND_PREFIX)) {
    return { kind: CommandParseResultKind.NotACommand };
  }
  const body = trimmed.slice(COMMAND_PREFIX.length);
  const name = commandName(body);
  if (name === null) {
    return { kind: CommandParseResultKind.NotACommand };
  }
  const kind = KINDS_BY_NAME.get(name.toLowerCase());
  if (kind === undefined) {
    return { kind: CommandParseResultKind.NotACommand };
  }
  const result = parseArguments(kind, argumentTokens(body.slice(name.length)));
  if (!result.ok) {
    return {
      kind: CommandParseResultKind.Invalid,
      error: result.error,
      commandKind: kind,
    };
  }
  return { kind: CommandParseResultKind.Parsed, command: result.command };
}

export function resolveCommandDate(
  date: CommandDate,
  today: LocalDate,
): LocalDate {
  switch (date.kind) {
    case CommandDateKind.Absolute: {
      return date.date;
    }
    case CommandDateKind.Today: {
      return today;
    }
    case CommandDateKind.Yesterday: {
      return addDays(today, -1);
    }
    default: {
      const unreachable: never = date;
      return unreachable;
    }
  }
}
