import type { ChatId } from '../../src/types/identifiers.js';
import type {
  MessageRef,
  WhatsAppTransport,
} from '../../src/types/whatsapp-types.js';

export interface SentText {
  chatId: ChatId;
  text: string;
}

export interface SentReaction {
  target: MessageRef;
  emoji: string;
}

export class RecordingSender implements Pick<
  WhatsAppTransport,
  'sendText' | 'react'
> {
  readonly sent: SentText[] = [];
  readonly reactions: SentReaction[] = [];

  sendText(chatId: ChatId, text: string): Promise<void> {
    this.sent.push({ chatId, text });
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
