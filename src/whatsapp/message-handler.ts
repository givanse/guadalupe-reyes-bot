import type { Clock } from '../clock.js';
import { parseCommand } from '../commands/command-parser.js';
import { runCommand } from '../commands/command-registry.js';
import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import { toLocalDate } from '../domain/day-boundary.js';
import { computeStreaks } from '../domain/streaks.js';
import type { Logger } from '../logger.js';
import {
  invalidCommand,
  submissionRecorded,
  UNKNOWN_COMMAND,
} from '../messages/es.js';
import {
  CommandParseError,
  CommandParseResultKind,
} from '../types/command-types.js';
import type { CommandParseResult } from '../types/command-types.js';
import type { GroupId } from '../types/identifiers.js';
import type { Member } from '../types/member-types.js';
import { SubmissionRecordResult } from '../types/submission-types.js';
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
  ): string {
    if (result.kind === CommandParseResultKind.Parsed) {
      return runCommand(result.command, {
        sender: member,
        isAdmin: config.adminIds.has(member.id),
        now: clock.now(),
        repositories,
      });
    }
    if (result.error === CommandParseError.UnknownCommand) {
      return UNKNOWN_COMMAND;
    }
    return invalidCommand(result.error, result.commandKind);
  }

  function recordSubmission(
    message: IncomingMessage,
    member: Member,
  ): string | null {
    const localDate = toLocalDate(message.sentAt, member.timeZone);
    const result = repositories.submissions.record({
      memberId: member.id,
      localDate,
      messageId: message.messageId,
      submittedAt: message.sentAt,
    });
    if (result !== SubmissionRecordResult.Recorded) {
      return null;
    }
    const streaks = computeStreaks({
      submitted:
        repositories.submissions.listDatesByMember().get(member.id) ?? [],
      excused:
        repositories.excusedDays.listDatesByMember().get(member.id) ?? [],
      today: localDate,
    });
    return submissionRecorded(member.displayName, streaks.current);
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
    const member = registerSender(message);
    const parsed = parseCommand(message.text);
    const reply =
      parsed.kind === CommandParseResultKind.NotACommand
        ? recordSubmission(message, member)
        : replyToCommand(parsed, member);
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
