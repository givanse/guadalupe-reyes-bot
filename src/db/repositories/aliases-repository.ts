import { and, asc, eq, ne } from 'drizzle-orm';
import type {
  AliasRecord,
  AliasesRepository,
} from '../../types/repository-types.js';
import type { AppDatabase } from '../client.js';
import { aliases } from '../schema.js';

export function createAliasesRepository(
  database: AppDatabase,
): AliasesRepository {
  const { orm } = database;

  function findByAlias(alias: string): AliasRecord | undefined {
    const row = orm.select().from(aliases).where(eq(aliases.alias, alias)).get();
    if (row === undefined) {
      return undefined;
    }
    return { alias: row.alias, phone: row.phone };
  }

  function set(alias: string, phone: string): void {
    orm.transaction((tx) => {
      tx.delete(aliases)
        .where(and(eq(aliases.phone, phone), ne(aliases.alias, alias)))
        .run();
      tx.insert(aliases)
        .values({ alias, phone })
        .onConflictDoUpdate({
          target: aliases.alias,
          set: { phone },
        })
        .run();
    });
  }

  function list(): AliasRecord[] {
    return orm
      .select()
      .from(aliases)
      .orderBy(asc(aliases.alias))
      .all()
      .map((row) => {
        return { alias: row.alias, phone: row.phone };
      });
  }

  return { findByAlias, list, set };
}
