import { jidDigits } from '../../domain/jid.js';
import { isPhoneDigits } from '../../domain/phone.js';
import {
  aliasChangeRefused,
  aliasPointsTo,
  invalidCommand,
} from '../../messages/es.js';
import { CommandParseError } from '../../types/command-types.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const aliasCommand: CommandDefinition<CommandKind.Alias> = {
  adminOnly: false,
  publicReply: false,
  handle(command, context) {
    const phone = command.phone ?? jidDigits(context.sender.id);
    if (!isPhoneDigits(phone)) {
      return invalidCommand(CommandParseError.InvalidPhone, command.kind);
    }
    const existing = context.repositories.aliases.findByAlias(command.alias);
    if (
      existing !== undefined &&
      existing.phone !== phone &&
      !context.isAdmin
    ) {
      return aliasChangeRefused(command.alias);
    }
    context.repositories.aliases.set(command.alias, phone);
    return aliasPointsTo(command.alias, phone);
  },
};
