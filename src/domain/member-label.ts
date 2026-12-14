import type { MemberId } from '../types/identifiers.js';
import type { AliasRecord } from '../types/repository-types.js';
import { jidDigits, jidLocalPart } from './jid.js';

export function aliasOf(
  memberId: MemberId,
  records: readonly AliasRecord[],
): string | undefined {
  const phone = jidLocalPart(memberId);
  return records.find((record) => {
    return record.phone === phone;
  })?.alias;
}

export function rankingLabel(
  memberId: MemberId,
  records: readonly AliasRecord[],
): string {
  return aliasOf(memberId, records) ?? jidDigits(memberId);
}
