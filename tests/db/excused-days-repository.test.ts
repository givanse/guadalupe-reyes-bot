import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import {
  asMemberId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';
import type { LocalDate, TimeZoneId } from '../../src/types/identifiers.js';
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

const UTC = timeZone('UTC');
const ANA = asMemberId('5215511111111@s.whatsapp.net');
const BETO = asMemberId('5215522222222@s.whatsapp.net');

describe('excused days repository', () => {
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

  it('adds an excused day and reports a duplicate as false', () => {
    expect(repositories.excusedDays.add(ANA, date('2026-12-12'))).toBe(true);
    expect(repositories.excusedDays.add(ANA, date('2026-12-12'))).toBe(false);
    expect(repositories.excusedDays.listDatesByMember()).toEqual(
      new Map([[ANA, ['2026-12-12']]]),
    );
  });

  it('removes an excused day once', () => {
    repositories.excusedDays.add(ANA, date('2026-12-12'));

    expect(repositories.excusedDays.remove(ANA, date('2026-12-12'))).toBe(true);
    expect(repositories.excusedDays.remove(ANA, date('2026-12-12'))).toBe(
      false,
    );
    expect(repositories.excusedDays.listDatesByMember().size).toBe(0);
  });

  it('lists excused dates grouped by member and sorted ascending', () => {
    repositories.excusedDays.add(BETO, date('2026-12-20'));
    repositories.excusedDays.add(ANA, date('2026-12-15'));
    repositories.excusedDays.add(BETO, date('2026-12-02'));
    repositories.excusedDays.add(ANA, date('2026-12-01'));

    expect(repositories.excusedDays.listDatesByMember()).toEqual(
      new Map([
        [ANA, ['2026-12-01', '2026-12-15']],
        [BETO, ['2026-12-02', '2026-12-20']],
      ]),
    );
  });

  it('throws when excusing an unregistered member', () => {
    const stranger = asMemberId('19995550000@s.whatsapp.net');

    expect(() => {
      repositories.excusedDays.add(stranger, date('2026-12-12'));
    }).toThrow();
  });
});
