/**
 * The store's fruit stock (replaces the "Stock Monitoring" sheet and the shop's whiteboard): every movement is one
 * storeMoves document, and the day's board (AWAL, MASUK, Kendor, LAKU, PROMO, K/P, Reject, AKHIR) is worked out from
 * them. Shared by the webapp and the WhatsApp bot (TOKO messages).
 *
 *   AWAL     what was there when the day began: the last count before it, plus everything since
 *   masuk    delivered (from the farm, Puri or a supplier)            +
 *   kendor   half-ripe fruit put out once ripe                        +
 *   laku     sold                                                     −
 *   promo    given away (free for customers, IG/TikTok content)       −
 *   produksi opened for Kupas 400 g / Paste 250 g (K/P)               −
 *   reject   thrown out or sent back                                  −
 *   pindah   moved from Rumah Puri to the shop                        − at Puri, + at the shop
 *   opname   a count: the balance is this, whatever was recorded before (the difference is shown)
 *   AKHIR    what's left at the end of the day
 *
 * Fruit is counted in butir (pieces), frozen and desserts in packs.
 */

export const STORE_LOCS = ['toko', 'puri'] as const;
export type StoreLoc = (typeof STORE_LOCS)[number];

export const STORE_CATS = ['fresh', 'frozen', 'dessert'] as const;
export type StoreCat = (typeof STORE_CATS)[number];

/** What each category holds, in the sheet's order (BT = Blackthorn/Ochee, MSM = Masmuar, MTH = Matahari, MTG = Montong, PLG = Pelangi). */
export const STORE_ITEMS: Record<StoreCat, string[]> = {
  fresh: ['MK', 'BT', 'BW', 'MSM', 'ST', 'MTH', 'MTG', 'PLG'],
  frozen: ['MK', 'BT', 'BW', 'MSM', 'ST', 'MTH', 'PLG'],
  dessert: ['Mochi', 'Kopi', 'Mini', 'Choco', 'Regal'],
};

export const STORE_KINDS = ['masuk', 'kendor', 'laku', 'promo', 'produksi', 'reject', 'pindah', 'opname'] as const;
export type StoreKind = (typeof STORE_KINDS)[number];
/** The board's flow columns, in the sheet's order. */
export const STORE_FLOWS: StoreKind[] = ['masuk', 'kendor', 'laku', 'promo', 'produksi', 'reject'];
const SIGN: Record<StoreKind, number> = { masuk: 1, kendor: 1, laku: -1, promo: -1, produksi: -1, reject: -1, pindah: 0, opname: 0 };

/** Daily sellable minimum (the sheet's "Target Sellable QTY" baseline), fresh fruit at the shop. */
export const STORE_TARGET: Record<string, number> = { MK: 5, BT: 5, BW: 3 };

export interface StoreMove {
  id: string;
  /** Day it happened (YYYY-MM-DD, WIB). */
  date: string;
  kind: StoreKind;
  cat: StoreCat;
  item: string;
  qty: number;
  /** Where (pindah: where it went from, always Puri → shop). */
  loc: StoreLoc;
  note?: string;
  source?: 'whatsapp' | 'web' | 'import';
  workerPhone?: string;
  by?: string;
  /** The delivery it came from or was rejected out of (storeDeliveries). */
  deliveryId?: string;
  /** ISO time it was saved; orders a day's moves (a count before the day's sales counts first). */
  at?: string;
}

export const storeKey = (loc: StoreLoc, cat: StoreCat, item: string) => `${loc}/${cat}/${item}`;
const order = (a: StoreMove, b: StoreMove) => a.date.localeCompare(b.date) || String(a.at || '').localeCompare(String(b.at || ''));

/** The effect of one move on each place it touches. */
function effects(m: StoreMove): Array<[string, number]> {
  if (m.kind === 'pindah') return [[storeKey('puri', m.cat, m.item), -m.qty], [storeKey('toko', m.cat, m.item), m.qty]];
  return [[storeKey(m.loc, m.cat, m.item), SIGN[m.kind] * m.qty]];
}

export interface BoardRow {
  loc: StoreLoc;
  cat: StoreCat;
  item: string;
  awal: number;
  flows: Record<StoreKind, number>;
  /** Counted minus expected, for each count that day (negative: fruit missing). */
  diff: number;
  counted: boolean;
  akhir: number;
}

const zero = (): Record<StoreKind, number> => ({ masuk: 0, kendor: 0, laku: 0, promo: 0, produksi: 0, reject: 0, pindah: 0, opname: 0 });

/**
 * One day's board for every place, category and item: the balance when the day began, each flow, what counts
 * changed, and the balance at the end. pindah shows as masuk at the shop and as its own column at Puri.
 */
export function storeBoard(moves: StoreMove[], date: string): Map<string, BoardRow> {
  const bal = new Map<string, number>();
  const rows = new Map<string, BoardRow>();
  const flowed = new Set<string>();
  // Places with any record before: a first-ever count sets the stock, it isn't a difference.
  const known = new Set<string>();
  const row = (k: string): BoardRow => {
    let r = rows.get(k);
    if (!r) {
      const [loc, cat, item] = k.split('/') as [StoreLoc, StoreCat, string];
      r = { loc, cat, item, awal: bal.get(k) || 0, flows: zero(), diff: 0, counted: false, akhir: 0 };
      rows.set(k, r);
    }
    return r;
  };
  for (const m of [...moves].sort(order)) {
    if (m.date > date) break;
    const today = m.date === date;
    if (m.kind === 'opname') {
      const k = storeKey(m.loc, m.cat, m.item);
      if (today) {
        const r = row(k);
        if (known.has(k)) r.diff += m.qty - (bal.get(k) || 0);
        r.counted = true;
        // A count before the day's first movement is that day's AWAL, as the sheet does it.
        if (!flowed.has(k)) r.awal = m.qty;
      }
      bal.set(k, m.qty);
      known.add(k);
      continue;
    }
    for (const [k, d] of effects(m)) {
      known.add(k);
      if (today) {
        const r = row(k);
        if (m.kind === 'pindah') r.flows[k.startsWith('toko/') ? 'masuk' : 'pindah'] += m.qty;
        else r.flows[m.kind] += m.qty;
        flowed.add(k);
      }
      bal.set(k, (bal.get(k) || 0) + d);
    }
  }
  // Places with stock but no move today still belong on the board.
  for (const [k, b] of bal) if (b && !rows.has(k)) row(k);
  for (const [k, r] of rows) r.akhir = bal.get(k) || 0;
  return rows;
}

/** Each place's balance now (after every move). */
export function storeBalances(moves: StoreMove[]): Map<string, number> {
  const bal = new Map<string, number>();
  for (const m of [...moves].sort(order)) {
    if (m.kind === 'opname') bal.set(storeKey(m.loc, m.cat, m.item), m.qty);
    else for (const [k, d] of effects(m)) bal.set(k, (bal.get(k) || 0) + d);
  }
  return bal;
}

// ---------- WhatsApp: TOKO messages ----------

const KIND_WORDS: Array<[RegExp, StoreKind]> = [
  [/^(laku|jual|terjual|sales?)$/i, 'laku'],
  [/^(masuk|datang|terima)$/i, 'masuk'],
  [/^(kendor|unripe|matang)$/i, 'kendor'],
  [/^(promo|free|gratis|konten|ig|tt)$/i, 'promo'],
  [/^(produksi|kp|k\/p|kupas|paste)$/i, 'produksi'],
  [/^(reject|gagal|busuk|buang|retur)$/i, 'reject'],
  [/^(pindah|ambil)$/i, 'pindah'],
  [/^(opname|stok|stock|sisa|hitung)$/i, 'opname'],
];
const CAT_WORDS: Array<[RegExp, StoreCat]> = [
  [/^(fresh|segar|utuh)$/i, 'fresh'],
  [/^(frozen|beku)$/i, 'frozen'],
  [/^(dessert|desserts|kue)$/i, 'dessert'],
];
/** Other names staff write for an item (the farm's OC is the shop's BT). */
export const ITEM_ALIASES: Record<string, string> = {
  OC: 'BT', OCHEE: 'BT', BLACKTHORN: 'BT', MUSANGKING: 'MK', BAWOR: 'BW', MASMUAR: 'MSM', MM: 'MSM', TEMBAGA: 'ST', MATAHARI: 'MTH', MH: 'MTH', MONTONG: 'MTG', MT: 'MTG', PELANGI: 'PLG', PL: 'PLG',
  CAKE: 'Regal', REGAL: 'Regal', MOCHI: 'Mochi', KOPI: 'Kopi', COFFEE: 'Kopi', MINI: 'Mini', CHOCO: 'Choco', COKLAT: 'Choco',
};

export interface StoreLine {
  kind: StoreKind;
  cat: StoreCat;
  loc: StoreLoc;
  item: string;
  qty: number;
}

export interface StoreParse {
  lines: StoreLine[];
  /** Words that could not be read (shown back to the sender). */
  unread: string[];
}

export function itemOf(word: string, cat: StoreCat = 'fresh'): string | undefined {
  const w = word.toUpperCase();
  const all = STORE_ITEMS[cat];
  const hit = all.find((i) => i.toUpperCase() === w) || (ITEM_ALIASES[w] && all.find((i) => i === ITEM_ALIASES[w]));
  return hit;
}

/**
 * A TOKO message: "TOKO LAKU MK 3 BT 2", one or more lines, each starting with what happened (LAKU, MASUK, KENDOR,
 * PROMO, PRODUKSI, REJECT, PINDAH, OPNAME), optionally FROZEN/DESSERT and PURI, then items with counts ("MK 3",
 * "MK3", "3 MK"). A line without a word keeps the one before. Returns null when the message isn't a TOKO message.
 */
export function parseStoreText(text: string): StoreParse | null {
  const t = String(text || '').trim();
  const m = t.match(/^toko\b[:\s]*([\s\S]*)$/i);
  if (!m) return null;
  const out: StoreParse = { lines: [], unread: [] };
  let kind: StoreKind | undefined;
  for (const rawLine of m[1].split(/\n+/)) {
    let cat: StoreCat = 'fresh';
    let loc: StoreLoc = 'toko';
    const tokens = rawLine
      .replace(/[,;:=]+/g, ' ')
      .replace(/([a-z])(\d)/gi, '$1 $2')
      .replace(/(\d)([a-z])/gi, '$1 $2')
      .split(/\s+/)
      .filter(Boolean)
      .filter((w) => !/^(butir|bh|buah|pcs|pack|pak|box)$/i.test(w));
    let pendingQty: number | undefined;
    let pendingItem: string | undefined;
    for (const w of tokens) {
      const k = KIND_WORDS.find(([re]) => re.test(w))?.[1];
      if (k) {
        kind = k;
        continue;
      }
      const c = CAT_WORDS.find(([re]) => re.test(w))?.[1];
      if (c) {
        cat = c;
        continue;
      }
      if (/^puri$/i.test(w)) {
        loc = 'puri';
        continue;
      }
      if (/^(di|ke|dari|toko)$/i.test(w)) continue;
      if (/^\d+([.,]\d+)?$/.test(w)) {
        const n = Number(w.replace(',', '.'));
        if (pendingItem && kind) {
          out.lines.push({ kind, cat, loc, item: pendingItem, qty: n });
          pendingItem = undefined;
        } else pendingQty = n;
        continue;
      }
      const item = itemOf(w, cat);
      if (item) {
        if (pendingQty !== undefined && kind) {
          out.lines.push({ kind, cat, loc, item, qty: pendingQty });
          pendingQty = undefined;
        } else pendingItem = item;
        continue;
      }
      out.unread.push(w);
    }
    if (pendingItem) out.unread.push(`${pendingItem} (berapa?)`);
  }
  return out;
}
