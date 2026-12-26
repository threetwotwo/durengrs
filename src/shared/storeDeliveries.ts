/**
 * Deliveries to the shop (replaces the weights and rejects of the "PO & AP" sheet; no prices or payments here):
 * one storeDeliveries document per delivery, from our farm (Kebun AVINA: each fruit's code, tree and weight from the
 * Laporan PANEN) or from a supplier (each fruit's weight, or a count and total). A delivery adds its fruit to the
 * shop's stock (storeMoves "masuk"). A fruit that turns out bad: our farm's goes to Buah gagal (fruitFeedback, the
 * tree's quality), a supplier's is a reject on its delivery, to claim from the supplier.
 */
import { ITEM_ALIASES, STORE_ITEMS, itemOf } from './storeStock';

export interface DeliveryLine {
  item: string;
  /** The supplier's grade as written (AA, A+, A, B, C, U), or "". */
  grade: string;
  count: number;
  totalKg: number;
  /** Each fruit's weight, when known. */
  weightsKg?: number[];
  /** Our farm's fruit: each fruit's key (harvestId/place), code and tree, in the order of weightsKg. */
  fruitKeys?: string[];
  codes?: string[];
  trees?: string[];
  note?: string;
}

export interface DeliveryReject {
  line: number;
  /** The fruit's place in the line, when known. */
  i?: number;
  weightKg?: number;
  /** Several rejects written as one total (the sheet's "4.9 kg, 1 fruit"). */
  count?: number;
  reasons: string[];
  note?: string;
  at?: string;
  by?: string;
}

export interface StoreDelivery {
  id: string;
  date: string;
  from: 'kebun' | 'pemasok';
  supplier: string;
  lines: DeliveryLine[];
  rejects?: DeliveryReject[];
  /** Supplier rejects: still to claim, claimed (deducted or returned), or nothing to claim. */
  claim?: 'pending' | 'claimed' | 'none';
  note?: string;
  source?: 'whatsapp' | 'web' | 'import';
  workerPhone?: string;
  by?: string;
  at?: string;
}

export const FARM_NAME = 'Kebun AVINA';
const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/** The shop's item for a farm variety code (the farm's OC is the shop's BT; ST_LOKAL counts as ST). */
export function farmItem(variant: string | undefined): string {
  const v = String(variant || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (v === 'OC') return 'BT';
  if (v.startsWith('ST')) return 'ST';
  return itemOf(v) || ITEM_ALIASES[v] || v || '?';
}

/** A sheet or message SKU ("MK A+", "BT AA", "Bawor", "ST Lokal", "MK  rdy") as item, grade and the rest. */
export function parseSku(sku: string): { item: string; grade: string; note: string } {
  const words = String(sku || '').trim().split(/\s+/).filter(Boolean);
  const item = words.length ? itemOf(words[0]) || farmItem(words[0]) : '?';
  const rest = words.slice(1);
  const g = rest.find((w) => /^(AA|A\+|A|AB|B|C|U)$/i.test(w));
  return { item, grade: g ? g.toUpperCase() : '', note: rest.filter((w) => w !== g).join(' ') };
}

/** A line from weights: count, total and the weights. Grams (over 100) are read as grams. */
export function lineFromWeights(item: string, grade: string, weights: number[]): DeliveryLine {
  const kg = weights.map((w) => round(w > 100 ? w / 1000 : w));
  return { item, grade, count: kg.length, totalKg: round(kg.reduce((a, b) => a + b, 0), 2), weightsKg: kg };
}

export interface DeliveryParse {
  supplier: string;
  lines: DeliveryLine[];
  unread: string[];
}

/**
 * TOKO KIRIMAN, on WhatsApp: the supplier, then one line per variety with each fruit's weight, or a count and total:
 *   TOKO KIRIMAN Suhar Kemranjen
 *   BW 3.2 3.5 2.8 4.1
 *   MK A 2.4 2.1
 *   BT 12 butir 41.2 kg
 * The supplier is everything before the first variety; a line's grade comes right after its variety.
 */
export function parseDeliveryText(text: string): DeliveryParse | null {
  const m = String(text || '').trim().match(/^toko\s+(kiriman|terima)\b[:\s]*([\s\S]*)$/i);
  if (!m) return null;
  const out: DeliveryParse = { supplier: '', lines: [], unread: [] };
  const supplierWords: string[] = [];
  let cur: { item: string; grade: string; weights: number[]; count?: number; total?: number } | null = null;
  const close = () => {
    if (!cur) return;
    if (cur.weights.length && cur.count === undefined && cur.total === undefined) out.lines.push(lineFromWeights(cur.item, cur.grade, cur.weights));
    else if (cur.count !== undefined || cur.total !== undefined || cur.weights.length) {
      const count = cur.count ?? cur.weights.length;
      const total = cur.total ?? cur.weights.reduce((a, b) => a + b, 0);
      out.lines.push({ item: cur.item, grade: cur.grade, count, totalKg: round(total, 2) });
    } else out.unread.push(`${cur.item} (berat?)`);
    cur = null;
  };
  const tokens = m[2]
    .replace(/,(?=\d)/g, '.')
    .replace(/[;:=]+/g, ' ')
    .replace(/\n/g, ' \n ')
    .split(/[ \t,]+/)
    .filter(Boolean);
  for (let k = 0; k < tokens.length; k++) {
    const w = tokens[k];
    if (w === '\n') continue;
    const item = itemOf(w);
    if (item && !(cur && !cur.weights.length && cur.count === undefined && /^(A|B|C|U|AA)$/i.test(w))) {
      close();
      cur = { item, grade: '', weights: [] };
      continue;
    }
    if (!cur) {
      if (out.lines.length === 0) supplierWords.push(w);
      else out.unread.push(w);
      continue;
    }
    if (!cur.weights.length && cur.count === undefined && /^(AA|A\+|A|AB|B|C|U)$/i.test(w)) {
      cur.grade = w.toUpperCase();
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(w)) {
      const n = Number(w);
      const next = (tokens[k + 1] || '').toLowerCase();
      if (/^(butir|bh|buah|pcs)$/.test(next)) {
        cur.count = n;
        k++;
      } else if (/^kg$/.test(next)) {
        cur.total = n;
        k++;
      } else cur.weights.push(n > 100 ? n / 1000 : n);
      continue;
    }
    if (/^(kg|butir|bh|buah|pcs)$/i.test(w)) continue;
    out.unread.push(w);
  }
  close();
  out.supplier = supplierWords.join(' ').trim();
  return out;
}

export interface DeliveryTotals {
  count: number;
  kg: number;
  rejected: number;
  rejectedKg: number;
}

/** A delivery's fruit and rejects (our farm's rejects: the fruit keys reported on Buah gagal). */
export function deliveryTotals(d: Pick<StoreDelivery, 'lines' | 'rejects'>, failedKeys?: Set<string>): DeliveryTotals {
  let count = 0;
  let kg = 0;
  let rejected = 0;
  let rejectedKg = 0;
  d.lines.forEach((l) => {
    count += l.count;
    kg += l.totalKg;
    l.fruitKeys?.forEach((k, i) => {
      if (failedKeys?.has(k)) {
        rejected++;
        rejectedKg += l.weightsKg?.[i] || 0;
      }
    });
  });
  for (const r of d.rejects || []) {
    rejected += r.count || 1;
    rejectedKg += r.weightKg || 0;
  }
  return { count, kg: round(kg, 2), rejected, rejectedKg: round(rejectedKg, 2) };
}

export interface SupplierRow extends DeliveryTotals {
  supplier: string;
  deliveries: number;
  /** Deliveries with rejects still to claim. */
  pending: number;
  last: string;
  rate?: number;
}

/** Per supplier (our farm too): deliveries, fruit, kg, rejects, the reject rate, and claims still open. */
export function supplierSummary(deliveries: StoreDelivery[], failedKeys?: Set<string>): SupplierRow[] {
  const m = new Map<string, SupplierRow>();
  for (const d of deliveries) {
    const name = d.from === 'kebun' ? FARM_NAME : supplierName(d.supplier);
    const r = m.get(name) || { supplier: name, deliveries: 0, count: 0, kg: 0, rejected: 0, rejectedKg: 0, pending: 0, last: '' };
    const t = deliveryTotals(d, failedKeys);
    r.deliveries++;
    r.count += t.count;
    r.kg = round(r.kg + t.kg, 2);
    r.rejected += t.rejected;
    r.rejectedKg = round(r.rejectedKg + t.rejectedKg, 2);
    if (d.from === 'pemasok' && t.rejected && d.claim !== 'claimed' && d.claim !== 'none') r.pending++;
    if (d.date > r.last) r.last = d.date;
    m.set(name, r);
  }
  return [...m.values()].map((r) => ({ ...r, rate: r.count ? r.rejected / r.count : undefined })).sort((a, b) => b.last.localeCompare(a.last) || a.supplier.localeCompare(b.supplier));
}

/** "Suhar, Kemranjen" and "suhar" are one supplier: the name before the comma, in title case. */
export function supplierName(s: string): string {
  const n = String(s || '').split(',')[0].trim().replace(/\s+/g, ' ');
  return n ? n.replace(/\b\w/g, (c) => c.toUpperCase()) : '?';
}

export const DELIVERY_ITEMS = STORE_ITEMS.fresh;
