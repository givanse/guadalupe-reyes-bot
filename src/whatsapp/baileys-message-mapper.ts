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
import {
  asDirectChatId,
  asGroupId,
  asMemberId,
  asMessageId,
} from '../domain/identifiers.js';
import type { ChatId, MemberId } from '../types/identifiers.js';
import { ChatKind, MessageKind } from '../types/whatsapp-types.js';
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

export function mentionedJidsOf(raw: WAMessage): string[] {
  const content = normalizeMessageContent(raw.message);
  if (content === undefined) {
    return [];
  }
  const withContext =
    content.extendedTextMessage ??
    content.imageMessage ??
    content.videoMessage ??
    content.documentMessage;
  return withContext?.contextInfo?.mentionedJid ?? [];
}

function resolveMentionedIds(
  raw: WAMessage,
  phoneJidByLid: ReadonlyMap<string, string>,
): MemberId[] {
  const ids: MemberId[] = [];
  for (const jid of mentionedJidsOf(raw)) {
    const phoneJid = isLidUser(jid) === true ? phoneJidByLid.get(jid) : jid;
    if (phoneJid !== undefined && isPnUser(phoneJid) === true) {
      ids.push(asMemberId(jidNormalizedUser(phoneJid)));
    }
  }
  return ids;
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

interface ResolvedChat {
  chatId: ChatId;
  chatKind: ChatKind;
  senderId: MemberId;
}

function resolveDirectSenderId(key: WAMessageKey, chatJid: string): MemberId {
  const preferred =
    isLidUser(chatJid) === true && isPnUser(key.remoteJidAlt) === true
      ? key.remoteJidAlt
      : chatJid;
  return asMemberId(jidNormalizedUser(preferred));
}

function resolveChat(key: WAMessageKey): ResolvedChat | null {
  const chatJid = key.remoteJid;
  if (chatJid == null) {
    return null;
  }
  if (isJidGroup(chatJid) === true) {
    const senderId = resolveSenderId(key);
    if (senderId === null) {
      return null;
    }
    return {
      chatId: asGroupId(chatJid),
      chatKind: ChatKind.Group,
      senderId,
    };
  }
  if (isPnUser(chatJid) === true || isLidUser(chatJid) === true) {
    return {
      chatId: asDirectChatId(chatJid),
      chatKind: ChatKind.Direct,
      senderId: resolveDirectSenderId(key, chatJid),
    };
  }
  return null;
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

export function mapBaileysMessage(
  raw: WAMessage,
  phoneJidByLid: ReadonlyMap<string, string> = new Map(),
): IncomingMessage | null {
  const { key } = raw;
  const chat = resolveChat(key);
  if (chat === null) {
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
  const timestampSeconds = timestampToSeconds(raw.messageTimestamp);
  if (timestampSeconds <= 0) {
    return null;
  }
  return {
    messageId: asMessageId(key.id),
    chatId: chat.chatId,
    chatKind: chat.chatKind,
    senderId: chat.senderId,
    participant: key.participant ?? null,
    senderName: raw.pushName ?? '',
    kind: mapped.kind,
    text: mapped.text,
    mentionedIds: resolveMentionedIds(raw, phoneJidByLid),
    sentAt: new Date(timestampSeconds * 1000),
    fromMe: key.fromMe === true,
  };
}
