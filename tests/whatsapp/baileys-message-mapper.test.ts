import { describe, expect, it } from 'vitest';
import { proto } from '@whiskeysockets/baileys';
import type { WAMessage, WAMessageContent } from '@whiskeysockets/baileys';
import { mapBaileysMessage } from '../../src/whatsapp/baileys-message-mapper.js';
import { ChatKind, MessageKind } from '../../src/types/whatsapp-types.js';

const GROUP = '120363000000000000@g.us';
const SENDER = '5215512345678@s.whatsapp.net';
const SENT_AT_SECONDS = 1_765_600_000;

function groupMessage(
  message: WAMessageContent,
  overrides: Partial<WAMessage> = {},
): WAMessage {
  return {
    key: {
      remoteJid: GROUP,
      id: '3EB0ABCDEF',
      fromMe: false,
      participant: SENDER,
    },
    pushName: 'Tía Lupe',
    messageTimestamp: SENT_AT_SECONDS,
    message,
    ...overrides,
  };
}

describe('mapBaileysMessage', () => {
  it('maps a plain text group message', () => {
    expect(
      mapBaileysMessage(groupMessage({ conversation: 'hice 5km' })),
    ).toEqual({
      messageId: '3EB0ABCDEF',
      chatId: GROUP,
      chatKind: ChatKind.Group,
      participant: SENDER,
      senderId: SENDER,
      senderName: 'Tía Lupe',
      kind: MessageKind.Text,
      text: 'hice 5km',
      mentionedIds: [],
      sentAt: new Date(SENT_AT_SECONDS * 1000),
      fromMe: false,
    });
  });

  it('maps phone and resolved LID mentions and drops unresolved ones', () => {
    const lid = '100000000000001@lid';
    const unknownLid = '100000000000002@lid';
    const phoneJid = '5215599999999@s.whatsapp.net';
    const mapped = mapBaileysMessage(
      groupMessage({
        extendedTextMessage: {
          text: '!alias @gaston givanse',
          contextInfo: { mentionedJid: [SENDER, lid, unknownLid] },
        },
      }),
      new Map([[lid, phoneJid]]),
    );
    expect(mapped?.mentionedIds).toEqual([SENDER, phoneJid]);
  });

  it('maps a direct message with the sender as the chat', () => {
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: '!excusar Ana hoy' },
        { key: { remoteJid: SENDER, id: 'D1', fromMe: false } },
      ),
    );
    expect(mapped).toMatchObject({
      chatId: SENDER,
      chatKind: ChatKind.Direct,
      senderId: SENDER,
      text: '!excusar Ana hoy',
    });
  });

  it('prefers the phone JID for a direct message from a lid', () => {
    const lid = '204958372615938@lid';
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: '!racha' },
        {
          key: {
            remoteJid: lid,
            remoteJidAlt: SENDER,
            id: 'D2',
            fromMe: false,
          },
        },
      ),
    );
    expect(mapped?.chatId).toBe(lid);
    expect(mapped?.senderId).toBe(SENDER);
  });

  it('maps extended text', () => {
    const mapped = mapBaileysMessage(
      groupMessage({ extendedTextMessage: { text: 'yoga https://x.y' } }),
    );
    expect(mapped?.kind).toBe(MessageKind.Text);
    expect(mapped?.text).toBe('yoga https://x.y');
  });

  it.each<[string, WAMessageContent, string]>([
    ['image with caption', { imageMessage: { caption: 'pesas' } }, 'pesas'],
    ['image without caption', { imageMessage: {} }, ''],
    ['video', { videoMessage: { caption: 'correr' } }, 'correr'],
    ['sticker', { stickerMessage: {} }, ''],
    ['audio', { audioMessage: {} }, ''],
    [
      'document with caption',
      { documentMessage: { caption: 'rutina.pdf' } },
      'rutina.pdf',
    ],
    [
      'document wrapped in documentWithCaptionMessage',
      {
        documentWithCaptionMessage: {
          message: { documentMessage: { caption: 'plan' } },
        },
      },
      'plan',
    ],
  ])('maps %s as media', (_label, content, text) => {
    const mapped = mapBaileysMessage(groupMessage(content));
    expect(mapped?.kind).toBe(MessageKind.Media);
    expect(mapped?.text).toBe(text);
  });

  it('unwraps ephemeral and view-once wrappers', () => {
    const ephemeral = mapBaileysMessage(
      groupMessage({
        ephemeralMessage: { message: { conversation: 'nadé' } },
      }),
    );
    expect(ephemeral?.kind).toBe(MessageKind.Text);
    expect(ephemeral?.text).toBe('nadé');

    const viewOnce = mapBaileysMessage(
      groupMessage({
        viewOnceMessageV2: { message: { imageMessage: { caption: 'foto' } } },
      }),
    );
    expect(viewOnce?.kind).toBe(MessageKind.Media);
    expect(viewOnce?.text).toBe('foto');
  });

  it.each<[string, WAMessage]>([
    [
      'a reaction',
      groupMessage({
        reactionMessage: { key: { id: 'other' }, text: '💪' },
      }),
    ],
    [
      'a protocol message',
      groupMessage({
        protocolMessage: {
          type: proto.Message.ProtocolMessage.Type.REVOKE,
          key: { id: 'other' },
        },
      }),
    ],
    [
      'a poll',
      groupMessage({
        pollCreationMessage: {
          name: '¿quién?',
          options: [{ optionName: 'yo' }],
        },
      }),
    ],
    [
      'a system stub',
      groupMessage(
        {},
        {
          message: null,
          messageStubType: proto.WebMessageInfo.StubType.GROUP_PARTICIPANT_ADD,
        },
      ),
    ],
    ['an empty message', groupMessage({}, { message: null })],
    [
      'a broadcast list',
      groupMessage(
        { conversation: 'hola' },
        { key: { remoteJid: '123@broadcast', id: 'A1', fromMe: false } },
      ),
    ],
    [
      'a status broadcast',
      groupMessage(
        { conversation: 'mi estado' },
        {
          key: {
            remoteJid: 'status@broadcast',
            id: 'A2',
            fromMe: false,
            participant: SENDER,
          },
        },
      ),
    ],
    [
      'a group status post',
      groupMessage({ conversation: 'estado' }, { isGroupStatus: true }),
    ],
    [
      'a message without id',
      groupMessage(
        { conversation: 'hola' },
        { key: { remoteJid: GROUP, fromMe: false, participant: SENDER } },
      ),
    ],
    [
      'a message without participant',
      groupMessage(
        { conversation: 'hola' },
        { key: { remoteJid: GROUP, id: 'A3', fromMe: true } },
      ),
    ],
  ])('returns null for %s', (_label, raw) => {
    expect(mapBaileysMessage(raw)).toBeNull();
  });

  it('passes fromMe through', () => {
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: 'yo también' },
        {
          key: {
            remoteJid: GROUP,
            id: 'A4',
            fromMe: true,
            participant: SENDER,
          },
        },
      ),
    );
    expect(mapped?.fromMe).toBe(true);
  });

  it('prefers the phone-number JID when the participant is a LID', () => {
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: 'hola' },
        {
          key: {
            remoteJid: GROUP,
            id: 'A5',
            fromMe: false,
            participant: '123456789012345@lid',
            participantAlt: SENDER,
          },
        },
      ),
    );
    expect(mapped?.senderId).toBe(SENDER);
  });

  it('keeps the LID when no phone-number JID is available', () => {
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: 'hola' },
        {
          key: {
            remoteJid: GROUP,
            id: 'A6',
            fromMe: false,
            participant: '123456789012345@lid',
          },
        },
      ),
    );
    expect(mapped?.senderId).toBe('123456789012345@lid');
  });

  it('strips the device suffix from the participant', () => {
    const mapped = mapBaileysMessage(
      groupMessage(
        { conversation: 'hola' },
        {
          key: {
            remoteJid: GROUP,
            id: 'A7',
            fromMe: true,
            participant: '5215512345678:12@s.whatsapp.net',
          },
        },
      ),
    );
    expect(mapped?.senderId).toBe(SENDER);
  });

  it('uses an empty sender name when pushName is missing', () => {
    const mapped = mapBaileysMessage(
      groupMessage({ conversation: 'hola' }, { pushName: null }),
    );
    expect(mapped?.senderName).toBe('');
  });

  it('reads a Long-like timestamp', () => {
    const longLike = {
      low: SENT_AT_SECONDS,
      high: 0,
      unsigned: true,
      toNumber() {
        return SENT_AT_SECONDS;
      },
    } as unknown as WAMessage['messageTimestamp'];
    const mapped = mapBaileysMessage(
      groupMessage({ conversation: 'hola' }, { messageTimestamp: longLike }),
    );
    expect(mapped?.sentAt).toEqual(new Date(SENT_AT_SECONDS * 1000));
  });
});
