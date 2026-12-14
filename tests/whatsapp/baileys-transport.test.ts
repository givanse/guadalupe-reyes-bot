import { describe, expect, it } from 'vitest';
import {
  asDirectChatId,
  asGroupId,
  asMessageId,
} from '../../src/domain/identifiers.js';
import { DisconnectReason } from '@whiskeysockets/baileys';
import {
  DisconnectAction,
  classifyDisconnect,
  disconnectStatusCode,
  reactionContent,
  reconnectDelayMs,
} from '../../src/whatsapp/baileys-transport.js';

describe('reconnectDelayMs', () => {
  it('doubles from one second and caps at one minute', () => {
    expect(
      [1, 2, 3, 4, 6, 7, 8, 50].map((attempt) => {
        return reconnectDelayMs(attempt);
      }),
    ).toEqual([1000, 2000, 4000, 8000, 32000, 60000, 60000, 60000]);
  });
});

describe('classifyDisconnect', () => {
  it.each([
    [DisconnectReason.loggedOut, DisconnectAction.LoggedOut],
    [DisconnectReason.connectionReplaced, DisconnectAction.Replaced],
    [DisconnectReason.restartRequired, DisconnectAction.Reconnect],
    [DisconnectReason.connectionLost, DisconnectAction.Reconnect],
    [DisconnectReason.badSession, DisconnectAction.Reconnect],
    [undefined, DisconnectAction.Reconnect],
  ])('maps status %s to %s', (statusCode, action) => {
    expect(classifyDisconnect(statusCode)).toBe(action);
  });
});

describe('disconnectStatusCode', () => {
  it('reads the Boom output status code', () => {
    const error = Object.assign(new Error('closed'), {
      output: { statusCode: 401 },
    });
    expect(disconnectStatusCode(error)).toBe(401);
  });

  it.each([
    undefined,
    new Error('plain'),
    { output: {} },
    { output: { statusCode: '401' } },
  ])('returns undefined for %o', (error) => {
    expect(disconnectStatusCode(error)).toBeUndefined();
  });
});

describe('reactionContent', () => {
  it('keys a group reaction on the original participant', () => {
    expect(
      reactionContent(
        {
          chatId: asGroupId('120363000000000000@g.us'),
          messageId: asMessageId('3EB0ABCDEF'),
          participant: '204958372615938@lid',
        },
        '💪',
      ),
    ).toEqual({
      react: {
        text: '💪',
        key: {
          remoteJid: '120363000000000000@g.us',
          id: '3EB0ABCDEF',
          fromMe: false,
          participant: '204958372615938@lid',
        },
      },
    });
  });

  it('omits the participant for a direct chat', () => {
    const content = reactionContent(
      {
        chatId: asDirectChatId('5215512345678@s.whatsapp.net'),
        messageId: asMessageId('D1'),
        participant: null,
      },
      '💪',
    );
    expect(
      'react' in content && content.react.key?.participant,
    ).toBeUndefined();
  });
});
