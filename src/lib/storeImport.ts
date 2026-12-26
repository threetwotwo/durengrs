import type { StoreCat, StoreKind, StoreLoc } from '../shared/storeStock';

/**
 * The "Stock Monitoring" tab of the Inventory Plan sheet as storeMoves: each day's AWAL as a count (opname) at the
 * start of the day, then its flows (MASUK, Kendor, SALES, PROMO, Produksi K/P, Reject), for fresh fruit (the shop and
 * Rumah Puri), frozen packs and desserts (IG/TT counted as promo). Runs in the browser on the file the owner picks,
 * so the sheet never leaves his device except as these counts, written to the farm's database.
 */
export interface ImportMove {
  date: string;
  kind: StoreKind;
  cat: StoreCat;
  item: string;
  qty: number;
  loc: StoreLoc;
  source: 'import';
  note: string;
  at: string;
}

const col = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const letters = (n: number): string => (n <= 0 ? '' : letters(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)));
const run = (start: string, items: string[]) => items.map((item, i) => [letters(col(start) + i), item] as const);

const FRESH = ['MK', 'BT', 'BW', 'MSM', 'ST'];
const FROZEN = ['MK', 'BT', 'BW', 'MSM', 'ST', 'MTH', 'PLG'];
const DESSERT = ['Mochi', 'Kopi', 'Mini', 'Choco', 'Regal'];
const SPEC: Array<[StoreKind, StoreCat, StoreLoc, ReturnType<typeof run>, string]> = [
  ['opname', 'fresh', 'toko', run('C', FRESH), '00'],
  ['opname', 'fresh', 'puri', run('H', ['MK', 'BT', 'BW']), '00'],
  ['masuk', 'fresh', 'toko', run('K', FRESH), '09'],
  ['kendor', 'fresh', 'toko', run('P', FRESH), '10'],
  ['laku', 'fresh', 'toko', run('U', FRESH), '12'],
  ['promo', 'fresh', 'toko', run('Z', FRESH), '13'],
  ['produksi', 'fresh', 'toko', run('AE', FRESH), '14'],
  ['reject', 'fresh', 'toko', run('AJ', FRESH), '15'],
  ['opname', 'frozen', 'toko', run('AX', FROZEN), '00'],
  ['masuk', 'frozen', 'toko', run('BE', FROZEN), '09'],
  ['laku', 'frozen', 'toko', run('BL', FROZEN), '12'],
  ['promo', 'frozen', 'toko', run('BS', FROZEN), '13'],
  ['opname', 'dessert', 'toko', run('CH', DESSERT), '00'],
  ['masuk', 'dessert', 'toko', run('CM', DESSERT), '09'],
  ['laku', 'dessert', 'toko', run('CR', DESSERT), '12'],
  ['promo', 'dessert', 'toko', run('CW', DESSERT), '13'],
];

/** A spreadsheet date serial (days since 30 Dec 1899) as YYYY-MM-DD. */
export const serialDate = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10);

/**
 * value(address) gives a cell's value as the sheet last calculated it (numbers; dates as serials or Dates). Rows from
 * 6 until the dates stop; a day is taken only when it has a count or a flow, and never after `until`.
 */
export function movesFromStockSheet(value: (addr: string) => unknown, until: string): ImportMove[] {
  const out: ImportMove[] = [];
  for (let r = 6; r < 400; r++) {
    const a = value(`A${r}`);
    const date = typeof a === 'number' ? serialDate(a) : a instanceof Date ? serialDate(a.getTime() / 86400000 + 25569) : undefined;
    if (!date) {
      if (r > 12) break;
      continue;
    }
    if (date > until) break;
    for (const [kind, cat, loc, cells, hh] of SPEC) {
      cells.forEach(([c, item], i) => {
        const q = value(`${c}${r}`);
        if (typeof q !== 'number' || !Number.isFinite(q) || q < 0) return;
        if (kind !== 'opname' && q === 0) return;
        out.push({ date, kind, cat, item, qty: q, loc, source: 'import', note: kind === 'promo' && cat === 'dessert' ? 'IG/TT (sheet)' : 'Stock Monitoring (sheet)', at: `${date}T${hh}:00:${String(i).padStart(2, '0')}.000+07:00` });
      });
    }
  }
  // A day with flows but no count before any count (the sheet's first days): its balances would start below zero.
  const firstCount = out.find((m) => m.kind === 'opname')?.date;
  return firstCount ? out.filter((m) => m.date >= firstCount) : out;
}
