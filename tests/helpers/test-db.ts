import { openDatabase } from '../../src/db/client.js';
import type { AppDatabase } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrate.js';

export function createTestDatabase(): AppDatabase {
  const database = openDatabase(':memory:');
  runMigrations(database);
  return database;
}
