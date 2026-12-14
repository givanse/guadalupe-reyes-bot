import type { ChatId } from '../../src/types/identifiers.js';
import type {
  FileAttachment,
  MessageRef,
  WhatsAppTransport,
} from '../../src/types/whatsapp-types.js';

export interface SentText {
  chatId: ChatId;
  text: string;
}

export interface SentFile {
  chatId: ChatId;
  file: FileAttachment;
}

export interface SentReaction {
  target: MessageRef;
  emoji: string;
}

export class RecordingSender implements Pick<
  WhatsAppTransport,
  'sendText' | 'sendFile' | 'react'
> {
  readonly sent: SentText[] = [];
  readonly reactions: SentReaction[] = [];
  readonly files: SentFile[] = [];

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

  texts(): string[] {
    return this.sent.map((entry) => {
      return entry.text;
    });
  }
}
