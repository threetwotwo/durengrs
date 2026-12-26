import { type DeliveryLine, type DeliveryReject, FARM_NAME, farmItem, parseSku } from '../shared/storeDeliveries';
import { serialDate } from './storeImport';

/**
 * The "PO & AP" tab of the Inventory Plan sheet as deliveries: date, supplier, and per SKU each fruit's weight (the
 * sheet keeps them as "=1.9+2.1+…") and the rejects (column R, the same way). Prices, payments, bank details and the
 * notes (which carry payments) are never read. Runs in the browser on the file the owner picks.
 */
export interface ImportDelivery {
  date: string;
  from: 'kebun' | 'pemasok';
  supplier: string;
  lines: DeliveryLine[];
  rejects: DeliveryReject[];
  note?: string;
  source: 'import';
  /** Row in the sheet (for the preview). */
  row: number;
}

type Cell = { v?: unknown; f?: string } | undefined;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** The numbers a cell adds up ("1.9+2.1+1.6"), or its single value; "=M43" (all of them) gives the row's M. */
export function cellWeights(c: Cell, row: (col: string) => Cell): number[] {
  if (!c) return [];
  const f = String(c.f || '').replace(/^=/, '').replace(/\s+/g, '');
  // A weight over 100 was typed in grams ("=2430").
  const kg = (n: number) => round(n > 100 ? n / 1000 : n);
  if (f && /^[\d.+]+$/.test(f)) return f.split('+').filter(Boolean).map(Number).filter((n) => n > 0).map(kg);
  const ref = f.match(/^([A-Z]+)\d+$/);
  if (ref) return cellWeights(row(ref[1]), row);
  return typeof c.v === 'number' && c.v > 0 ? [kg(c.v)] : [];
}

export function deliveriesFromPoSheet(cell: (addr: string) => Cell, until: string): ImportDelivery[] {
  const out: ImportDelivery[] = [];
  let cur: ImportDelivery | null = null;
  let blank = 0;
  for (let r = 4; r < 2000 && blank < 30; r++) {
    const at = (col: string) => cell(`${col}${r}`);
    const b = at('B')?.v;
    const sku = String(at('K')?.v ?? '').trim();
    const hasReject = at('R') !== undefined;
    if (b === undefined && !sku && !hasReject) {
      blank++;
      continue;
    }
    blank = 0;
    if (typeof b === 'number') {
      const date = serialDate(b);
      if (date > until) break;
      const who = String(at('E')?.v ?? '').trim();
      const farm = /^avina\b/i.test(who);
      cur = { date, from: farm ? 'kebun' : 'pemasok', supplier: farm ? FARM_NAME : who, lines: [], rejects: [], source: 'import', row: r, ...(farm && /\(.*\)/.test(who) ? { note: `Panen ${who.match(/\((.*)\)/)![1]}` } : {}) };
      out.push(cur);
    }
    if (!cur) continue;
    const weights = cellWeights(at('M'), at);
    const rejects = cellWeights(at('R'), at);
    if (sku) {
      const { item, grade, note } = parseSku(sku);
      const n = typeof at('L')?.v === 'number' ? (at('L')!.v as number) : 0;
      // One number for several fruit is their total (the sheet's first rows: 12 fruit, 41.2 kg).
      const line: DeliveryLine =
        weights.length > 1 || (weights.length === 1 && n <= 1)
          ? { item: farmItem(item), grade, count: weights.length, totalKg: round(weights.reduce((a, x) => a + x, 0)), weightsKg: weights }
          : { item: farmItem(item), grade, count: n || (weights.length ? 1 : 0), totalKg: weights[0] || 0 };
      if (note) line.note = note;
      if (line.count) cur.lines.push(line);
      else continue;
    }
    if (rejects.length && cur.lines.length) {
      const li = cur.lines.length - 1;
      const line = cur.lines[li];
      const used = new Set<number>();
      const countCell = at('T')?.v;
      if (!line.weightsKg && rejects.length === 1 && typeof countCell === 'number' && countCell > 1) {
        cur.rejects.push({ line: li, count: countCell, weightKg: rejects[0], reasons: [] });
        continue;
      }
      for (const w of rejects) {
        const i = line.weightsKg ? line.weightsKg.findIndex((x, k) => !used.has(k) && Math.abs(x - w) < 0.0005) : -1;
        if (i >= 0) {
          used.add(i);
          cur.rejects.push({ line: li, i, weightKg: w, reasons: [] });
        } else cur.rejects.push({ line: li, weightKg: w, reasons: [] });
      }
    }
  }
  return out.filter((d) => d.lines.length);
}

export interface FarmFruit {
  key: string;
  treeId: string;
  code?: string;
  date: string;
  weightG: number;
  item: string;
  variety?: string;
}

export interface FarmMatch {
  delivery: number;
  line: number;
  i: number;
  fruit: FarmFruit;
}

/**
 * Our farm's delivered fruit back to its Laporan PANEN record by weight: the same variety, picked up to six days
 * before the delivery, within 5 g, and the only such fruit (a weight that fits two fruits is left unmatched).
 */
export function matchFarmFruit(deliveries: Pick<ImportDelivery, 'date' | 'from' | 'lines'>[], fruits: FarmFruit[], addDays: (d: string, n: number) => string): FarmMatch[] {
  const used = new Set<string>();
  const out: FarmMatch[] = [];
  deliveries.forEach((d, di) => {
    if (d.from !== 'kebun') return;
    const from = addDays(d.date, -6);
    d.lines.forEach((l, li) =>
      (l.weightsKg || []).forEach((w, i) => {
        const hits = fruits.filter((f) => !used.has(f.key) && f.item === l.item && f.date >= from && f.date <= d.date && Math.abs(f.weightG - w * 1000) <= 5);
        if (hits.length !== 1) return;
        used.add(hits[0].key);
        out.push({ delivery: di, line: li, i, fruit: hits[0] });
      })
    );
  });
  return out;
}
