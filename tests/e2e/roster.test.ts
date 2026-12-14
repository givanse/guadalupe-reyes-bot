import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from './harness.js';
import type { Harness } from './harness.js';

const DEC_12 = new Date('2026-12-12T12:00:00.000Z');

describe('group roster', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await createHarness({ now: DEC_12 });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('puts everyone in the group in the ranking before they say anything', async () => {
    await harness.joinGroup('Ana', 'Ana');
    await harness.joinGroup('Beto', 'Beto');

    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toBe(
      [
        '🏆 Ranking – día 1 / 26',
        `1. 0 total 0 racha ${harness.phone('Ana')}`,
        `2. 0 total 0 racha ${harness.phone('Beto')}`,
      ].join('\n'),
    );
  });

  it('lists a member whose name is unknown by phone until they speak', async () => {
    await harness.joinGroup('Ana');
    await harness.say('Beto', '!listo');
    await harness.say('Beto', '!ranking');

    expect(harness.lastGroupReply().split('\n')[2]).toMatch(
      /^2\. 0 total 0 racha \d+$/,
    );

    await harness.say('Ana', 'hola a todos');
    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toContain(
      `0 total 0 racha ${harness.phone('Ana')}`,
    );
  });

  it('keeps the name and streak of a member already registered', async () => {
    await harness.say('Ana', '!listo');

    await harness.joinGroup('Ana', 'Another Name');
    await harness.say('Beto', '!ranking');

    expect(harness.lastGroupReply()).toContain(
      `1. 1 total 1 racha ${harness.phone('Ana')}`,
    );
    expect(harness.lastGroupReply()).not.toContain('Another Name');
  });

  it('registers someone who only sends a plain message in the group', async () => {
    await harness.say('Ceci', 'buenos días');
    await harness.say('Beto', '!ranking');

    expect(harness.lastGroupReply()).toContain(
      `0 total 0 racha ${harness.phone('Ceci')}`,
    );
  });

  it('adds a person who joins later when the roster changes', async () => {
    await harness.joinGroup('Ana', 'Ana');
    await harness.joinGroup('Dani', 'Dani');

    await harness.say('Ana', '!ranking');

    expect(harness.lastGroupReply()).toContain(
      `0 total 0 racha ${harness.phone('Dani')}`,
    );
  });
});
