import {
  isJidGroup,
  isLidUser,
  isPnUser,
  jidNormalizedUser,
  normalizeMessageContent,
} from '@whiskeysockets/baileys';
import type {
  WAMessage,
  WAMessageContent,
  WAMessageKey,
} from '@whiskeysockets/baileys';
import { asGroupId, asMemberId, asMessageId } from '../domain/identifiers.js';
import type { MemberId } from '../types/identifiers.js';
import { MessageKind } from '../types/whatsapp-types.js';
import type { IncomingMessage } from '../types/whatsapp-types.js';

interface MappedContent {
  kind: MessageKind;
  text: string;
}

function mapContent(content: WAMessageContent): MappedContent | null {
  if (content.conversation != null) {
    return { kind: MessageKind.Text, text: content.conversation };
  }
  if (content.extendedTextMessage?.text != null) {
    return { kind: MessageKind.Text, text: content.extendedTextMessage.text };
  }
  const captioned =
    content.imageMessage ?? content.videoMessage ?? content.documentMessage;
  if (captioned != null) {
    return { kind: MessageKind.Media, text: captioned.caption ?? '' };
  }
  if (content.audioMessage != null || content.stickerMessage != null) {
    return { kind: MessageKind.Media, text: '' };
  }
  return null;
}

function resolveSenderId(key: WAMessageKey): MemberId | null {
  const participant = key.participant;
  if (participant == null || participant === '') {
    return null;
  }
  const preferred =
    isLidUser(participant) === true && isPnUser(key.participantAlt) === true
      ? key.participantAlt
      : participant;
  return asMemberId(jidNormalizedUser(preferred));
}

function timestampToSeconds(timestamp: WAMessage['messageTimestamp']): number {
  if (timestamp == null) {
    return 0;
  }
  if (typeof timestamp === 'number') {
    return timestamp;
  }
  return timestamp.toNumber();
}

function isGroupStatus(raw: WAMessage): boolean {
  return (
    raw.isGroupStatus === true ||
    raw.message?.groupStatusMessage != null ||
    raw.message?.groupStatusMessageV2 != null
  );
}

export function mapBaileysMessage(raw: WAMessage): IncomingMessage | null {
  const { key } = raw;
  const groupJid = key.remoteJid;
  if (groupJid == null || isJidGroup(groupJid) !== true) {
    return null;
  }
  if (key.id == null || key.id === '') {
    return null;
  }
  if (raw.messageStubType != null || isGroupStatus(raw)) {
    return null;
  }
  const content = normalizeMessageContent(raw.message);
  if (content === undefined) {
    return null;
  }
  const mapped = mapContent(content);
  if (mapped === null) {
    return null;
  }
  const senderId = resolveSenderId(key);
  if (senderId === null) {
    return null;
  }
  const timestampSeconds = timestampToSeconds(raw.messageTimestamp);
  if (timestampSeconds <= 0) {
    return null;
  }
  return {
    messageId: asMessageId(key.id),
    groupId: asGroupId(groupJid),
    senderId,
    senderName: raw.pushName ?? '',
    kind: mapped.kind,
    text: mapped.text,
    sentAt: new Date(timestampSeconds * 1000),
    fromMe: key.fromMe === true,
  };
}
