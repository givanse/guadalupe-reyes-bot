import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  alreadyCheckedInReply,
  createHarness,
  streakReply,
} from './harness.js';
import type { Harness } from './harness.js';

describe('time zones', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('lets an admin set the time zone of a mentioned member', async () => {
    harness.clock.set(new Date('2026-12-12T22:00:00.000Z'));
    await harness.say('Beto', '!listo');

    await harness.sayMentioning(
      'Admin',
      '!zona @5215500000001 Asia/Dubai',
      'Beto',
    );

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: la zona horaria de Beto ahora es Asia/Dubai. Para esa persona hoy es 2026-12-13.',
    );

    await harness.say('Beto', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);
  });

  it('sets the sender zone when !zona is not the first word', async () => {
    await harness.say('Ana', 'porfa !zona America/Mexico_City');

    expect(harness.lastDirectReply('Ana')).toContain('America/Mexico_City');
  });

  it('lets an admin set the time zone of a member named by alias', async () => {
    harness.clock.set(new Date('2026-12-12T22:00:00.000Z'));
    await harness.say('Beto', '!listo');
    await harness.say('Admin', '!zona Beto UTC+1');

    expect(harness.lastDirectReply('Admin')).toBe(
      'Listo: la zona horaria de Beto ahora es UTC+1. Para esa persona hoy es 2026-12-12.',
    );
  });

  it('counts the ranking day from the sender local date', async () => {
    harness.clock.set(new Date('2026-12-14T21:00:00.000Z'));
    await harness.say('Ana', '!ranking');

    expect(harness.lastReply()).toContain('🏆 Ranking – día 3 / 26');

    await harness.say('Beto', '!zona UTC+4');
    await harness.say('Beto', '!ranking');

    expect(harness.lastReply()).toContain('🏆 Ranking – día 4 / 26');
  });

  it('refuses a member who tries to set the time zone of someone else', async () => {
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!listo');

    await harness.sayMentioning(
      'Ana',
      '!zona @5215500000001 Asia/Dubai',
      'Beto',
    );

    expect(harness.lastDirectReply('Ana')).toBe(
      'Ese comando es solo para administradores.',
    );
    await harness.say('Beto', '!zona UTC');
    expect(harness.lastDirectReply('Beto')).toContain(
      'tu zona horaria ahora es UTC',
    );
  });

  it('asks an admin for a real mention when the @ is not a mention', async () => {
    await harness.say('Admin', '!zona @gaston Asia/Dubai');

    expect(harness.lastDirectReply('Admin')).toContain('Menciona a la persona');
  });

  it('says so when the mentioned person is not a known member', async () => {
    await harness.say('Ana', '!listo');
    await harness.sayMentioning(
      'Admin',
      '!zona @5215599999999 Asia/Dubai',
      'Stranger',
    );

    expect(harness.lastDirectReply('Admin')).toContain('No encontré');
  });

  it('stores the same instant on a later local day in Asia/Dubai than in UTC', async () => {
    harness.clock.set(new Date('2026-12-12T22:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-13.',
    );

    await harness.say('Beto', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);

    harness.clock.set(new Date('2026-12-13T12:00:00.000Z'));
    await harness.say('Ana', '!listo');
    await harness.say('Beto', '!listo');

    expect(
      harness.transport.reactions.map((reaction) => {
        return reaction.emoji;
      }),
    ).toEqual(['💪', '💪', '💪', '🦉']);
    expect(harness.lastReply()).toBe(alreadyCheckedInReply('Beto', 1));

    await harness.say('Ana', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Ana', 2));
  });

  it('treats a UTC offset like the zone it matches and shows it as typed', async () => {
    harness.clock.set(new Date('2026-12-12T22:00:00.000Z'));
    await harness.say('Beto', '!zona UTC+4');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es UTC+4. Para ti hoy es 2026-12-13.',
    );

    await harness.say('Admin', '!info');

    expect(harness.lastDirectReply('Admin')).toContain('UTC+4');
  });

  it('rolls Asia/Dubai forward at 20:00 UTC while UTC is still the same day', async () => {
    harness.clock.set(new Date('2026-12-12T19:30:00.000Z'));
    await harness.say('Beto', '!zona Asia/Dubai');

    expect(harness.lastReply()).toBe(
      'Listo, Beto: tu zona horaria ahora es Asia/Dubai. Para ti hoy es 2026-12-12.',
    );

    await harness.say('Beto', '!listo');
    await harness.say('Ana', '!listo');

    expect(harness.transport.reactions).toHaveLength(2);

    harness.clock.set(new Date('2026-12-12T20:00:00.000Z'));
    await harness.say('Ana', '!listo');

    expect(harness.lastReply()).toBe(alreadyCheckedInReply('Ana', 1));

    await harness.say('Beto', '!listo');

    expect(
      harness.transport.reactions.map((reaction) => {
        return reaction.emoji;
      }),
    ).toEqual(['💪', '💪', '🦉', '💪']);

    await harness.say('Beto', '!racha');

    expect(harness.lastReply()).toBe(streakReply('Beto', 2));
  });
});
