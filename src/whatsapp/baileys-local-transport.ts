import { isJidGroup } from '@whiskeysockets/baileys';
import type { WAMessage, WAMessageContent } from '@whiskeysockets/baileys';
import type {
  LocalIncomingInput,
  SentMessage,
  SentFile,
  SentReaction,
} from '../types/baileys-local-types.js';
import type { ChatId } from '../types/identifiers.js';
import type {
  FileAttachment,
  GroupParticipant,
  IncomingMessageHandler,
  MessageRef,
  RosterChangeListener,
  WhatsAppTransport,
} from '../types/whatsapp-types.js';
import { mapBaileysMessage } from './baileys-message-mapper.js';

function buildContent(input: LocalIncomingInput): WAMessageContent {
  if (input.media === true) {
    return { imageMessage: { caption: input.text ?? null } };
  }
  const mentions = input.mentions ?? [];
  if (mentions.length > 0) {
    return {
      extendedTextMessage: {
        text: input.text ?? '',
        contextInfo: { mentionedJid: [...mentions] },
      },
    };
  }
  return { conversation: input.text ?? '' };
}

export class BaileysLocalTransport implements WhatsAppTransport {
  readonly sent: SentMessage[] = [];
  readonly reactions: SentReaction[] = [];
  readonly files: SentFile[] = [];
  readonly groupParticipants: GroupParticipant[] = [];
  private readonly rosterListeners: RosterChangeListener[] = [];
  private handler: IncomingMessageHandler | null = null;
  private nextMessageNumber = 1;

  start(onMessage: IncomingMessageHandler): Promise<void> {
    this.handler = onMessage;
    return Promise.resolve();
  }

  listGroupParticipants(): Promise<GroupParticipant[]> {
    return Promise.resolve([...this.groupParticipants]);
  }

  onRosterChange(listener: RosterChangeListener): void {
    this.rosterListeners.push(listener);
  }

  async announceRosterChange(): Promise<void> {
    for (const listener of this.rosterListeners) {
      await listener();
    }
  }

  sendText(chatId: ChatId, text: string): Promise<void> {
    this.sent.push({ chatId, text });
    return Promise.resolve();
  }

  sendFile(chatId: ChatId, file: FileAttachment): Promise<void> {
    this.files.push({ chatId, file });
    return Promise.resolve();
  }

  react(target: MessageRef, emoji: string): Promise<void> {
    this.reactions.push({ target, emoji });
    return Promise.resolve();
  }

  stop(): Promise<void> {
    this.handler = null;
    return Promise.resolve();
  }

  clearSent(): void {
    this.sent.length = 0;
    this.reactions.length = 0;
    this.files.length = 0;
  }

  async receive(input: LocalIncomingInput): Promise<void> {
    const handler = this.handler;
    if (handler === null) {
      throw new Error(
        'BaileysLocalTransport.receive called before start(); start the transport first',
      );
    }
    const isGroup = isJidGroup(input.chatId) === true;
    const raw: WAMessage = {
      key: {
        remoteJid: input.chatId,
        id: input.messageId ?? `LOCAL${String(this.nextMessageNumber++)}`,
        fromMe: input.fromMe ?? false,
        participant: isGroup ? input.senderId : undefined,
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
