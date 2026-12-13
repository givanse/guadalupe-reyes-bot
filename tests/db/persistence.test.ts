import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import { runMigrations } from '../../src/db/migrate.js';
import {
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import type { LocalDate, TimeZoneId } from '../../src/types/identifiers.js';
import { SubmissionRecordResult } from '../../src/types/submission-types.js';

function date(value: string): LocalDate {
  const parsed = parseLocalDate(value);
  if (parsed === null) {
    throw new Error(`bad date ${value}`);
  }
  return parsed;
}

function timeZone(value: string): TimeZoneId {
  const parsed = parseTimeZoneId(value);
  if (parsed === null) {
    throw new Error(`bad time zone ${value}`);
  }
  return parsed;
}

const ANA = asMemberId('5215511111111@s.whatsapp.net');

describe('file-backed database', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'guadalupe-db-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('keeps data across close and reopen, creating missing directories', () => {
    const databasePath = path.join(directory, 'nested', 'bot.sqlite');

    const first = openDatabase(databasePath);
    runMigrations(first);
    const firstRepositories = createRepositories(first);
    firstRepositories.members.registerOrTouch({
      id: ANA,
      displayName: 'Ana',
      defaultTimeZone: timeZone('America/Mexico_City'),
    });
    firstRepositories.submissions.record({
      memberId: ANA,
      localDate: date('2026-12-12'),
      messageId: asMessageId('m1'),
      submittedAt: new Date('2026-12-12T18:00:00.000Z'),
    });
    firstRepositories.excusedDays.add(ANA, date('2026-12-13'));
    first.close();

    const second = openDatabase(databasePath);
    runMigrations(second);
    const secondRepositories = createRepositories(second);

    expect(secondRepositories.members.list()).toEqual([
      { id: ANA, displayName: 'Ana', timeZone: 'America/Mexico_City' },
    ]);
    expect(secondRepositories.submissions.listDatesByMember()).toEqual(
      new Map([[ANA, ['2026-12-12']]]),
    );
    expect(secondRepositories.excusedDays.listDatesByMember()).toEqual(
      new Map([[ANA, ['2026-12-13']]]),
    );
    expect(
      secondRepositories.submissions.record({
        memberId: ANA,
        localDate: date('2026-12-14'),
        messageId: asMessageId('m1'),
        submittedAt: new Date('2026-12-14T18:00:00.000Z'),
      }),
    ).toBe(SubmissionRecordResult.DuplicateMessage);
    second.close();
  });
});
