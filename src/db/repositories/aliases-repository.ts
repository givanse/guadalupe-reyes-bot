import { asc, eq } from 'drizzle-orm';
import { normalizeAlias } from '../../domain/alias.js';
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
    const key = normalizeAlias(alias);
    const row = orm.select().from(aliases).where(eq(aliases.alias, key)).get();
    if (row === undefined) {
      return undefined;
    }
    return { alias: row.alias, phone: row.phone };
  }

  function set(alias: string, phone: string): void {
    const key = normalizeAlias(alias);
    orm
      .insert(aliases)
      .values({ alias: key, phone })
      .onConflictDoUpdate({
        target: aliases.alias,
        set: { phone },
      })
      .run();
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
