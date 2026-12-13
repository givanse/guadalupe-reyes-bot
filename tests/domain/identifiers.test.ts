import { describe, expect, it } from 'vitest';
import {
  asGroupId,
  asMemberId,
  asMessageId,
  parseLocalDate,
  parseTimeZoneId,
} from '../../src/domain/identifiers.js';

describe('id casts', () => {
  it('keep the given string unchanged', () => {
    expect(asMemberId('5215512345678@s.whatsapp.net')).toBe(
      '5215512345678@s.whatsapp.net',
    );
    expect(asGroupId('120363000000000000@g.us')).toBe(
      '120363000000000000@g.us',
    );
    expect(asMessageId('3EB0ABCDEF')).toBe('3EB0ABCDEF');
  });
});

describe('parseLocalDate', () => {
  it.each(['2026-12-12', '2024-02-29', '2027-01-06', '0001-01-01'])(
    'accepts the real calendar date %s',
    (value) => {
      expect(parseLocalDate(value)).toBe(value);
    },
  );

  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-12-00',
    '2026-1-05',
    '26-12-12',
    '2026/12/12',
    '2026-12-12T00:00:00Z',
    ' 2026-12-12',
    '',
  ])('rejects %j', (value) => {
    expect(parseLocalDate(value)).toBeNull();
  });
});

describe('parseTimeZoneId', () => {
  it.each(['UTC', 'America/Mexico_City', 'Europe/Madrid', 'Asia/Dubai'])(
    'accepts %s and returns it unchanged',
    (value) => {
      expect(parseTimeZoneId(value)).toBe(value);
    },
  );

  it.each(['Mars/Olympus_Mons', 'America/Nowhere', '', ' UTC', 'not a zone'])(
    'rejects %j',
    (value) => {
      expect(parseTimeZoneId(value)).toBeNull();
    },
  );
});
