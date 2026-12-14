import { CommandKind } from '../types/command-types.js';

export const MEMBER_DIRECT_COMMANDS: readonly CommandKind[] = [
  CommandKind.Streak,
  CommandKind.Ranking,
  CommandKind.TimeZone,
  CommandKind.Alias,
  CommandKind.Help,
];
