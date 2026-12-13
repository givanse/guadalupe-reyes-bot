import type { WAMessage, WAMessageContent } from '@whiskeysockets/baileys';
import type {
  LocalIncomingInput,
  SentMessage,
} from '../types/baileys-local-types.js';
import type { GroupId } from '../types/identifiers.js';
import type {
  IncomingMessageHandler,
  WhatsAppTransport,
} from '../types/whatsapp-types.js';
import { mapBaileysMessage } from './baileys-message-mapper.js';

function buildContent(input: LocalIncomingInput): WAMessageContent {
  if (input.media === true) {
    return { imageMessage: { caption: input.text ?? null } };
  }
  return { conversation: input.text ?? '' };
}

export class BaileysLocalTransport implements WhatsAppTransport {
  readonly sent: SentMessage[] = [];
  private handler: IncomingMessageHandler | null = null;
  private nextMessageNumber = 1;

  start(onMessage: IncomingMessageHandler): Promise<void> {
    this.handler = onMessage;
    return Promise.resolve();
  }

  sendText(groupId: GroupId, text: string): Promise<void> {
    this.sent.push({ groupId, text });
    return Promise.resolve();
  }

  stop(): Promise<void> {
    this.handler = null;
    return Promise.resolve();
  }

  clearSent(): void {
    this.sent.length = 0;
  }

  async receive(input: LocalIncomingInput): Promise<void> {
    const handler = this.handler;
    if (handler === null) {
      throw new Error(
        'BaileysLocalTransport.receive called before start(); start the transport first',
      );
    }
    const raw: WAMessage = {
      key: {
        remoteJid: input.groupId,
        id: input.messageId ?? `LOCAL${String(this.nextMessageNumber++)}`,
        fromMe: input.fromMe ?? false,
        participant: input.senderId,
      },
      pushName: input.senderName ?? null,
      messageTimestamp: Math.floor(input.sentAt.getTime() / 1000),
      message: buildContent(input),
    };
    const message = mapBaileysMessage(raw);
    if (message === null) {
      return;
    }
    await handler(message);
  }
}
