import type { GroupId } from '../../src/types/identifiers.js';
import type { WhatsAppTransport } from '../../src/types/whatsapp-types.js';

export interface SentText {
  groupId: GroupId;
  text: string;
}

export class RecordingSender implements Pick<WhatsAppTransport, 'sendText'> {
  readonly sent: SentText[] = [];

  sendText(groupId: GroupId, text: string): Promise<void> {
    this.sent.push({ groupId, text });
    return Promise.resolve();
  }

  texts(): string[] {
    return this.sent.map((entry) => {
      return entry.text;
    });
  }
}
