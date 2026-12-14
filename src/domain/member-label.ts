import type { MemberId } from '../types/identifiers.js';
import type { AliasRecord } from '../types/repository-types.js';
import { jidDigits, jidLocalPart } from './jid.js';

export function aliasesOf(
  memberId: MemberId,
  records: readonly AliasRecord[],
): string[] {
  const phone = jidLocalPart(memberId);
  return records
    .filter((record) => {
      return record.phone === phone;
    })
    .map((record) => {
      return record.alias;
    });
}

export function rankingLabel(
  memberId: MemberId,
  records: readonly AliasRecord[],
): string {
  return aliasesOf(memberId, records)[0] ?? jidDigits(memberId);
}
