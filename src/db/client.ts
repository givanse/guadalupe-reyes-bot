import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export interface AppDatabase {
  orm: BetterSQLite3Database<typeof schema>;
  close(): void;
}

const MEMORY_PATH = ':memory:';

export function openDatabase(databasePath: string): AppDatabase {
  if (databasePath !== MEMORY_PATH) {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), {
      recursive: true,
    });
  }
  const sqlite = new Database(databasePath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const orm = drizzle(sqlite, { schema });
  return {
    orm,
    close() {
      sqlite.close();
    },
  };
}
