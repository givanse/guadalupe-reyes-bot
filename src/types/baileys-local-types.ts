import type { GroupId, MemberId, MessageId } from './identifiers.js';

export interface SentMessage {
  groupId: GroupId;
  text: string;
}

export interface LocalIncomingInput {
  groupId: GroupId;
  senderId: MemberId;
  senderName?: string;
  text?: string;
  media?: boolean;
  sentAt: Date;
  messageId?: MessageId;
  fromMe?: boolean;
}
