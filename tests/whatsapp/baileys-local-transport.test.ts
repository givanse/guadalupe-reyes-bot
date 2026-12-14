import { describe, expect, it } from 'vitest';
import { BaileysLocalTransport } from '../../src/whatsapp/baileys-local-transport.js';
import {
  asDirectChatId,
  asGroupId,
  asMemberId,
  asMessageId,
} from '../../src/domain/identifiers.js';
import { ChatKind, MessageKind } from '../../src/types/whatsapp-types.js';
import type { IncomingMessage } from '../../src/types/whatsapp-types.js';

const GROUP = asGroupId('120363000000000000@g.us');
const SENDER = asMemberId('5215512345678@s.whatsapp.net');
const SENT_AT = new Date('2026-12-13T15:30:00.000Z');

async function startedTransport(): Promise<{
  transport: BaileysLocalTransport;
  received: IncomingMessage[];
}> {
  const transport = new BaileysLocalTransport();
  const received: IncomingMessage[] = [];
  await transport.start((message) => {
    received.push(message);
    return Promise.resolve();
  });
  return { transport, received };
}

describe('BaileysLocalTransport', () => {
  it('rejects receive before start', async () => {
    const transport = new BaileysLocalTransport();
    await expect(
      transport.receive({
        chatId: GROUP,
        senderId: SENDER,
        text: 'hola',
        sentAt: SENT_AT,
      }),
    ).rejects.toThrow(/before start/);
  });

  it('delivers a text message to the handler', async () => {
    const { transport, received } = await startedTransport();
    await transport.receive({
      chatId: GROUP,
      senderId: SENDER,
      senderName: 'Tía Lupe',
      text: 'corrí 5km',
      sentAt: SENT_AT,
      messageId: asMessageId('MSG1'),
    });
    expect(received).toEqual([
      {
        messageId: 'MSG1',
        chatId: GROUP,
        chatKind: ChatKind.Group,
        participant: SENDER,
        senderId: SENDER,
        senderName: 'Tía Lupe',
        kind: MessageKind.Text,
        text: 'corrí 5km',
        sentAt: SENT_AT,
        fromMe: false,
        mentionedIds: [],
      },
    ]);
  });

  it('delivers media with its caption and generates unique ids', async () => {
    const { transport, received } = await startedTransport();
    await transport.receive({
      chatId: GROUP,
      senderId: SENDER,
      media: true,
      text: 'pesas',
      sentAt: SENT_AT,
    });
    await transport.receive({
      chatId: GROUP,
      senderId: SENDER,
      media: true,
      sentAt: SENT_AT,
      fromMe: true,
    });
    expect(
      received.map((message) => {
        return [message.kind, message.text, message.fromMe, message.senderName];
      }),
    ).toEqual([
      [MessageKind.Media, 'pesas', false, ''],
      [MessageKind.Media, '', true, ''],
    ]);
    expect(received[0]?.messageId).not.toBe(received[1]?.messageId);
  });

  it('waits for the handler before resolving', async () => {
    const transport = new BaileysLocalTransport();
    let finished = false;
    await transport.start(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 5);
      });
      finished = true;
    });
    await transport.receive({
      chatId: GROUP,
      senderId: SENDER,
      text: 'x',
      sentAt: SENT_AT,
    });
    expect(finished).toBe(true);
  });

  it('delivers a direct message with the sender as the chat', async () => {
    const { transport, received } = await startedTransport();
    await transport.receive({
      chatId: asDirectChatId(SENDER),
      senderId: SENDER,
      text: 'hola',
      sentAt: SENT_AT,
    });
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      chatId: SENDER,
      chatKind: ChatKind.Direct,
      senderId: SENDER,
    });
  });

  it('never delivers messages from a broadcast chat', async () => {
    const { transport, received } = await startedTransport();
    await transport.receive({
      chatId: asDirectChatId('status@broadcast'),
      senderId: SENDER,
      text: 'hola',
      sentAt: SENT_AT,
    });
    expect(received).toEqual([]);
  });

  it('records sent messages in order and clears them', async () => {
    const { transport } = await startedTransport();
    await transport.sendText(GROUP, 'uno');
    await transport.sendText(GROUP, 'dos');
    expect(transport.sent).toEqual([
      { chatId: GROUP, text: 'uno' },
      { chatId: GROUP, text: 'dos' },
    ]);
    transport.clearSent();
    expect(transport.sent).toEqual([]);
  });
});
