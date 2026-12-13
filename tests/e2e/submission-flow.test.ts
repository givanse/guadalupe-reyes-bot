import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asGroupId, asMemberId } from '../../src/domain/identifiers.js';
import { checkInReply, createHarness, meReply } from './harness.js';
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

  it('registers a first text, counts it, and replies once', async () => {
    await harness.say('Maria', 'hice pesas');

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

  it('stays silent for a second message on the same local day', async () => {
    await harness.say('Maria', 'hice pesas');
    await harness.say('Maria', 'otra serie');

    expect(harness.replies()).toEqual([checkInReply('Maria', 1)]);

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

  it('counts a photo with no caption as the day check-in', async () => {
    await harness.sayMedia('Pedro');

    expect(harness.replies()).toEqual([checkInReply('Pedro', 1)]);

    await harness.say('Pedro', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Pedro',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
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

  it('counts !vamos as a check-in and ignores a repeat the same day', async () => {
    await harness.say('Sofia', '!vamos');
    await harness.say('Sofia', '!vamos');

    expect(harness.replies()).toEqual([checkInReply('Sofia', 1)]);

    await harness.say('Sofia', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Sofia',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });

  it('counts a line of exclamation marks as a check-in', async () => {
    await harness.say('Lalo', '!!! qué bien');

    expect(harness.replies()).toEqual([checkInReply('Lalo', 1)]);

    await harness.say('Lalo', '!yo');

    expect(harness.lastReply()).toBe(
      meReply({
        name: 'Lalo',
        current: 1,
        longest: 1,
        total: 1,
        submittedToday: true,
        today: '2026-12-12',
        timeZone: 'UTC',
      }),
    );
  });
});
