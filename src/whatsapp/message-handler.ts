import type { Clock } from '../clock.js';
import { parseCommand } from '../commands/command-parser.js';
import { runCommand } from '../commands/command-registry.js';
import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import type { Logger } from '../logger.js';
import { invalidCommand } from '../messages/es.js';
import { CommandParseResultKind } from '../types/command-types.js';
import type { CommandParseResult } from '../types/command-types.js';
import type { GroupId } from '../types/identifiers.js';
import type { Member } from '../types/member-types.js';
import type {
  IncomingMessage,
  IncomingMessageHandler,
  WhatsAppTransport,
} from '../types/whatsapp-types.js';

export interface MessageHandlerDeps {
  config: Pick<Config, 'groupId' | 'adminIds' | 'defaultTimeZone'>;
  repositories: Repositories;
  clock: Clock;
  sender: Pick<WhatsAppTransport, 'sendText'>;
  logger: Logger;
}

function jidDigits(id: string): string {
  return (id.split(/[@:]/)[0] ?? '').replace(/\D/g, '');
}

export function createMessageHandler(
  deps: MessageHandlerDeps,
): IncomingMessageHandler {
  const { config, repositories, clock, sender, logger } = deps;
  const reportedGroups = new Set<GroupId>();

  function registerSender(message: IncomingMessage): Member {
    const name = message.senderName.trim();
    const isKnown =
      repositories.members.findById(message.senderId) !== undefined;
    return repositories.members.registerOrTouch({
      id: message.senderId,
      displayName: name !== '' || isKnown ? name : jidDigits(message.senderId),
      defaultTimeZone: config.defaultTimeZone,
    });
  }

  function replyToCommand(
    result: Exclude<
      CommandParseResult,
      { kind: CommandParseResultKind.NotACommand }
    >,
    member: Member,
    message: IncomingMessage,
  ): string | null {
    if (result.kind === CommandParseResultKind.Parsed) {
      return runCommand(result.command, {
        sender: member,
        isAdmin: config.adminIds.has(member.id),
        now: clock.now(),
        repositories,
        message,
      });
    }
    return invalidCommand(result.error, result.commandKind);
  }

  async function handle(message: IncomingMessage): Promise<void> {
    if (message.fromMe) {
      return;
    }
    if (message.groupId !== config.groupId) {
      if (!reportedGroups.has(message.groupId)) {
        reportedGroups.add(message.groupId);
        logger.info(
          { groupId: message.groupId },
          'ignoring message from a group that is not GROUP_ID',
        );
      }
      return;
    }
    const parsed = parseCommand(message.text);
    if (parsed.kind === CommandParseResultKind.NotACommand) {
      return;
    }
    const member = registerSender(message);
    const reply = replyToCommand(parsed, member, message);
    if (reply !== null) {
      await sender.sendText(config.groupId, reply);
    }
  }

  return async (message) => {
    try {
      await handle(message);
    } catch (error) {
      logger.error(
        { err: error, messageId: message.messageId },
        'failed to handle incoming message',
      );
    }
  };
}
