import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../../src/db/client.js';
import { createRepositories } from '../../src/db/create-repositories.js';
import type { Repositories } from '../../src/db/create-repositories.js';
import { createTestDatabase } from '../helpers/test-db.js';

describe('aliases repository', () => {
  let database: AppDatabase;
  let repositories: Repositories;

  beforeEach(() => {
    database = createTestDatabase();
    repositories = createRepositories(database);
  });

  afterEach(() => {
    database.close();
  });

  it('returns undefined for an unknown alias', () => {
    expect(repositories.aliases.findByAlias('red fox')).toBeUndefined();
  });

  it('stores the alias exactly as given, emojis included', () => {
    repositories.aliases.set('Red Fox 🦊', '5215511111111');

    expect(repositories.aliases.findByAlias('Red Fox 🦊')).toEqual({
      alias: 'Red Fox 🦊',
      phone: '5215511111111',
    });
  });

  it('finds an alias case-insensitively and returns the stored casing', () => {
    repositories.aliases.set('Red Fox 🦊', '5215511111111');

    expect(repositories.aliases.findByAlias('red fox 🦊')).toEqual({
      alias: 'Red Fox 🦊',
      phone: '5215511111111',
    });
  });

  it('replaces the stored casing when the same alias is set again differently', () => {
    repositories.aliases.set('Red Fox', '5215511111111');
    repositories.aliases.set('red fox', '5215511111111');

    expect(repositories.aliases.list()).toEqual([
      { alias: 'red fox', phone: '5215511111111' },
    ]);
  });

  it('lists every alias in alphabetical order', () => {
    repositories.aliases.set('zorro', '5215522222222');
    repositories.aliases.set('Red Fox', '5215511111111');

    expect(repositories.aliases.list()).toEqual([
      { alias: 'Red Fox', phone: '5215511111111' },
      { alias: 'zorro', phone: '5215522222222' },
    ]);
  });

  it('keeps the same phone when set again', () => {
    repositories.aliases.set('red fox', '5215511111111');
    repositories.aliases.set('red fox', '5215511111111');

    expect(repositories.aliases.findByAlias('red fox')).toEqual({
      alias: 'red fox',
      phone: '5215511111111',
    });
  });

  it('replaces the previous alias of a phone when a new one is set', () => {
    repositories.aliases.set('red fox', '5215511111111');
    repositories.aliases.set('blue fox', '5215511111111');
    repositories.aliases.set('zorro', '5215522222222');

    expect(repositories.aliases.findByAlias('red fox')).toBeUndefined();
    expect(repositories.aliases.list()).toEqual([
      { alias: 'blue fox', phone: '5215511111111' },
      { alias: 'zorro', phone: '5215522222222' },
    ]);
  });

  it('moves an alias to another phone and drops the alias that phone had', () => {
    repositories.aliases.set('red fox', '5215511111111');
    repositories.aliases.set('zorro', '5215522222222');
    repositories.aliases.set('red fox', '5215522222222');

    expect(repositories.aliases.list()).toEqual([
      { alias: 'red fox', phone: '5215522222222' },
    ]);
  });

  it('replaces the phone when set again with a different one', () => {
    repositories.aliases.set('red fox', '5215511111111');
    repositories.aliases.set('red fox', '5215522222222');

    expect(repositories.aliases.findByAlias('red fox')?.phone).toBe(
      '5215522222222',
    );
  });
});
