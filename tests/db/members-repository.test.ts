import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import { asMemberId, parseTimeZoneId } from '../../src/domain/identifiers.js';
import type { TimeZoneId } from '../../src/types/identifiers.js';
import { createTestDatabase } from '../helpers/test-db.js';

function timeZone(value: string): TimeZoneId {
  const parsed = parseTimeZoneId(value);
  if (parsed === null) {
    throw new Error(`bad time zone ${value}`);
  }
  return parsed;
}

const MEXICO = timeZone('America/Mexico_City');
const MADRID = timeZone('Europe/Madrid');
const ANA = asMemberId('5215511111111@s.whatsapp.net');
const BETO = asMemberId('5215522222222:7@s.whatsapp.net');
const CARLA = asMemberId('34600333333@s.whatsapp.net');

describe('members repository', () => {
  let database: AppDatabase;
  let repositories: Repositories;

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
  });

  afterEach(() => {
    database.close();
  });

  describe('registerOrTouch', () => {
    it('creates a member with the default time zone', () => {
      const member = repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });

      expect(member).toEqual({ id: ANA, displayName: 'Ana', timeZone: MEXICO });
      expect(repositories.members.findById(ANA)).toEqual(member);
    });

    it('renames an existing member when the name changes', () => {
      repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });

      const renamed = repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana María',
        defaultTimeZone: MEXICO,
      });

      expect(renamed.displayName).toBe('Ana María');
      expect(repositories.members.findById(ANA)?.displayName).toBe('Ana María');
    });

    it('keeps the stored name when the new one is empty', () => {
      repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });

      const touched = repositories.members.registerOrTouch({
        id: ANA,
        displayName: '  ',
        defaultTimeZone: MEXICO,
      });

      expect(touched.displayName).toBe('Ana');
    });

    it('never overwrites the time zone of an existing member', () => {
      repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });
      repositories.members.setTimeZone(ANA, MADRID);

      const touched = repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });

      expect(touched.timeZone).toBe(MADRID);
      expect(repositories.members.findById(ANA)?.timeZone).toBe(MADRID);
    });
  });

  it('setTimeZone updates the member time zone', () => {
    repositories.members.registerOrTouch({
      id: ANA,
      displayName: 'Ana',
      defaultTimeZone: MEXICO,
    });

    repositories.members.setTimeZone(ANA, MADRID);

    expect(repositories.members.findById(ANA)?.timeZone).toBe(MADRID);
  });

  it('throws when a stored time zone is invalid', () => {
    repositories.members.registerOrTouch({
      id: ANA,
      displayName: 'Ana',
      defaultTimeZone: MEXICO,
    });
    database.orm.run(sql`update members set time_zone = 'Mars/Olympus'`);

    expect(() => {
      return repositories.members.findById(ANA);
    }).toThrow(/Mars\/Olympus/);
  });

  it('findById returns undefined for an unknown member', () => {
    expect(repositories.members.findById(ANA)).toBeUndefined();
  });

  it('lists members ordered by display name, case-insensitively', () => {
    repositories.members.registerOrTouch({
      id: CARLA,
      displayName: 'carla',
      defaultTimeZone: MADRID,
    });
    repositories.members.registerOrTouch({
      id: ANA,
      displayName: 'Ana',
      defaultTimeZone: MEXICO,
    });
    repositories.members.registerOrTouch({
      id: BETO,
      displayName: 'Beto',
      defaultTimeZone: MEXICO,
    });

    expect(
      repositories.members.list().map((member) => {
        return member.displayName;
      }),
    ).toEqual(['Ana', 'Beto', 'carla']);
  });

  describe('findByReference', () => {
    beforeEach(() => {
      repositories.members.registerOrTouch({
        id: ANA,
        displayName: 'Ana',
        defaultTimeZone: MEXICO,
      });
      repositories.members.registerOrTouch({
        id: BETO,
        displayName: 'Beto',
        defaultTimeZone: MEXICO,
      });
    });

    it.each([
      '5215511111111',
      '@5215511111111',
      '+5215511111111',
      '@+52 155-1111-1111',
      '  5215511111111  ',
    ])('finds a member by phone reference %j', (reference) => {
      expect(repositories.members.findByReference(reference)?.id).toBe(ANA);
    });

    it('matches the phone against a JID with a device suffix', () => {
      expect(repositories.members.findByReference('@5215522222222')?.id).toBe(
        BETO,
      );
    });

    it('does not match a partial phone number', () => {
      expect(repositories.members.findByReference('5511111111')).toBeUndefined();
    });

    it('finds a member by name case-insensitively', () => {
      expect(repositories.members.findByReference('bEtO')?.id).toBe(BETO);
      expect(repositories.members.findByReference('@ana')?.id).toBe(ANA);
    });

    it('returns undefined when the name is ambiguous', () => {
      repositories.members.registerOrTouch({
        id: CARLA,
        displayName: 'ANA',
        defaultTimeZone: MADRID,
      });
      repositories.aliases.set('ana', '5215522222222');

      expect(repositories.members.findByReference('ana')).toBeUndefined();
    });

    it('resolves an alias when no member name matches', () => {
      repositories.aliases.set('Red Fox', '5215511111111');

      expect(repositories.members.findByReference('red   fox')?.id).toBe(ANA);
      expect(repositories.members.findByReference('@RED FOX')?.id).toBe(ANA);
    });

    it('resolves an alias against a JID with a device suffix', () => {
      repositories.aliases.set('beto alias', '5215522222222');

      expect(repositories.members.findByReference('beto alias')?.id).toBe(BETO);
    });

    it('prefers a display name over an alias', () => {
      repositories.members.registerOrTouch({
        id: CARLA,
        displayName: 'red fox',
        defaultTimeZone: MADRID,
      });
      repositories.aliases.set('red fox', '5215511111111');

      expect(repositories.members.findByReference('Red Fox')?.id).toBe(CARLA);
    });

    it('returns undefined when the alias phone is not a member', () => {
      repositories.aliases.set('fantasma', '5215599999999');

      expect(repositories.members.findByReference('fantasma')).toBeUndefined();
    });

    it('returns undefined for an unknown reference', () => {
      expect(repositories.members.findByReference('Zoe')).toBeUndefined();
      expect(repositories.members.findByReference('999')).toBeUndefined();
      expect(repositories.members.findByReference('  @ ')).toBeUndefined();
    });
  });
});
