import type { Clock } from '../clock.js';
import { parseCommand } from '../commands/command-parser.js';
import {
  isAdminOnly,
  isPublicReply,
  runCommand,
} from '../commands/command-registry.js';
import { MEMBER_DIRECT_COMMANDS } from '../commands/direct-commands.js';
import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import { asDirectChatId } from '../domain/identifiers.js';
import { jidDigits } from '../domain/jid.js';
import type { Logger } from '../logger.js';
import {
  CHECK_IN_GROUP_ONLY,
  invalidCommand,
  unsupportedInDirect,
} from '../messages/es.js';
import {
  CommandKind,
  CommandParseResultKind,
  SkippedCommandReason,
} from '../types/command-types.js';
import type { CommandParseResult } from '../types/command-types.js';
import type { ChatId, MemberId } from '../types/identifiers.js';
import type { Member } from '../types/member-types.js';
import { ChatKind } from '../types/whatsapp-types.js';
import type { AdminRegistry } from './admin-registry.js';
import { logSkippedCommand } from './skipped-command.js';
import type {
  FileAttachment,
  IncomingMessage,
  IncomingMessageHandler,
  WhatsAppTransport,
} from '../types/whatsapp-types.js';

interface CommandEffects {
  reactions: string[];
  files: FileAttachment[];
}

export interface MessageHandlerDeps {
  config: Pick<Config, 'groupId' | 'defaultTimeZone'>;
  admins: Pick<AdminRegistry, 'isAdmin'>;
  repositories: Repositories;
  clock: Clock;
  sender: Pick<WhatsAppTransport, 'sendText' | 'sendFile' | 'react'>;
  logger: Logger;
}

export function createMessageHandler(
  deps: MessageHandlerDeps,
): IncomingMessageHandler {
  const { config, admins, repositories, clock, sender, logger } = deps;
  const reportedGroups = new Set<ChatId>();
  const reportedDirectSenders = new Set<MemberId>();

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
    effects: CommandEffects,
  ): string | null {
    if (result.kind === CommandParseResultKind.Parsed) {
      return runCommand(result.command, {
        sender: member,
        isAdmin: admins.isAdmin(member.id),
        now: clock.now(),
        repositories,
        react: (emoji) => {
          effects.reactions.push(emoji);
        },
        attach: (file) => {
          effects.files.push(file);
        },
        message,
      });
    }
    return invalidCommand(result.error, result.commandKind);
  }

  function commandKindOf(
    result: Exclude<
      CommandParseResult,
      { kind: CommandParseResultKind.NotACommand }
    >,
  ): CommandKind {
    return result.kind === CommandParseResultKind.Parsed
      ? result.command.kind
      : result.commandKind;
  }

  function replyTarget(
    message: IncomingMessage,
    member: Member,
    kind: CommandKind,
  ): ChatId {
    if (message.chatKind === ChatKind.Group && !isPublicReply(kind)) {
      return asDirectChatId(member.id);
    }
    return message.chatId;
  }

  function isAccepted(message: IncomingMessage): boolean {
    switch (message.chatKind) {
      case ChatKind.Group: {
        if (message.chatId === config.groupId) {
          return true;
        }
        if (!reportedGroups.has(message.chatId)) {
          reportedGroups.add(message.chatId);
          logger.info(
            { groupId: message.chatId },
            'ignoring message from a group that is not GROUP_ID',
          );
        }
        return false;
      }
      case ChatKind.Direct: {
        if (
          admins.isAdmin(message.senderId) ||
          repositories.members.findById(message.senderId) !== undefined
        ) {
          return true;
        }
        if (!reportedDirectSenders.has(message.senderId)) {
          reportedDirectSenders.add(message.senderId);
          logger.info(
            { senderId: message.senderId },
            'ignoring direct message from a sender that is neither in ADMIN_IDS nor a known member',
          );
        }
        return false;
      }
      default: {
        const unhandled: never = message.chatKind;
        throw new Error(`unhandled chat kind ${String(unhandled)}`);
      }
    }
  }

  async function handle(message: IncomingMessage): Promise<void> {
    if (message.fromMe) {
      return;
    }
    if (!isAccepted(message)) {
      logSkippedCommand(logger, message, SkippedCommandReason.IgnoredChat);
      return;
    }
    const isAdmin = admins.isAdmin(message.senderId);
    const isDirect = message.chatKind === ChatKind.Direct;
    const parsed = parseCommand(message.text);
    if (parsed.kind === CommandParseResultKind.NotACommand) {
      logSkippedCommand(logger, message, SkippedCommandReason.UnknownCommand);
      if (isDirect) {
        await sender.sendText(message.chatId, unsupportedInDirect(isAdmin));
      } else {
        registerSender(message);
      }
      return;
    }
    const kind = commandKindOf(parsed);
    if (isDirect && kind === CommandKind.CheckIn) {
      logSkippedCommand(
        logger,
        message,
        SkippedCommandReason.UnsupportedInDirect,
      );
      await sender.sendText(message.chatId, CHECK_IN_GROUP_ONLY);
      return;
    }
    if (
      isDirect &&
      !isAdmin &&
      !isAdminOnly(kind) &&
      !MEMBER_DIRECT_COMMANDS.includes(kind)
    ) {
      logSkippedCommand(
        logger,
        message,
        SkippedCommandReason.UnsupportedInDirect,
      );
      await sender.sendText(message.chatId, unsupportedInDirect(isAdmin));
      return;
    }
    if (parsed.kind === CommandParseResultKind.Invalid) {
      logSkippedCommand(logger, message, SkippedCommandReason.InvalidArguments);
    } else if (isAdminOnly(kind) && !isAdmin) {
      logSkippedCommand(logger, message, SkippedCommandReason.AdminOnly);
    }
    const member = registerSender(message);
    const effects: CommandEffects = { reactions: [], files: [] };
    const reply = replyToCommand(parsed, member, message, effects);
    for (const emoji of effects.reactions) {
      await sender.react(
        {
          messageId: message.messageId,
          chatId: message.chatId,
          participant: message.participant,
        },
        emoji,
      );
    }
    const target = replyTarget(message, member, kind);
    for (const file of effects.files) {
      await sender.sendFile(target, file);
    }
    if (reply !== null) {
      await sender.sendText(target, reply);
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
