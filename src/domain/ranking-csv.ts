import type { RankingEntry } from '../types/stats-types.js';

const HEADER = ['posicion', 'nombre', 'racha', 'racha_maxima', 'total'];
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;
const UTF8_BOM = '\uFEFF';

function csvField(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function rankingCsv(entries: readonly RankingEntry[]): string {
  const rows = entries.map((entry, index) => {
    return [
      String(index + 1),
      csvField(entry.member.displayName),
      String(entry.current),
      String(entry.longest),
      String(entry.total),
    ].join(',');
  });
  return `${UTF8_BOM}${[HEADER.join(','), ...rows].join('\n')}\n`;
}
