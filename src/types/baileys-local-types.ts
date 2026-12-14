import type { ChatId, MemberId, MessageId } from './identifiers.js';
import type { MessageRef } from './whatsapp-types.js';

export interface SentMessage {
  chatId: ChatId;
  text: string;
}

export interface SentReaction {
  target: MessageRef;
  emoji: string;
}

export interface LocalIncomingInput {
  chatId: ChatId;
  senderId: MemberId;
  senderName?: string;
  text?: string;
  mentions?: MemberId[];
  media?: boolean;
  sentAt: Date;
  messageId?: MessageId;
  fromMe?: boolean;
}
