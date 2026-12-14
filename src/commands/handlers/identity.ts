import { identity } from '../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../types/command-types.js';

export const identityCommand: CommandDefinition<CommandKind.Identity> = {
  adminOnly: false,
  publicReply: false,
  handle(_command, context) {
    return identity(context.sender.id);
  },
};
