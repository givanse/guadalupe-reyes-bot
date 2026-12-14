import { describe, expect, it } from 'vitest';
import { rankingCsv } from '../../src/domain/ranking-csv.js';
import type { MemberId, TimeZoneId } from '../../src/types/identifiers.js';
import type { RankingEntry } from '../../src/types/stats-types.js';

function entry(
  displayName: string,
  current: number,
  total: number,
): RankingEntry {
  return {
    member: {
      id: 'x@s.whatsapp.net' as MemberId,
      displayName,
      timeZone: 'UTC' as TimeZoneId,
    },
    label: displayName,
    current,
    longest: current + 1,
    total,
    submittedToday: false,
  };
}

const BOM = '\uFEFF';
const HEADER = 'posicion,nombre,racha,racha_maxima,total';

describe('rankingCsv', () => {
  it('writes a header and one row per member in ranking order', () => {
    expect(rankingCsv([entry('Ana', 3, 5), entry('Tía Lupe', 1, 2)])).toBe(
      `${BOM}${HEADER}\n1,Ana,3,4,5\n2,Tía Lupe,1,2,2\n`,
    );
  });

  it('writes only the header for an empty ranking', () => {
    expect(rankingCsv([])).toBe(`${BOM}${HEADER}\n`);
  });

  it('quotes names with commas, quotes and line breaks', () => {
    const csv = rankingCsv([
      entry('Pérez, Ana', 0, 0),
      entry('El "Rojo"', 0, 0),
      entry('Dos\nLíneas', 0, 0),
    ]);

    expect(csv).toContain('1,"Pérez, Ana",0,1,0\n');
    expect(csv).toContain('2,"El ""Rojo""",0,1,0\n');
    expect(csv).toContain('3,"Dos\nLíneas",0,1,0\n');
  });

  it.each(['=SUM(A1)', '+1', '-1', '@cmd'])(
    'neutralizes the spreadsheet formula in the name %s',
    (name) => {
      expect(rankingCsv([entry(name, 0, 0)])).toContain(`1,'${name},0,1,0\n`);
    },
  );
});
