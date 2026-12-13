import path from 'node:path';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { AppDatabase } from './client.js';

const MIGRATIONS_FOLDER = path.resolve(import.meta.dirname, '../../drizzle');

export function runMigrations(database: AppDatabase): void {
  migrate(database.orm, { migrationsFolder: MIGRATIONS_FOLDER });
}
