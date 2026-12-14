import { jidDigits } from '../../domain/jid.js';
import { isPhoneDigits } from '../../domain/phone.js';
import {
  aliasChangeRefused,
  aliasPointsTo,
  invalidCommand,
} from '../../messages/es.js';
import {
  AliasTargetKind,
  CommandParseError,
} from '../../types/command-types.js';
import type {
  AliasTarget,
  CommandContext,
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

function targetPhone(
  target: AliasTarget,
  context: CommandContext,
): string | null {
  switch (target.kind) {
    case AliasTargetKind.Sender: {
      return jidDigits(context.sender.id);
    }
    case AliasTargetKind.Phone: {
      return target.phone;
    }
    case AliasTargetKind.Mention: {
      const mentioned = context.message.mentionedIds[0];
      return mentioned === undefined ? null : jidDigits(mentioned);
    }
    default: {
      const unreachable: never = target;
      return unreachable;
    }
  }
}

export const aliasCommand: CommandDefinition<CommandKind.Alias> = {
  adminOnly: false,
  publicReply: false,
  handle(command, context) {
    const phone = targetPhone(command.target, context);
    if (phone === null) {
      return invalidCommand(CommandParseError.MissingMention, command.kind);
    }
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
