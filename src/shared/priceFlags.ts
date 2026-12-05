/**
 * Doubts about a vendor's price, for market prices (bot/lib/prices.js flags each price as it is saved; the webapp's
 * Harga pasar page shows them to check). A flagged price is kept out of the market price and the suggestion until
 * the pricing staff check it (as normal, promo, bulk, or misread):
 *   vendorMove   15% or more away from what this vendor usually asks for it (their median of the last 8 weeks)
 *   fixedVendor  a vendor marked as fixed-price (marketVendors/{key}.fixed) changed it by 2% or more
 *   orderFlip    cheaper than a variety from the same message that is usually 5% or more cheaper than it
 * Only regular prices (and a promo by its list price) are checked: promo, bulk and pre-order prices are offers, shown
 * but never counted.
 */

export interface FlagPrice {
  id?: string;
  date: string;
  vendor?: string;
  vendorPhone?: string;
  variety?: string;
  varietyCode?: string;
  category?: string;
  form?: string;
  origin?: string;
  condition?: string;
  grade?: string;
  unit: string;
  price: number;
  pricePerKg?: number;
  fruitKg?: number;
  priceType?: string;
  listPrice?: number;
  flag?: { reasons: PriceFlagReason[] };
  checked?: unknown;
}

export interface PriceFlagReason {
  code: 'vendorMove' | 'fixedVendor' | 'orderFlip';
  /** vendorMove, fixedVendor: the change in % from the usual price (rounded). */
  pct?: number;
  /** The vendor's usual price per kg. */
  usual?: number;
  /** orderFlip: the variety it fell under, as named. */
  below?: string;
}

export const MOVE_PCT = 15;
export const FIXED_PCT = 2;
export const FLIP_PCT = 5;
export const HISTORY_DAYS = 56;

/** "Durée PIK" -> "dureepik": a vendor's name as a key (lower case, no accents, letters and digits only). */
export const vendorKey = (name?: string) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const normVariety = (x?: string) => String(x || '').toLowerCase().replace(/^durian\s+/, '').replace(/[^a-z0-9]/g, '');
const local = (p: FlagPrice) => !p.origin || /^lokal|^local|^indonesia/i.test(p.origin);

/** Per kg when it can be worked out: the price per kg, or a per-fruit or per-pack price over its weight. */
function perKg(p: FlagPrice): number | undefined {
  if (p.pricePerKg) return p.pricePerKg;
  if (p.unit === 'kg') return p.price;
  return undefined;
}

/** The price as it counts: regular as it is, a promo by its list price; undefined for offers (bulk, PO, a promo with no list price). */
export function regularPerKg(p: FlagPrice): number | undefined {
  const type = p.priceType || 'regular';
  const v = perKg(p);
  if (!v) return undefined;
  if (type === 'regular') return v;
  if (type === 'promo' && p.listPrice && p.listPrice > p.price) return Math.round((v * p.listPrice) / p.price);
  return undefined;
}

const who = (p: FlagPrice) => vendorKey(p.vendor) || String(p.vendorPhone || '');
const productKey = (p: FlagPrice) =>
  [who(p), p.varietyCode || normVariety(p.variety), p.form || 'utuh', local(p) ? '' : normVariety(p.origin), p.condition || '', String(p.grade || '').toLowerCase()].join('|');
const varietyOf = (p: FlagPrice) => p.varietyCode || normVariety(p.variety);

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A counted price from the history: regular (or a promo's list price), not still waiting to be checked. */
const counted = (h: FlagPrice) => !(h.flag?.reasons?.length && !h.checked) && regularPerKg(h) !== undefined;

/**
 * The doubts about a new price `p`: `history` is the prices saved before (any vendor, the last 8 weeks or more),
 * `batch` the other prices read from the same message, `fixed` the keys of vendors marked fixed-price.
 */
export function priceFlags(p: FlagPrice, history: FlagPrice[], batch: FlagPrice[] = [], fixed: Set<string> = new Set()): PriceFlagReason[] {
  if (p.category === 'olahan') return [];
  const v = regularPerKg(p);
  if (!v) return [];
  const out: PriceFlagReason[] = [];
  const since = addDaysIso(p.date, -HISTORY_DAYS);
  const recent = history.filter((h) => h.date >= since && h.date <= p.date && (!p.id || h.id !== p.id) && h !== p && h.category !== 'olahan' && counted(h));
  // This vendor's usual price for this product.
  const own = recent.filter((h) => productKey(h) === productKey(p)).map((h) => regularPerKg(h)!);
  if (own.length) {
    const usual = median(own);
    const pct = Math.round((v / usual - 1) * 100);
    if (fixed.has(vendorKey(p.vendor)) && Math.abs(pct) >= FIXED_PCT) out.push({ code: 'fixedVendor', pct, usual: Math.round(usual) });
    else if (Math.abs(pct) >= MOVE_PCT) out.push({ code: 'vendorMove', pct, usual: Math.round(usual) });
  }
  // Cheaper than a variety from the same message that the market usually prices well below it.
  const mine = varietyOf(p);
  if (mine && local(p) && !p.condition) {
    const marketOf = (variety: string) => {
      const xs = recent.filter((h) => varietyOf(h) === variety && (h.form || 'utuh') === (p.form || 'utuh') && local(h) && !h.condition).map((h) => regularPerKg(h)!);
      return xs.length >= 2 ? median(xs) : undefined;
    };
    const usualMine = marketOf(mine);
    if (usualMine)
      for (const o of batch) {
        if (o === p || varietyOf(o) === mine || (o.form || 'utuh') !== (p.form || 'utuh') || !local(o) || o.condition || who(o) !== who(p)) continue;
        const vo = regularPerKg(o);
        const usualOther = marketOf(varietyOf(o));
        if (vo && usualOther && usualMine >= usualOther * (1 + FLIP_PCT / 100) && v < vo) {
          out.push({ code: 'orderFlip', below: o.variety || varietyOf(o) });
          break;
        }
      }
  }
  return out;
}

function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
