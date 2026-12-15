import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commandsMarkdown } from '../../src/messages/es.js';

describe('COMMANDS.md', () => {
  it('matches commandsMarkdown()', () => {
    const onDisk = readFileSync(
      resolve(import.meta.dirname, '../../COMMANDS.md'),
      'utf8',
    );
    expect(onDisk).toBe(commandsMarkdown());
  });
});
