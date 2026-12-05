/**
 * Fruits that fail in the store, and when in a tree's season good fruit comes (the webapp's shop QC page records
 * failures in fruitFeedback; the bot reads the window back on Laporan PANEN).
 *
 * Season day: days since the tree's first pick of the season (a season starts after 60 days with no pick), day 1 the
 * first. Each fruit with an outcome is good (graded Mid or better, not failed) or bad (failed in the store, or graded
 * Low). Per variety, its outcomes by season week give the good window: the weeks in a row where at most a quarter
 * of the fruits went bad, once the variety has enough outcomes (MIN_OUTCOMES) to say so.
 */

export const FAIL_REASONS = ['pucat', 'belang', 'tidakManis', 'pahit', 'berair', 'mentah', 'lewatMatang', 'busuk', 'dagingTipis'] as const;
export type FailReason = (typeof FAIL_REASONS)[number];
/** What a reason says about ripeness when picked: too early or too late. */
export const REASON_RIPENESS: Partial<Record<FailReason, 'kurang' | 'lewat'>> = { mentah: 'kurang', pucat: 'kurang', lewatMatang: 'lewat', berair: 'lewat' };
export type Ripeness = 'kurang' | 'pas' | 'lewat';

export interface FruitFeedback {
  id: string;
  treeId: string;
  /** The fruit, when known: harvest id / place, and its code. */
  fruitKey?: string;
  fruitCode?: string;
  /** Picked (from Laporan PANEN) and opened in the store. */
  pickDate?: string;
  openedDate: string;
  reasons: FailReason[];
  note?: string;
  photos?: Array<{ url: string; medium?: string; thumb?: string }>;
  weightG?: number;
  variety?: string;
  by?: string;
  at?: string;
}

export const SEASON_GAP_DAYS = 60;
export const WEEK = 7;
export const MIN_OUTCOMES = 15;
export const MAX_BAD = 0.25;

const day = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);

/** The first pick of the season `date` falls in, from all of a tree's pick days. */
export function seasonStart(date: string, pickDays: string[]): string {
  const days = [...new Set(pickDays.filter((d) => d <= date))].sort();
  let start = date;
  for (let i = days.length - 1; i >= 0; i--) {
    if (day(start) - day(days[i]) > SEASON_GAP_DAYS) break;
    start = days[i];
  }
  return start;
}

/** Day of the tree's season a fruit was picked on (1 = the season's first pick). */
export const seasonDay = (date: string, pickDays: string[]) => day(date) - day(seasonStart(date, pickDays)) + 1;

/** Days between picking and opening (shelf days). */
export const shelfDays = (pickDate?: string, openedDate?: string) => (pickDate && openedDate ? Math.max(0, day(openedDate) - day(pickDate)) : undefined);

export interface Outcome {
  variety: string;
  seasonDay: number;
  bad: boolean;
  shelfDays?: number;
}

export interface WindowStats {
  variety: string;
  /** Per season week (week 1 = days 1-7): fruits with an outcome, and how many went bad. */
  weeks: Array<{ week: number; n: number; bad: number }>;
  /** By days between picking and opening: 0-1, 2-3, 4+. */
  shelf: Array<{ label: '0-1' | '2-3' | '4+'; n: number; bad: number }>;
  n: number;
  bad: number;
  /** Season days of the good window, once there are enough outcomes; null before. */
  window: { from: number; to: number } | null;
}

/** Each variety's outcomes by season week and shelf days, and its good window. */
export function windowStats(outcomes: Outcome[]): WindowStats[] {
  const byVariety = new Map<string, Outcome[]>();
  for (const o of outcomes) if (o.variety) byVariety.set(o.variety, [...(byVariety.get(o.variety) || []), o]);
  return [...byVariety.entries()]
    .map(([variety, list]) => {
      const max = Math.max(...list.map((o) => Math.ceil(o.seasonDay / WEEK)));
      const weeks = Array.from({ length: max }, (_, i) => {
        const inWeek = list.filter((o) => Math.ceil(o.seasonDay / WEEK) === i + 1);
        return { week: i + 1, n: inWeek.length, bad: inWeek.filter((o) => o.bad).length };
      });
      const shelfOf = (s?: number) => (s === undefined ? undefined : s <= 1 ? '0-1' : s <= 3 ? '2-3' : '4+');
      const shelf = (['0-1', '2-3', '4+'] as const).map((label) => {
        const inBin = list.filter((o) => shelfOf(o.shelfDays) === label);
        return { label, n: inBin.length, bad: inBin.filter((o) => o.bad).length };
      });
      return { variety, weeks, shelf, n: list.length, bad: list.filter((o) => o.bad).length, window: goodWindow(weeks, list.length) };
    })
    .sort((a, b) => b.n - a.n);
}

/**
 * The longest run of weeks where at most a quarter went bad (weeks with fewer than 2 fruits don't break a run nor
 * start one), as season days; null with fewer than MIN_OUTCOMES outcomes or no such run.
 */
function goodWindow(weeks: WindowStats['weeks'], n: number): { from: number; to: number } | null {
  if (n < MIN_OUTCOMES) return null;
  let best: [number, number] | null = null;
  let start: number | null = null;
  let last: number | null = null;
  const close = () => {
    if (start !== null && last !== null && (!best || last - start > best[1] - best[0])) best = [start, last];
  };
  for (const w of weeks) {
    if (w.n < 2) continue;
    if (w.bad / w.n <= MAX_BAD) {
      if (start === null) start = w.week;
      last = w.week;
    } else {
      close();
      start = last = null;
    }
  }
  close();
  if (!best) return null;
  const [a, b] = best as [number, number];
  return { from: (a - 1) * WEEK + 1, to: b * WEEK };
}

/** Where a pick falls against its variety's good window: 'early', 'late', or null (inside, or no window yet). */
export function outsideWindow(seasonDayOfPick: number, w: WindowStats['window']): 'early' | 'late' | null {
  if (!w) return null;
  if (seasonDayOfPick < w.from) return 'early';
  if (seasonDayOfPick > w.to) return 'late';
  return null;
}

export interface OutcomeHarvest {
  id: string;
  treeId: string;
  date: string;
  items?: Array<{ code?: string; weightG?: number }>;
}

/**
 * Every fruit with an outcome: failed in the store (bad, with its shelf days), or graded (bad when Low). `gradeOf`:
 * a fruit's grade from its grading (treeGrades/{harvest id}-{place}), undefined when not graded.
 */
export function fruitOutcomes(
  harvests: OutcomeHarvest[],
  variantOf: (treeId: string) => string | undefined,
  gradeOf: (sampleId: string) => string | undefined,
  feedback: Pick<FruitFeedback, 'fruitKey' | 'pickDate' | 'openedDate'>[]
): Outcome[] {
  const pickDays = new Map<string, string[]>();
  for (const h of harvests) pickDays.set(h.treeId, [...(pickDays.get(h.treeId) || []), h.date]);
  const failed = new Map(feedback.filter((f) => f.fruitKey).map((f) => [f.fruitKey!, f]));
  const out: Outcome[] = [];
  for (const h of harvests)
    (h.items || []).forEach((_, i) => {
      const variety = variantOf(h.treeId);
      if (!variety) return;
      const sd = seasonDay(h.date, pickDays.get(h.treeId) || []);
      const fb = failed.get(`${h.id}/${i}`);
      if (fb) return out.push({ variety, seasonDay: sd, bad: true, shelfDays: shelfDays(h.date, fb.openedDate) });
      const g = gradeOf(`${h.id}-${i}`);
      if (g && g !== 'ungraded') out.push({ variety, seasonDay: sd, bad: g === 'low' });
    });
  return out;
}

export interface TreeKpi {
  /** This season (since the tree's first pick after a 60-day gap). */
  since?: string;
  picked: number;
  graded: number;
  failed: number;
  /** failed ÷ picked; undefined before any pick. */
  rate?: number;
  /** Two or more failed and at least a fifth of the picked: QC this tree again, whatever its grade. */
  recheck: boolean;
  last?: Pick<FruitFeedback, 'id' | 'openedDate' | 'reasons' | 'photos' | 'fruitCode' | 'note'>;
}

/** A tree's store quality this season: picked, graded, failed, the fail rate, and its last failure. */
export function treeKpi(
  treeId: string,
  harvests: OutcomeHarvest[],
  isGraded: (sampleId: string) => boolean,
  feedback: FruitFeedback[]
): TreeKpi {
  const mine = harvests.filter((h) => h.treeId === treeId);
  const days = mine.map((h) => h.date);
  const lastPick = [...days].sort().pop();
  const since = lastPick ? seasonStart(lastPick, days) : undefined;
  const season = mine.filter((h) => since && h.date >= since);
  let picked = 0;
  let graded = 0;
  for (const h of season)
    (h.items || []).forEach((_, i) => {
      picked++;
      if (isGraded(`${h.id}-${i}`)) graded++;
    });
  const fails = feedback.filter((f) => f.treeId === treeId && (!since || (f.pickDate || f.openedDate) >= since)).sort((a, b) => (b.openedDate || '').localeCompare(a.openedDate || ''));
  const rate = picked ? fails.length / picked : undefined;
  return { since, picked, graded, failed: fails.length, rate, recheck: fails.length >= 2 && (rate ?? 1) >= 0.2, last: fails[0] };
}
