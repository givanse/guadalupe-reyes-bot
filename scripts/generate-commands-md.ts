import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { commandsMarkdown } from '../src/messages/es.js';

const outputPath = resolve(import.meta.dirname, '..', 'COMMANDS.md');
writeFileSync(outputPath, commandsMarkdown());
