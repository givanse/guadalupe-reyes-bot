import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asGroupId, asMemberId } from '../../src/domain/identifiers.js';
import {
  alreadyCheckedInReply,
  checkInReply,
  createHarness,
  meReply,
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

  it('registers a first !listo, counts it, and replies once', async () => {
    await harness.say('Maria', '!listo');

    expect(harness.replies()).toEqual([checkInReply('Maria', 1)]);

    await harness.say('Maria', '!yo');

    expect(harness.replies()).toHaveLength(2);
    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Maria',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });

  it('replies that today is already checked in and does not double count', async () => {
    await harness.say('Maria', '!listo');
    await harness.say('Maria', '!listo hice pesas');

    expect(harness.replies()).toEqual([
      checkInReply('Maria', 1),
      alreadyCheckedInReply('Maria', 1),
    ]);

    await harness.say('Maria', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Maria',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });

  it('counts a photo only when the caption is !listo', async () => {
    await harness.sayMedia('Pedro');
    await harness.sayMedia('Luis', 'mira la bici');

    expect(harness.replies()).toEqual([]);

    await harness.sayMedia('Pedro', '!listo');

    expect(harness.replies()).toEqual([checkInReply('Pedro', 1)]);

    await harness.sayMedia('Ana', '!listo 45 min de bici');

    expect(harness.lastReply()).toBe(checkInReply('Ana', 1));
    expect(harness.replies()).toEqual([
      checkInReply('Pedro', 1),
      checkInReply('Ana', 1),
    ]);
  });

  it('ignores traffic from another group', async () => {
    const otherGroup = asGroupId('otro-grupo@g.us');
    await harness.transport.receive({
      groupId: otherGroup,
      senderId: asMemberId('5215588888888@s.whatsapp.net'),
      senderName: 'Luis',
      text: 'hola desde otro grupo',
      sentAt: harness.clock.now(),
    });

    expect(harness.replies()).toEqual([]);
    expect(harness.repliesTo(otherGroup)).toEqual([]);

    await harness.say('Maria', '!ranking');

    expect(harness.replies()).toEqual([
      ['🏆 Ranking', '1. Maria: 0 días de racha, 0 en total'].join('\n'),
    ]);
  });

  it('does not check in on !vamos, !listos, or a line of exclamation marks', async () => {
    await harness.say('Sofia', '!vamos');
    await harness.say('Sofia', '!listos');
    await harness.say('Lalo', '!!! qué bien');

    expect(harness.replies()).toEqual([]);

    await harness.say('Sofia', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Sofia',
        current: 0,
        longest: 0,
        total: 0,
        submittedToday: false,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });
});
