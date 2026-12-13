import { asc, eq, sql } from 'drizzle-orm';
import { asMemberId, parseTimeZoneId } from '../../domain/identifiers.js';
import { jidLocalPart } from '../../domain/jid.js';
import type { MemberId, TimeZoneId } from '../../types/identifiers.js';
import type { Member } from '../../types/member-types.js';
import type {
  AliasesRepository,
  MembersRepository,
  RegisterMemberInput,
} from '../../types/repository-types.js';
import type { AppDatabase } from '../client.js';
import { members } from '../schema.js';

type MemberRow = typeof members.$inferSelect;

const PHONE_SEPARATORS = /[\s-]/g;
const DIGITS_ONLY = /^\d+$/;

function toMember(row: MemberRow): Member {
  const timeZone = parseTimeZoneId(row.timeZone);
  if (timeZone === null) {
    throw new Error(
      `Stored time zone "${row.timeZone}" for member ${row.id} is invalid`,
    );
  }
  return {
    id: asMemberId(row.id),
    displayName: row.displayName,
    timeZone,
  };
}

function referencePhone(reference: string): string | null {
  const phone = reference.replace(/^\+/, '').replace(PHONE_SEPARATORS, '');
  if (!DIGITS_ONLY.test(phone)) {
    return null;
  }
  return phone;
}

function withLocalPart(registered: readonly Member[], phone: string): Member[] {
  return registered.filter((member) => {
    return jidLocalPart(member.id) === phone;
  });
}

export function createMembersRepository(
  database: AppDatabase,
  aliases: AliasesRepository,
): MembersRepository {
  const { orm } = database;

  function findById(id: MemberId): Member | undefined {
    const row = orm.select().from(members).where(eq(members.id, id)).get();
    return row === undefined ? undefined : toMember(row);
  }

  function list(): Member[] {
    return orm
      .select()
      .from(members)
      .orderBy(asc(sql`${members.displayName} collate nocase`), asc(members.id))
      .all()
      .map(toMember);
  }

  function findByReference(reference: string): Member | undefined {
    const normalized = reference.trim().replace(/^@/, '');
    if (normalized === '') {
      return undefined;
    }
    const registered = list();
    const phone = referencePhone(normalized);
    const memberMatches =
      phone === null
        ? registered.filter((member) => {
            return (
              member.displayName.toLowerCase() === normalized.toLowerCase()
            );
          })
        : withLocalPart(registered, phone);
    if (memberMatches.length > 0) {
      return memberMatches.length === 1 ? memberMatches[0] : undefined;
    }
    const alias = aliases.findByAlias(normalized);
    if (alias === undefined) {
      return undefined;
    }
    const aliasMatches = withLocalPart(registered, alias.phone);
    return aliasMatches.length === 1 ? aliasMatches[0] : undefined;
  }

  function registerOrTouch(input: RegisterMemberInput): Member {
    return orm.transaction((tx) => {
      const existing = tx
        .select()
        .from(members)
        .where(eq(members.id, input.id))
        .get();
      if (existing === undefined) {
        return toMember(
          tx
            .insert(members)
            .values({
              id: input.id,
              displayName: input.displayName,
              timeZone: input.defaultTimeZone,
            })
            .returning()
            .get(),
        );
      }
      if (
        input.displayName.trim() === '' ||
        input.displayName === existing.displayName
      ) {
        return toMember(existing);
      }
      return toMember(
        tx
          .update(members)
          .set({ displayName: input.displayName })
          .where(eq(members.id, input.id))
          .returning()
          .get(),
      );
    });
  }

  function setTimeZone(id: MemberId, timeZone: TimeZoneId): void {
    orm.update(members).set({ timeZone }).where(eq(members.id, id)).run();
  }

  return { findById, findByReference, list, registerOrTouch, setTimeZone };
}
