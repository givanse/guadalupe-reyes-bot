import { describe, expect, it } from 'vitest';
import { aliasesOf, rankingLabel } from '../../src/domain/member-label.js';
import type { MemberId } from '../../src/types/identifiers.js';
import type { AliasRecord } from '../../src/types/repository-types.js';

const ANA = '5215511111111@s.whatsapp.net' as MemberId;
const RECORDS: AliasRecord[] = [
  { alias: 'fox', phone: '5215511111111' },
  { alias: 'givanse', phone: '5215522222222' },
  { alias: 'red fox', phone: '5215511111111' },
];

describe('rankingLabel', () => {
  it('uses the first alias of the member', () => {
    expect(rankingLabel(ANA, RECORDS)).toBe('fox');
  });

  it('falls back to the phone number when no alias is set', () => {
    expect(rankingLabel(ANA, [])).toBe('5215511111111');
    expect(rankingLabel(ANA, [RECORDS[1] as AliasRecord])).toBe(
      '5215511111111',
    );
  });
});

describe('aliasesOf', () => {
  it('lists every alias that points at the member phone', () => {
    expect(aliasesOf(ANA, RECORDS)).toEqual(['fox', 'red fox']);
  });
});
