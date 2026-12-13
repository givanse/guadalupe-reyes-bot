import type { Repositories } from '../db/create-repositories.js';
import type { LocalDate, TimeZoneId } from './identifiers.js';
import type { Member } from './member-types.js';

export enum CommandKind {
  Me = 'me',
  Stats = 'stats',
  Ranking = 'ranking',
  TimeZone = 'timezone',
  Help = 'help',
  Identity = 'identity',
  Excuse = 'excuse',
  AddSubmission = 'add_submission',
  RemoveSubmission = 'remove_submission',
}

export enum CommandDateKind {
  Absolute = 'absolute',
  Today = 'today',
  Yesterday = 'yesterday',
}

export type CommandDate =
  | { kind: CommandDateKind.Absolute; date: LocalDate }
  | { kind: CommandDateKind.Today }
  | { kind: CommandDateKind.Yesterday };

type NoArguments = object;

export interface MemberDateArguments {
  memberReference: string;
  date: CommandDate;
}

export interface CommandArguments {
  [CommandKind.Me]: NoArguments;
  [CommandKind.Stats]: NoArguments;
  [CommandKind.Ranking]: NoArguments;
  [CommandKind.TimeZone]: { timeZone: TimeZoneId };
  [CommandKind.Help]: NoArguments;
  [CommandKind.Identity]: NoArguments;
  [CommandKind.Excuse]: MemberDateArguments;
  [CommandKind.AddSubmission]: MemberDateArguments;
  [CommandKind.RemoveSubmission]: MemberDateArguments;
}

export type CommandOf<K extends CommandKind> = {
  kind: K;
} & CommandArguments[K];

export type Command = { [K in CommandKind]: CommandOf<K> }[CommandKind];

export enum CommandParseError {
  UnknownCommand = 'unknown_command',
  MissingArguments = 'missing_arguments',
  InvalidDate = 'invalid_date',
  InvalidTimeZone = 'invalid_time_zone',
}

export enum CommandParseResultKind {
  NotACommand = 'not_a_command',
  Parsed = 'parsed',
  Invalid = 'invalid',
}

export type CommandParseResult =
  | { kind: CommandParseResultKind.NotACommand }
  | { kind: CommandParseResultKind.Parsed; command: Command }
  | {
      kind: CommandParseResultKind.Invalid;
      error: CommandParseError.UnknownCommand;
    }
  | {
      kind: CommandParseResultKind.Invalid;
      error: Exclude<CommandParseError, CommandParseError.UnknownCommand>;
      commandKind: CommandKind;
    };

export interface CommandContext {
  sender: Member;
  isAdmin: boolean;
  now: Date;
  repositories: Repositories;
}

export interface CommandDefinition<K extends CommandKind> {
  adminOnly: boolean;
  handle(command: CommandOf<K>, context: CommandContext): string;
}

export type CommandRegistry = { [K in CommandKind]: CommandDefinition<K> };
