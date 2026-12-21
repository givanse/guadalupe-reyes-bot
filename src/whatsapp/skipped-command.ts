import { looksLikeCommand } from '../commands/command-parser.js';
import type { Logger } from '../logger.js';
import type { SkippedCommandReason } from '../types/command-types.js';
import type { IncomingMessage } from '../types/whatsapp-types.js';

export function logSkippedCommand(
  logger: Logger,
  message: IncomingMessage,
  reason: SkippedCommandReason,
): void {
  if (!looksLikeCommand(message.text)) {
    return;
  }
  logger.info(
    {
      reason,
      messageId: message.messageId,
      chatId: message.chatId,
      senderId: message.senderId,
      sentAt: message.sentAt.toISOString(),
      text: message.text,
    },
    'command not executed',
  );
}
