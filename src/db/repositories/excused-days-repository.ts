import { and, asc, eq } from 'drizzle-orm';
import type { LocalDate, MemberId } from '../../types/identifiers.js';
import type { ExcusedDaysRepository } from '../../types/repository-types.js';
import type { AppDatabase } from '../client.js';
import { excusedDays } from '../schema.js';
import { groupDatesByMember } from './submissions-repository.js';

export function createExcusedDaysRepository(
  database: AppDatabase,
): ExcusedDaysRepository {
  const { orm } = database;

  function add(memberId: MemberId, localDate: LocalDate): boolean {
    const result = orm
      .insert(excusedDays)
      .values({ memberId, localDate })
      .onConflictDoNothing()
      .run();
    return result.changes > 0;
  }

  function remove(memberId: MemberId, localDate: LocalDate): boolean {
    const result = orm
      .delete(excusedDays)
      .where(
        and(
          eq(excusedDays.memberId, memberId),
          eq(excusedDays.localDate, localDate),
        ),
      )
      .run();
    return result.changes > 0;
  }

  function listDatesByMember(): Map<MemberId, LocalDate[]> {
    return groupDatesByMember(
      orm
        .select({
          memberId: excusedDays.memberId,
          localDate: excusedDays.localDate,
        })
        .from(excusedDays)
        .orderBy(asc(excusedDays.memberId), asc(excusedDays.localDate))
        .all(),
    );
  }

  return { add, remove, listDatesByMember };
}
