import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asGroupId, asMemberId } from '../../src/domain/identifiers.js';
import {
  alreadyCheckedInReply,
  createHarness,
  streakReply,
} from './harness.js';
import type { Harness } from './harness.js';

const NOON = new Date('2026-12-12T12:00:00.000Z');

describe('submission flow', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: NOON });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('answers commands in the sender chat and posts only the ranking in the group', async () => {
    await harness.say('Maria', '!racha');
    await harness.say('Maria', '!ayuda');

    expect(harness.groupReplies()).toEqual([]);
    expect(harness.directReplies('Maria')).toHaveLength(2);

    await harness.say('Maria', '!ranking');

    expect(harness.groupReplies()).toHaveLength(1);
    expect(harness.groupReplies()[0]).toContain('Ranking');
    expect(harness.directReplies('Maria')).toHaveLength(2);
  });

  it('reacts to the !listo message in the group', async () => {
    await harness.say('Maria', '!listo');
    await harness.say('Maria', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);
    expect(harness.transport.reactions[0]?.emoji).toBe('💪');
    expect(harness.transport.reactions[0]?.target.chatId).toBe(harness.groupId);
    expect(harness.transport.reactions[1]?.emoji).toBe('🦉');
    expect(harness.transport.reactions[1]?.target.chatId).toBe(harness.groupId);
  });

  it('registers a first !listo, counts it, and reacts without replying', async () => {
    await harness.say('Maria', '!listo');

    expect(harness.replies()).toEqual([]);
    expect(harness.transport.reactions).toHaveLength(1);

    await harness.say('Maria', '!racha');

    expect(harness.replies()).toHaveLength(1);
    expect(harness.lastReply()).toBe(streakReply('Maria', 1));
  });

  it('replies that today is already checked in and does not double count', async () => {
    await harness.say('Maria', '!listo');
    await harness.say('Maria', '!listo hice pesas');

    expect(harness.replies()).toEqual([alreadyCheckedInReply('Maria', 1)]);
    expect(
      harness.transport.reactions.map((reaction) => {
        return reaction.emoji;
      }),
    ).toEqual(['💪', '🦉']);

    await harness.say('Maria', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Maria', 1));
  });

  it('counts a photo only when the caption is !listo', async () => {
    await harness.sayMedia('Pedro');
    await harness.sayMedia('Luis', 'mira la bici');

    expect(harness.replies()).toEqual([]);

    await harness.sayMedia('Pedro', '!listo');

    expect(harness.transport.reactions).toHaveLength(1);

    await harness.sayMedia('Ana', '!listo 45 min de bici');

    expect(harness.transport.reactions).toHaveLength(2);
    expect(harness.replies()).toEqual([]);
  });

  it('checks in when !listo is in the middle or at the end of the text or caption', async () => {
    await harness.say('Maria', 'Basket 2 hrs. !listo');

    expect(harness.replies()).toEqual([]);
    expect(harness.transport.reactions).toHaveLength(1);
    expect(harness.transport.reactions[0]?.emoji).toBe('💪');

    await harness.say('Beto', 'ya terminé !listo hoy');

    expect(harness.transport.reactions).toHaveLength(2);

    await harness.sayMedia('Ana', 'pesas 45 min !listo');

    expect(harness.transport.reactions).toHaveLength(3);
    expect(harness.replies()).toEqual([]);
  });

  it('ignores traffic from another group', async () => {
    const otherGroup = asGroupId('otro-grupo@g.us');
    await harness.transport.receive({
      chatId: otherGroup,
      senderId: asMemberId('5215588888888@s.whatsapp.net'),
      senderName: 'Luis',
      text: 'hola desde otro grupo',
      sentAt: harness.clock.now(),
    });

    expect(harness.replies()).toEqual([]);
    expect(harness.repliesTo(otherGroup)).toEqual([]);

    await harness.say('Maria', '!ranking');

    expect(harness.replies()).toEqual([
      [
        '🏆 Ranking – día 1 / 26',
        '```',
        '   ✅  🔥',
        ` 1  0   0  ${harness.phone('Maria')}`,
        '```',
      ].join('\n'),
    ]);
  });

  it('does not check in on !vamos, !listos, or a line of exclamation marks', async () => {
    await harness.say('Sofia', '!vamos');
    await harness.say('Sofia', '!listos');
    await harness.say('Lalo', '!!! qué bien');

    expect(harness.replies()).toEqual([]);

    await harness.say('Sofia', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Sofia', 0));
  });
});
