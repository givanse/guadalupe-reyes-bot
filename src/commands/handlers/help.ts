import { help } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const helpCommand: CommandDefinition<CommandKind.Help> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    return help(context.isAdmin, context.message.chatKind);
  },
};
