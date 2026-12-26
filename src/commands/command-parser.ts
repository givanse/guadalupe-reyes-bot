import { addDays } from '../domain/day-boundary.js';
import {
  parseLocalDate,
  parseTimeZoneId,
  parseUtcOffset,
} from '../domain/identifiers.js';
import { isPhoneDigits } from '../domain/phone.js';
import { COMMAND_NAMES, RELATIVE_DATE_WORDS } from '../messages/es.js';
import {
  AliasTargetKind,
  CommandDateKind,
  CommandKind,
  CommandParseError,
  CommandParseResultKind,
  MemberTargetKind,
  TimeZoneTargetKind,
} from '../types/command-types.js';
import type {
  Command,
  CommandDate,
  CommandParseResult,
  MemberTarget,
} from '../types/command-types.js';
import type { LocalDate, TimeZoneId } from '../types/identifiers.js';

const COMMAND_PREFIX = '!';
const MENTION_PREFIX = '@';
const DIGITS_AND_DASHES = /^(?=.*\d)[\d-]+$/;
const PLUS_THEN_DIGITS_AND_DASHES = /^(?=.*\d)\+[\d-]+$/;

const KINDS_BY_NAME = new Map<string, CommandKind>(
  Object.values(CommandKind).map((kind) => {
    return [COMMAND_NAMES[kind], kind];
  }),
);

type ArgumentsResult =
  { ok: true; command: Command } | { ok: false; error: CommandParseError };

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
  const offset = parseUtcOffset(value);
  if (offset !== null) {
    return offset;
  }
  const timeZone = parseTimeZoneId(value);
  if (timeZone === null) {
    return null;
  }
  return parseTimeZoneId(
    new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone,
  );
}

function trailingPhoneStart(tokens: readonly string[]): number {
  let start = tokens.length;
  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    const token = tokens[index];
    if (token === undefined || !DIGITS_AND_DASHES.test(token)) {
      break;
    }
    start = index;
  }
  const leading = tokens[start - 1];
  if (leading !== undefined && PLUS_THEN_DIGITS_AND_DASHES.test(leading)) {
    return start - 1;
  }
  return start;
}

function parseMentionAlias(args: readonly string[]): ArgumentsResult {
  const aliasTokens = args.slice(0, -1);
  if (aliasTokens.length === 0 || trailingPhoneStart(aliasTokens) === 0) {
    return { ok: false, error: CommandParseError.InvalidAlias };
  }
  return {
    ok: true,
    command: {
      kind: CommandKind.Alias,
      alias: aliasTokens.join(' '),
      target: { kind: AliasTargetKind.Mention },
    },
  };
}

function parseAlias(args: readonly string[]): ArgumentsResult {
  const first = args[0];
  if (first === undefined) {
    return { ok: false, error: CommandParseError.MissingArguments };
  }
  const last = args.at(-1);
  if (last !== undefined && last.startsWith(MENTION_PREFIX)) {
    return parseMentionAlias(args);
  }
  if (
    args.some((token) => {
      return token.startsWith(MENTION_PREFIX);
    })
  ) {
    return { ok: false, error: CommandParseError.InvalidAlias };
  }
  const phoneStart = trailingPhoneStart(args);
  const aliasTokens = args.slice(0, phoneStart);
  const phoneTokens = args.slice(phoneStart);
  if (aliasTokens.length === 0) {
    return { ok: false, error: CommandParseError.InvalidAlias };
  }
  const phone = phoneTokens.join('').replace(/\D/g, '');
  if (phoneTokens.length > 0 && !isPhoneDigits(phone)) {
    return { ok: false, error: CommandParseError.InvalidPhone };
  }
  return {
    ok: true,
    command: {
      kind: CommandKind.Alias,
      alias: aliasTokens.join(' '),
      target:
        phoneTokens.length === 0
          ? { kind: AliasTargetKind.Sender }
          : { kind: AliasTargetKind.Phone, phone },
    },
  };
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
  const member: MemberTarget =
    args[0]?.startsWith(MENTION_PREFIX) === true
      ? { kind: MemberTargetKind.Mention }
      : {
          kind: MemberTargetKind.Reference,
          reference: args.slice(0, -1).join(' '),
        };
  return { ok: true, command: { kind, member, date } };
}

function parseAttendance(args: readonly string[]): ArgumentsResult {
  if (args.length === 0) {
    return { ok: false, error: CommandParseError.MissingArguments };
  }
  const member: MemberTarget =
    args[0]?.startsWith(MENTION_PREFIX) === true
      ? { kind: MemberTargetKind.Mention }
      : { kind: MemberTargetKind.Reference, reference: args.join(' ') };
  return { ok: true, command: { kind: CommandKind.Attendance, member } };
}

function parseTimeZone(args: readonly string[]): ArgumentsResult {
  const kind = CommandKind.TimeZone;
  if (args[0]?.startsWith(MENTION_PREFIX) === true) {
    if (args.length === 1) {
      return { ok: false, error: CommandParseError.MissingArguments };
    }
    const timeZone = canonicalTimeZone(args.slice(1).join(' '));
    if (timeZone === null) {
      return { ok: false, error: CommandParseError.InvalidTimeZone };
    }
    return {
      ok: true,
      command: {
        kind,
        timeZone,
        target: {
          kind: TimeZoneTargetKind.Member,
          member: { kind: MemberTargetKind.Mention },
        },
      },
    };
  }
  if (args.length === 0) {
    return { ok: false, error: CommandParseError.MissingArguments };
  }
  for (let split = 0; split < args.length; split += 1) {
    const timeZone = canonicalTimeZone(args.slice(split).join(' '));
    if (timeZone === null) {
      continue;
    }
    return {
      ok: true,
      command: {
        kind,
        timeZone,
        target:
          split === 0
            ? { kind: TimeZoneTargetKind.Sender }
            : {
                kind: TimeZoneTargetKind.Member,
                member: {
                  kind: MemberTargetKind.Reference,
                  reference: args.slice(0, split).join(' '),
                },
              },
      },
    };
  }
  return { ok: false, error: CommandParseError.InvalidTimeZone };
}

function parseArguments(
  kind: CommandKind,
  args: readonly string[],
): ArgumentsResult {
  switch (kind) {
    case CommandKind.CheckIn:
    case CommandKind.Streak:
    case CommandKind.Ranking:
    case CommandKind.Summary:
    case CommandKind.RankingCsv:
    case CommandKind.Info:
    case CommandKind.Help: {
      return { ok: true, command: { kind } };
    }
    case CommandKind.Alias: {
      return parseAlias(args);
    }
    case CommandKind.Attendance: {
      return parseAttendance(args);
    }
    case CommandKind.TimeZone: {
      return parseTimeZone(args);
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
  const match = /^\p{L}+(?:-\p{L}+)*/u.exec(body);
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

function knownKindFromToken(token: string): CommandKind | null {
  if (!token.startsWith(COMMAND_PREFIX)) {
    return null;
  }
  const name = commandName(token.slice(COMMAND_PREFIX.length));
  if (name === null) {
    return null;
  }
  return KINDS_BY_NAME.get(name.toLowerCase()) ?? null;
}

function parseKnownCommand(
  kind: CommandKind,
  argumentText: string,
): CommandParseResult {
  const result = parseArguments(kind, argumentTokens(argumentText));
  if (!result.ok) {
    return {
      kind: CommandParseResultKind.Invalid,
      error: result.error,
      commandKind: kind,
    };
  }
  return { kind: CommandParseResultKind.Parsed, command: result.command };
}

function parseCommandAtStart(trimmed: string): CommandParseResult {
  const body = trimmed.slice(COMMAND_PREFIX.length);
  const name = commandName(body);
  if (name === null) {
    return { kind: CommandParseResultKind.NotACommand };
  }
  const kind = KINDS_BY_NAME.get(name.toLowerCase());
  if (kind === undefined) {
    return { kind: CommandParseResultKind.NotACommand };
  }
  return parseKnownCommand(kind, body.slice(name.length));
}

function parseCommandLater(tokens: readonly string[]): CommandParseResult {
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined) {
      continue;
    }
    const kind = knownKindFromToken(token);
    const name = commandName(token.slice(COMMAND_PREFIX.length));
    if (kind === null || name === null) {
      continue;
    }
    const restOfToken = token.slice(COMMAND_PREFIX.length + name.length);
    const following = tokens.slice(index + 1);
    return parseKnownCommand(kind, [restOfToken, ...following].join(' '));
  }
  return { kind: CommandParseResultKind.NotACommand };
}

export function looksLikeCommand(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.startsWith(COMMAND_PREFIX)) {
    return true;
  }
  return argumentTokens(trimmed).some((token) => {
    return knownKindFromToken(token) !== null;
  });
}

export function parseCommand(text: string): CommandParseResult {
  const trimmed = text.trim();
  const tokens = argumentTokens(trimmed);
  if (trimmed.startsWith(COMMAND_PREFIX)) {
    const atStart = parseCommandAtStart(trimmed);
    if (atStart.kind !== CommandParseResultKind.NotACommand) {
      return atStart;
    }
    return parseCommandLater(tokens.slice(1));
  }
  return parseCommandLater(tokens);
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
