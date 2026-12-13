import type { GroupId, MemberId, MessageId } from './identifiers.js';

export enum MessageKind {
  Text = 'text',
  Media = 'media',
}

export interface IncomingMessage {
  messageId: MessageId;
  groupId: GroupId;
  senderId: MemberId;
  senderName: string;
  kind: MessageKind;
  text: string;
  sentAt: Date;
  fromMe: boolean;
}

export type IncomingMessageHandler = (
  message: IncomingMessage,
) => Promise<void>;

export interface WhatsAppTransport {
  start(onMessage: IncomingMessageHandler): Promise<void>;
  sendText(groupId: GroupId, text: string): Promise<void>;
  stop(): Promise<void>;
}
