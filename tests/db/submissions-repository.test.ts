import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import {
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import type {
  LocalDate,
  MemberId,
  TimeZoneId,
} from '../../src/types/identifiers.js';
import {
  SubmissionRecordResult,
  type Submission,
} from '../../src/types/submission-types.js';
import { createTestDatabase } from '../helpers/test-db.js';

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

function submission(
  memberId: MemberId,
  localDate: string,
  messageId: string,
): Submission {
  return {
    memberId,
    localDate: date(localDate),
    messageId: asMessageId(messageId),
    submittedAt: new Date(`${localDate}T18:00:00.000Z`),
  };
}

const UTC = timeZone('UTC');
const ANA = asMemberId('5215511111111@s.whatsapp.net');
const BETO = asMemberId('5215522222222@s.whatsapp.net');

describe('submissions repository', () => {
  let database: AppDatabase;
  let repositories: Repositories;

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
    repositories.members.registerOrTouch({
      id: ANA,
      displayName: 'Ana',
      defaultTimeZone: UTC,
    });
    repositories.members.registerOrTouch({
      id: BETO,
      displayName: 'Beto',
      defaultTimeZone: UTC,
    });
  });

  afterEach(() => {
    database.close();
  });

  it('records a first submission', () => {
    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm1')),
    ).toBe(SubmissionRecordResult.Recorded);
    expect(repositories.submissions.listDatesByMember()).toEqual(
      new Map([[ANA, ['2026-12-12']]]),
    );
  });

  it('rejects a second submission for the same member and day', () => {
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm1'));

    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm2')),
    ).toBe(SubmissionRecordResult.AlreadySubmittedForDay);
  });

  it('reports a redelivered message as a duplicate', () => {
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm1'));

    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm1')),
    ).toBe(SubmissionRecordResult.DuplicateMessage);
  });

  it('reports the same message id on another member as a duplicate', () => {
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm1'));

    expect(
      repositories.submissions.record(submission(BETO, '2026-12-13', 'm1')),
    ).toBe(SubmissionRecordResult.DuplicateMessage);
    expect(repositories.submissions.listDatesByMember().has(BETO)).toBe(false);
  });

  it('records the same member on different dates', () => {
    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm1')),
    ).toBe(SubmissionRecordResult.Recorded);
    expect(
      repositories.submissions.record(submission(ANA, '2026-12-13', 'm2')),
    ).toBe(SubmissionRecordResult.Recorded);
  });

  it('records different members on the same date', () => {
    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm1')),
    ).toBe(SubmissionRecordResult.Recorded);
    expect(
      repositories.submissions.record(submission(BETO, '2026-12-12', 'm2')),
    ).toBe(SubmissionRecordResult.Recorded);
  });

  it('removes a submission once', () => {
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm1'));

    expect(repositories.submissions.remove(ANA, date('2026-12-12'))).toBe(true);
    expect(repositories.submissions.remove(ANA, date('2026-12-12'))).toBe(
      false,
    );
    expect(repositories.submissions.listDatesByMember().size).toBe(0);
  });

  it('allows a new submission for a day after removing it', () => {
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm1'));
    repositories.submissions.remove(ANA, date('2026-12-12'));

    expect(
      repositories.submissions.record(submission(ANA, '2026-12-12', 'm2')),
    ).toBe(SubmissionRecordResult.Recorded);
  });

  it('lists dates grouped by member and sorted ascending', () => {
    repositories.submissions.record(submission(BETO, '2026-12-14', 'm1'));
    repositories.submissions.record(submission(ANA, '2026-12-13', 'm2'));
    repositories.submissions.record(submission(BETO, '2026-12-12', 'm3'));
    repositories.submissions.record(submission(ANA, '2026-12-12', 'm4'));

    expect(repositories.submissions.listDatesByMember()).toEqual(
      new Map([
        [ANA, ['2026-12-12', '2026-12-13']],
        [BETO, ['2026-12-12', '2026-12-14']],
      ]),
    );
  });

  it('throws when recording for an unregistered member', () => {
    const stranger = asMemberId('19995550000@s.whatsapp.net');

    expect(() => {
      repositories.submissions.record(submission(stranger, '2026-12-12', 'm1'));
    }).toThrow();
    expect(repositories.submissions.listDatesByMember().size).toBe(0);
  });
});
