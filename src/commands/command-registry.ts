import { ADMIN_ONLY } from '../messages/es.js';
import { CommandKind } from '../types/command-types.js';
import type {
  CommandContext,
  CommandOf,
  CommandRegistry,
} from '../types/command-types.js';
import { addSubmissionCommand } from './handlers/admin/add-submission.js';
import { excuseCommand } from './handlers/admin/excuse.js';
import { groupCommand } from './handlers/admin/group.js';
import { removeSubmissionCommand } from './handlers/admin/remove-submission.js';
import { aliasCommand } from './handlers/alias.js';
import { checkInCommand } from './handlers/check-in.js';
import { helpCommand } from './handlers/help.js';
import { identityCommand } from './handlers/identity.js';
import { rankingCommand } from './handlers/ranking.js';
import { rankingCsvCommand } from './handlers/ranking-csv.js';
import { streakCommand } from './handlers/streak.js';
import { timeZoneCommand } from './handlers/timezone.js';

export const commandRegistry: CommandRegistry = {
  [CommandKind.CheckIn]: checkInCommand,
  [CommandKind.Streak]: streakCommand,
  [CommandKind.Ranking]: rankingCommand,
  [CommandKind.RankingCsv]: rankingCsvCommand,
  [CommandKind.TimeZone]: timeZoneCommand,
  [CommandKind.Help]: helpCommand,
  [CommandKind.Identity]: identityCommand,
  [CommandKind.Alias]: aliasCommand,
  [CommandKind.Excuse]: excuseCommand,
  [CommandKind.AddSubmission]: addSubmissionCommand,
  [CommandKind.RemoveSubmission]: removeSubmissionCommand,
  [CommandKind.Group]: groupCommand,
};

export function isAdminOnly(kind: CommandKind): boolean {
  return commandRegistry[kind].adminOnly;
}

export function isPublicReply(kind: CommandKind): boolean {
  return commandRegistry[kind].publicReply;
}

export function runCommand<K extends CommandKind>(
  command: CommandOf<K>,
  context: CommandContext,
): string | null {
  const definition = commandRegistry[command.kind];
  if (definition.adminOnly && !context.isAdmin) {
    return ADMIN_ONLY;
  }
  return definition.handle(command, context);
}
