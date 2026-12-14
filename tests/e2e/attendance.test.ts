import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from './harness.js';
import type { Harness } from './harness.js';

const DEC_14 = new Date('2026-12-14T12:00:00.000Z');

describe('attendance command', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: DEC_14 });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('shows the days a member checked in and the ones they skipped', async () => {
    await harness.say('Ana', '!listo');
    harness.clock.advanceDays(2);
    await harness.say('Ana', '!listo');

    await harness.say('Beto', '!asistencia Ana');

    expect(harness.lastGroupReply()).toBe(
      ['📅 Asistencia de Ana', 'Dic 14 ❌ 16'].join('\n'),
    );
  });

  it('finds the member through an alias with spaces', async () => {
    await harness.say('Ana', '!listo');
    await harness.say('Ana', `!alias white mouse ${harness.phone('Ana')}`);
    harness.clock.advanceDays(1);

    await harness.say('Beto', '!asistencia white mouse');

    expect(harness.lastGroupReply()).toBe(
      ['📅 Asistencia de Ana', 'Dic 14'].join('\n'),
    );
  });

  it('finds the member through a mention', async () => {
    await harness.say('Ana', '!listo');

    await harness.sayMentioning('Beto', '!asistencia @Ana', 'Ana');

    expect(harness.lastGroupReply()).toBe(
      ['📅 Asistencia de Ana', 'Dic 14'].join('\n'),
    );
  });

  it('says so when the member has no check-ins', async () => {
    await harness.say('Ana', '!racha');

    await harness.say('Beto', '!asistencia Ana');

    expect(harness.lastGroupReply()).toBe(
      'Ana todavía no tiene días registrados.',
    );
  });
});
