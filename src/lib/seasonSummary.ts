import { type FruitFeedback, type FailReason, seasonStart, shelfDays } from '../shared/harvestWindow';
import { compareTreeIds } from '../shared/treeOrder';
import { type Grade, type TreeGrade, sampleTotal } from './grading';
import type { Harvest } from './fieldData';

/**
 * This season's harvest batch and store rejects, in one pure pass (no database): the Panen page's "Ringkasan musim
 * ini" and the Buah gagal page. A fruit is one item of a Laporan PANEN (a harvest without items counts its fruits and
 * kg, ungraded). Its grade is its tree's current grade (as on the fruits table); "sampled" fruits are the ones the
 * shop graded themselves. A reject is a fruitFeedback report: of a known fruit (fruitKey "harvestId/place") or of a
 * tree's fruit nobody could match (counted on the tree, its variety and block, and its pick week when known).
 */

export const GRADES: Grade[] = ['high', 'midhigh', 'mid', 'low', 'ungraded'];
export const SHELF_BINS = ['0-2', '3-4', '5-7', '8+'] as const;
export type ShelfBin = (typeof SHELF_BINS)[number];
export const shelfBin = (d: number): ShelfBin => (d <= 2 ? '0-2' : d <= 4 ? '3-4' : d <= 7 ? '5-7' : '8+');
/** A tree to watch: at least this many fruits and this fail rate, or the tree KPI's "QC again" rule. */
export const WATCH_MIN_FRUITS = 3;
export const WATCH_RATE = 0.2;

export interface Group {
  key: string;
  fruits: number;
  /** Fruits with a weight (for the average). */
  weighed: number;
  kg: number;
  trees: number;
  sampled: number;
  /** Sampled fruits the shop graded Low. */
  sampledLow: number;
  grades: Record<Grade, number>;
  failed: number;
  /** failed ÷ fruits; undefined with no fruits. */
  rate?: number;
}

export interface WeekGroup extends Group {
  /** Week number of the season (1 = the week of the first pick). */
  n: number;
  from: string;
  to: string;
  /** The days in it that had a harvest. */
  days: string[];
}

export interface TreeRow {
  treeId: string;
  variety?: string;
  block?: string;
  fruits: number;
  failed: number;
  rate?: number;
  recheck: boolean;
}

export interface SeasonSummary {
  since: string;
  through: string;
  total: Group;
  harvestDays: number;
  byVariety: Group[];
  byBlock: Group[];
  byWeek: WeekGroup[];
  reasons: Array<{ reason: FailReason; n: number }>;
  shelf: Array<{ bin: ShelfBin; n: number }>;
  /** Reports with a pick and an open date: average shelf days. */
  avgShelf?: number;
  /** Reports not matched to a picked fruit ("a fruit of A7"). */
  unmatched: number;
  /** The first store reject on record this season (rejects before it weren't recorded). */
  firstReport?: string;
  /** This season's reject reports, newest first. */
  reports: FruitFeedback[];
  watch: TreeRow[];
}

const DAY = 86400000;
const dayN = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

const empty = (key: string): Group & { treeSet: Set<string> } => ({
  key,
  fruits: 0,
  weighed: 0,
  kg: 0,
  trees: 0,
  sampled: 0,
  sampledLow: 0,
  grades: { high: 0, midhigh: 0, mid: 0, low: 0, ungraded: 0 },
  failed: 0,
  treeSet: new Set(),
});
type Acc = ReturnType<typeof empty>;
const done = <T extends Acc>(g: T): Omit<T, 'treeSet'> => {
  const { treeSet, ...rest } = g;
  return { ...rest, trees: treeSet.size, kg: Math.round(rest.kg * 10) / 10, rate: rest.fruits ? rest.failed / rest.fruits : undefined };
};

export interface SummaryInput {
  harvests: Harvest[];
  treeGrades: TreeGrade[];
  feedback: FruitFeedback[];
  /** Tree id → variety and block. */
  trees: Map<string, { variety?: string; block?: string }>;
  /** Tree id (upper case) → its current grade. */
  treeGrade: (treeId: string) => Grade | undefined;
  today: string;
  /** Only this block (the Panen page's filter). */
  block?: string;
}

export function seasonSummary({ harvests, treeGrades, feedback, trees, treeGrade, today, block }: SummaryInput): SeasonSummary {
  const all = harvests.filter((h) => h.date <= today);
  const since = all.length ? seasonStart(today, all.map((h) => h.date)) : today;
  // A season ends 60 days after its last pick: an empty "since" is today then.
  const season = all.filter((h) => h.date >= since && (!block || h.block === block));
  const startN = dayN(since);
  const weekOf = (d: string) => Math.floor((dayN(d) - startN) / 7) + 1;

  const sampled = new Map(treeGrades.map((g) => [g.id, sampleTotal(g).grade]));
  const harvestOf = new Map(season.map((h) => [h.id, h]));
  const info = (treeId?: string) => (treeId ? trees.get(treeId) || trees.get(treeId.toUpperCase()) : undefined);
  const varietyOf = (h: Harvest) => h.variant || info(h.treeId)?.variety || '—';

  const total = empty('all');
  const byVariety = new Map<string, Acc>();
  const byBlock = new Map<string, Acc>();
  const byWeek = new Map<number, Acc & { days: Set<string> }>();
  const byTree = new Map<string, TreeRow>();
  const get = <K, T>(m: Map<K, T>, k: K, make: () => T): T => {
    let g = m.get(k);
    if (!g) m.set(k, (g = make()));
    return g;
  };
  const week = (n: number) => get(byWeek, n, () => ({ ...empty(String(n)), days: new Set<string>() }));
  const tree = (id: string, variety?: string, blk?: string) =>
    get(byTree as unknown as Map<string, TreeRow & Acc>, id, () => ({ ...empty(id), treeId: id, variety, block: blk, recheck: false }) as TreeRow & Acc);

  for (const h of season) {
    const v = varietyOf(h);
    const groups: Acc[] = [total, get(byVariety, v, () => empty(v)), get(byBlock, h.block, () => empty(h.block))];
    const w = week(weekOf(h.date));
    w.days.add(h.date);
    groups.push(w);
    const tr = h.treeId ? tree(h.treeId, v, h.block) : undefined;
    const add = (weightG: number | undefined, grade: Grade, sample?: Grade) => {
      for (const g of groups) {
        g.fruits++;
        if (weightG && weightG > 0) {
          g.weighed++;
          g.kg += weightG / 1000;
        }
        g.grades[grade]++;
        if (sample && sample !== 'ungraded') {
          g.sampled++;
          if (sample === 'low') g.sampledLow++;
        }
        if (h.treeId) g.treeSet.add(h.treeId);
      }
      if (tr) tr.fruits++;
    };
    const tg = (h.treeId && treeGrade(h.treeId.toUpperCase())) || 'ungraded';
    if (h.items?.length) h.items.forEach((f, i) => add(f?.weightG, tg, sampled.get(`${h.id}-${i}`)));
    else {
      const n = Math.max(0, Math.round(h.fruits || 0));
      const each = n && h.weightKg ? (h.weightKg * 1000) / n : undefined;
      for (let i = 0; i < n; i++) add(each, tg);
    }
  }

  // Store rejects this season: of a fruit picked this season, or (no fruit matched) opened this season.
  const reports: FruitFeedback[] = [];
  let unmatched = 0;
  const reasons = new Map<FailReason, number>();
  const shelf = new Map<ShelfBin, number>();
  let shelfSum = 0;
  let shelfN = 0;
  for (const fb of feedback) {
    const h = fb.fruitKey ? harvestOf.get(fb.fruitKey.split('/')[0]) : undefined;
    const t = info(fb.treeId);
    const blk = h?.block || t?.block;
    if (block && blk !== block) continue;
    if (!h) {
      const when = fb.pickDate || fb.openedDate;
      if (fb.fruitKey && harvests.some((x) => x.id === fb.fruitKey!.split('/')[0])) continue; // a fruit of another season or block
      if (when < since) continue;
      unmatched++;
    }
    reports.push(fb);
    const v = (h && varietyOf(h)) || fb.variety || t?.variety || '—';
    const pick = h?.date || fb.pickDate;
    const groups: Acc[] = [total, get(byVariety, v, () => empty(v))];
    if (blk) groups.push(get(byBlock, blk, () => empty(blk)));
    if (pick && pick >= since) groups.push(week(weekOf(pick)));
    for (const g of groups) g.failed++;
    tree(fb.treeId, v, blk).failed++;
    for (const r of new Set(fb.reasons)) reasons.set(r, (reasons.get(r) || 0) + 1);
    const sd = shelfDays(pick, fb.openedDate);
    if (sd !== undefined) {
      shelf.set(shelfBin(sd), (shelf.get(shelfBin(sd)) || 0) + 1);
      shelfSum += sd;
      shelfN++;
    }
  }
  reports.sort((a, b) => (b.openedDate + (b.at || '')).localeCompare(a.openedDate + (a.at || '')));

  const trow = [...byTree.values()].map((r) => {
    const rate = r.fruits ? r.failed / r.fruits : undefined;
    return { treeId: r.treeId, variety: r.variety, block: r.block, fruits: r.fruits, failed: r.failed, rate, recheck: r.failed >= 2 && (rate ?? 1) >= WATCH_RATE };
  });
  const watch = trow
    .filter((r) => r.recheck || (r.failed > 0 && r.fruits >= WATCH_MIN_FRUITS && (r.rate ?? 0) >= WATCH_RATE))
    .sort((a, b) => compareTreeIds(a.treeId, b.treeId));

  const weeks = [...byWeek.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, g]) => {
      const { days, ...rest } = g;
      return { ...done(rest), n, from: dateOf(startN + (n - 1) * 7), to: dateOf(startN + n * 7 - 1), days: [...days].sort() };
    });
  const byFruits = (a: Group, b: Group) => b.fruits - a.fruits || a.key.localeCompare(b.key);

  return {
    since,
    through: season.reduce((m, h) => (h.date > m ? h.date : m), since),
    total: done(total),
    harvestDays: new Set(season.map((h) => h.date)).size,
    byVariety: [...byVariety.values()].map(done).sort(byFruits),
    byBlock: [...byBlock.values()].map(done).sort((a, b) => compareTreeIds(a.key, b.key)),
    byWeek: weeks,
    reasons: [...reasons.entries()].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n),
    shelf: SHELF_BINS.map((bin) => ({ bin, n: shelf.get(bin) || 0 })),
    avgShelf: shelfN ? shelfSum / shelfN : undefined,
    unmatched,
    firstReport: reports.length ? reports.reduce((m, r) => (r.openedDate < m ? r.openedDate : m), reports[0].openedDate) : undefined,
    reports,
    watch,
  };
}
