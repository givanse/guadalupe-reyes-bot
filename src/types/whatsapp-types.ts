import type { ChatId, MemberId, MessageId } from './identifiers.js';

export enum MessageKind {
  Text = 'text',
  Media = 'media',
}

export enum ChatKind {
  Group = 'group',
  Direct = 'direct',
}

export interface MessageRef {
  messageId: MessageId;
  chatId: ChatId;
  participant: string | null;
}

export interface FileAttachment {
  fileName: string;
  mimeType: string;
  content: string;
}

export interface IncomingMessage extends MessageRef {
  chatKind: ChatKind;
  senderId: MemberId;
  senderName: string;
  kind: MessageKind;
  text: string;
  mentionedIds: MemberId[];
  sentAt: Date;
  fromMe: boolean;
}

export type IncomingMessageHandler = (
  message: IncomingMessage,
) => Promise<void>;

export interface WhatsAppTransport {
  start(onMessage: IncomingMessageHandler): Promise<void>;
  sendText(chatId: ChatId, text: string): Promise<void>;
  sendFile(chatId: ChatId, file: FileAttachment): Promise<void>;
  react(target: MessageRef, emoji: string): Promise<void>;
  stop(): Promise<void>;
}
