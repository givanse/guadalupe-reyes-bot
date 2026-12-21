import type { Repositories } from '../db/create-repositories.js';
import type { LocalDate, TimeZoneId } from './identifiers.js';
import type { Member } from './member-types.js';
import type { FileAttachment, IncomingMessage } from './whatsapp-types.js';

export enum CommandKind {
  CheckIn = 'check_in',
  Streak = 'streak',
  Ranking = 'ranking',
  Summary = 'summary',
  RankingCsv = 'ranking_csv',
  TimeZone = 'timezone',
  Help = 'help',
  Alias = 'alias',
  Excuse = 'excuse',
  AddSubmission = 'add_submission',
  RemoveSubmission = 'remove_submission',
  Info = 'info',
  Attendance = 'attendance',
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

export enum MemberTargetKind {
  Reference = 'reference',
  Mention = 'mention',
}

export type MemberTarget =
  | { kind: MemberTargetKind.Reference; reference: string }
  | { kind: MemberTargetKind.Mention };

export interface MemberDateArguments {
  member: MemberTarget;
  date: CommandDate;
}

export interface AttendanceArguments {
  member: MemberTarget;
}

export enum AliasTargetKind {
  Sender = 'sender',
  Phone = 'phone',
  Mention = 'mention',
}

export type AliasTarget =
  | { kind: AliasTargetKind.Sender }
  | { kind: AliasTargetKind.Phone; phone: string }
  | { kind: AliasTargetKind.Mention };

export enum TimeZoneTargetKind {
  Sender = 'sender',
  Member = 'member',
}

export type TimeZoneTarget =
  | { kind: TimeZoneTargetKind.Sender }
  | { kind: TimeZoneTargetKind.Member; member: MemberTarget };

export interface TimeZoneArguments {
  timeZone: TimeZoneId;
  target: TimeZoneTarget;
}

export interface AliasArguments {
  alias: string;
  target: AliasTarget;
}

export interface CommandArguments {
  [CommandKind.CheckIn]: NoArguments;
  [CommandKind.Streak]: NoArguments;
  [CommandKind.Ranking]: NoArguments;
  [CommandKind.Summary]: NoArguments;
  [CommandKind.RankingCsv]: NoArguments;
  [CommandKind.TimeZone]: TimeZoneArguments;
  [CommandKind.Help]: NoArguments;
  [CommandKind.Alias]: AliasArguments;
  [CommandKind.Excuse]: MemberDateArguments;
  [CommandKind.AddSubmission]: MemberDateArguments;
  [CommandKind.RemoveSubmission]: MemberDateArguments;
  [CommandKind.Info]: NoArguments;
  [CommandKind.Attendance]: AttendanceArguments;
}

export type CommandOf<K extends CommandKind> = {
  kind: K;
} & CommandArguments[K];

export type Command = { [K in CommandKind]: CommandOf<K> }[CommandKind];

export enum CommandParseError {
  MissingArguments = 'missing_arguments',
  InvalidDate = 'invalid_date',
  InvalidTimeZone = 'invalid_time_zone',
  InvalidPhone = 'invalid_phone',
  InvalidAlias = 'invalid_alias',
  MissingMention = 'missing_mention',
}

export enum CommandParseResultKind {
  NotACommand = 'not_a_command',
  Parsed = 'parsed',
  Invalid = 'invalid',
}

export enum SkippedCommandReason {
  UnknownCommand = 'unknown_command',
  InvalidArguments = 'invalid_arguments',
  AdminOnly = 'admin_only',
  UnsupportedInDirect = 'unsupported_in_direct',
  IgnoredChat = 'ignored_chat',
  StaleAppend = 'stale_append',
}

export type CommandParseResult =
  | { kind: CommandParseResultKind.NotACommand }
  | { kind: CommandParseResultKind.Parsed; command: Command }
  | {
      kind: CommandParseResultKind.Invalid;
      error: CommandParseError;
      commandKind: CommandKind;
    };

export interface CommandContext {
  sender: Member;
  isAdmin: boolean;
  now: Date;
  repositories: Repositories;
  react(emoji: string): void;
  attach(file: FileAttachment): void;
  message: Pick<
    IncomingMessage,
    'messageId' | 'sentAt' | 'chatKind' | 'mentionedIds'
  >;
}

export interface CommandDefinition<K extends CommandKind> {
  adminOnly: boolean;
  publicReply: boolean;
  handle(command: CommandOf<K>, context: CommandContext): string | null;
}

export type CommandRegistry = { [K in CommandKind]: CommandDefinition<K> };
