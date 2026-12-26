import { useCallback, useSyncExternalStore } from 'react';

/**
 * Tiny hash router. The URL is the single source of truth for where you are:
 *
 *   #/                      today: what needs the owner
 *   #/trees?block=A&health=merah&show=problems   every tree as one sheet, editable like Google Sheets
 *   #/trees/A12             one tree: problems, history, crop, details
 *   #/count?block=A&what=onTree&date=2026-10-11   count every tree in one walk (fruit, flower clusters...)
 *   #/reports               every record from the field, newest first (?tree=A12&type=harvest&days=30...)
 *   #/reports/abc123        one report (or one record, see lib/fieldLog.ts recordKey)
 *   #/problems              problems on trees (?show=due|solved&block=A)
 *   #/problems/A12_canker…  one problem, from first sighting to solved
 *   #/workers               who reports, how often, which blocks are missed
 *   #/harvest               crop tracking per tree, graded harvests, forecast
 *   #/harvest/fruits        every fruit from Laporan PANEN, one row each (?variant=MK&block=A&sort=weight)
 *   #/harvest/fruits/A3-20261021-01   one fruit
 *   #/harvest/kupas         the kupas station's boxes (Laporan KUPAS)
 *   #/stock/toko            the shop's fruit stock (TOKO messages); the shop's own copy: #/qc/stok
 *   #/grades                the grading board: each variety's fruiting trees by grade (was #/harvest/grades)
 *   #/prices                other vendors' prices (?week=2026-11-09; was #/harvest/prices)
 *   #/access                who may use the webapp (admins only): Google accounts and their role
 *   #/qc/gagal              the shop's failed fruits; #/qc/gagal/<fruit code> report one (tree:A7: fruit not known)
 *   #/qc                    the shop team's grading page, on its own (no tabs); #/qc/<fruit code> one fruit
 *   #/more                  the pages used less: schedule, variants, workers, kupas boxes, guide
 *   #/schedule              routines (sprays, fertiliser rounds)
 *   #/variants
 *   #/guide                 research guide
 *   #/guide/phytophthora    one guide topic
 *
 * Hash routing needs no server rewrites (works on AI Studio, Firebase Hosting, any static host),
 * gives working Back/Forward, shareable deep links, and survives reloads.
 */

export type AppTab = 'dashboard' | 'trees' | 'reports' | 'problems' | 'harvest' | 'grades' | 'prices' | 'stock' | 'more' | 'schedule' | 'variants' | 'workers' | 'guide' | 'qc' | 'access';

export interface Route {
  tab: AppTab;
  treeId: string | null;
  /** Guide topic, e.g. "phytophthora" in #/guide/phytophthora. Validated by the Guide page. */
  topicId: string | null;
  /** Report document id in #/reports/abc123. */
  reportId: string | null;
  /** Problem (case) id in #/problems/A12_phytophthora_canker_2026-10-09. */
  caseId: string | null;
  /** #/harvest/fruits (the fruits table) and #/harvest/fruits/<code> (one fruit). */
  fruits: boolean;
  fruitCode: string | null;
  /** #/prices: other vendors' prices. */
  prices: boolean;
  /** #/harvest/kupas: the kupas boxes. */
  kupas: boolean;
  /** #/grades: the grading board. */
  board: boolean;
  /** #/qc/gagal: the shop's failed fruits (fruitCode: the fruit being reported, or tree:A7 for a tree's unknown fruit). */
  qcFail: boolean;
  /** #/stock/toko, #/qc/stok: the shop's fruit stock. */
  store: boolean;
  /** #/harvest/gagal: this season's store rejects; failId: one report (#/harvest/gagal/<id>, #/qc/gagal/r/<id>). */
  failed: boolean;
  failId: string | null;
  params: URLSearchParams;
  /** Path without query, e.g. "/trees/A12". */
  path: string;
  /** Changes only when the "page" changes (not when filters change). Used for scroll reset. */
  pageKey: string;
  /** False when the hash did not match any known page. */
  known: boolean;
}

const TABS: AppTab[] = ['dashboard', 'trees', 'reports', 'problems', 'harvest', 'grades', 'prices', 'stock', 'more', 'schedule', 'variants', 'workers', 'guide', 'qc', 'access'];

/** The pages behind More: the More tab is lit on them. */
export const MORE_TABS: AppTab[] = ['more', 'schedule', 'variants', 'workers', 'guide', 'access'];

/** The page a hash address points to. Old addresses (#/kebun) still land on the right page. */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const path = ('/' + pathPart.replace(/^\/+/, '')).replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(queryPart);
  const segs = path.split('/').filter(Boolean);

  let tab: AppTab = 'dashboard';
  let treeId: string | null = null;
  let topicId: string | null = null;
  let reportId: string | null = null;
  let caseId: string | null = null;
  let fruits = false;
  let fruitCode: string | null = null;
  let prices = false;
  let kupas = false;
  let board = false;
  let qcFail = false;
  let store = false;
  let failed = false;
  let failId: string | null = null;
  let known = true;

  if (segs.length === 0) {
    tab = 'dashboard';
  } else if ((segs[0] === 'kebun' || segs[0] === 'count') && segs.length === 1) {
    tab = 'trees'; // the old address of the farm sheet; the Count page belongs to Trees
  } else if (segs[0] === 'reports' && segs.length === 1 && params.get('view') === 'problems') {
    tab = 'problems'; // older links: problems and workers were views of Reports
  } else if (segs[0] === 'reports' && segs.length === 1 && params.get('view') === 'activity') {
    tab = 'workers';
  } else if (segs[0] === 'harvest' && (segs[1] === 'prices' || segs[1] === 'grades') && segs.length === 2) {
    tab = segs[1] === 'prices' ? 'prices' : 'grades'; // their old addresses, under Harvest
    prices = tab === 'prices';
    board = tab === 'grades';
  } else if (TABS.includes(segs[0] as AppTab) && segs[0] !== 'dashboard') {
    tab = segs[0] as AppTab;
    if (tab === 'trees' && segs.length === 2) treeId = decodeURIComponent(segs[1]);
    else if (tab === 'guide' && segs.length === 2) topicId = decodeURIComponent(segs[1]);
    else if (tab === 'reports' && segs.length === 2) reportId = decodeURIComponent(segs[1]);
    else if (tab === 'problems' && segs.length === 2) caseId = decodeURIComponent(segs[1]);
    else if (tab === 'qc' && segs[1] === 'gagal' && segs[2] === 'r' && segs.length === 4) {
      qcFail = true;
      failId = decodeURIComponent(segs[3]);
    } else if (tab === 'qc' && segs[1] === 'gagal' && segs.length <= 3) {
      qcFail = true;
      fruitCode = segs[2] ? decodeURIComponent(segs[2]) : null;
    } else if ((tab === 'qc' && segs[1] === 'stok' && segs.length === 2) || (tab === 'stock' && segs[1] === 'toko' && segs.length === 2)) store = true;
    else if (tab === 'qc' && segs.length === 2) fruitCode = decodeURIComponent(segs[1]);
    else if (tab === 'harvest' && segs[1] === 'fruits' && segs.length <= 3) {
      fruits = true;
      fruitCode = segs[2] ? decodeURIComponent(segs[2]) : null;
    } else if (tab === 'harvest' && segs[1] === 'gagal' && segs.length <= 3) {
      failed = true;
      failId = segs[2] ? decodeURIComponent(segs[2]) : null;
    } else if (tab === 'harvest' && segs[1] === 'kupas' && segs.length === 2) kupas = true;
    else if (segs.length > 1) known = false;
    if (tab === 'prices') prices = segs.length === 1;
    if (tab === 'grades') board = segs.length === 1;
  } else {
    known = false;
  }
  const pageKey = store ? `${tab}:store` : segs[0] === 'count' ? 'count' : prices ? 'prices' : kupas ? 'kupas' : board ? 'board' : failed || failId ? `gagal:${failId ?? ''}` : fruits ? `fruits:${fruitCode ?? ''}` : `${tab}:${qcFail ? 'gagal:' : ''}${treeId ?? topicId ?? reportId ?? caseId ?? fruitCode ?? ''}`;
  return { tab, treeId, topicId, reportId, caseId, fruits, fruitCode, prices, kupas, board, qcFail, store, failed, failId, params, path, pageKey, known };
}

// ---- store ----

let currentHash = typeof window === 'undefined' ? '' : window.location.hash;
let cached: { hash: string; route: Route } = { hash: currentHash, route: parseHash(currentHash) };
const listeners = new Set<() => void>();
let blocker: (() => boolean) | null = null;
let skipBlockOnce = false;

function emit() {
  currentHash = window.location.hash;
  listeners.forEach((l) => l());
}

function getRoute(): Route {
  const h = window.location.hash;
  if (cached.hash !== h) cached = { hash: h, route: parseHash(h) };
  return cached.route;
}

function onUrlChange() {
  const next = window.location.hash;
  if (next === currentHash) return; // popstate and hashchange both fire for one change
  if (skipBlockOnce) {
    skipBlockOnce = false;
    emit();
    return;
  }
  // Back/Forward/typed URL while a guard is active (e.g. unsaved changes).
  if (blocker && !blocker()) {
    window.history.pushState(window.history.state, '', currentHash || '#/');
    emit();
    return;
  }
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', onUrlChange);
  window.addEventListener('hashchange', onUrlChange);
  // Number each in-app history entry so we know whether Back stays inside the app.
  if (!window.history.state || typeof window.history.state.i !== 'number') {
    window.history.replaceState({ i: 0 }, '');
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// ---- public API ----

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute, getRoute);
}

/** Register a guard. Return false from `fn` to cancel the navigation. Pass null to clear. */
export function setNavigationBlocker(fn: (() => boolean) | null) {
  blocker = fn;
}

export function navigate(to: string, opts: { replace?: boolean } = {}): boolean {
  const target = '#' + (to.startsWith('/') ? to : '/' + to);
  if (target === window.location.hash || (target === '#/' && !window.location.hash)) return true;
  if (blocker && !blocker()) return false;

  const idx = typeof window.history.state?.i === 'number' ? window.history.state.i : 0;
  if (opts.replace) {
    window.history.replaceState({ i: idx }, '', target);
  } else {
    window.history.pushState({ i: idx + 1 }, '', target);
  }
  emit();
  return true;
}

/** True when the previous history entry is inside this app. */
export function canGoBack(): boolean {
  return (window.history.state?.i ?? 0) > 0;
}

/** Back if there is in-app history, otherwise go to `fallback`. */
export function goBack(fallback: string) {
  if (canGoBack()) {
    if (blocker && !blocker()) return;
    skipBlockOnce = true; // we already asked above
    window.history.back();
  } else {
    navigate(fallback, { replace: true });
  }
}

/** Read and update the query string of the current page. Filters use replace so Back is not spammed. */
export function useQueryParams(): [URLSearchParams, (patch: Record<string, string | null | undefined>, opts?: { replace?: boolean }) => void] {
  const route = useRoute();
  const setParams = useCallback(
    (patch: Record<string, string | null | undefined>, opts: { replace?: boolean } = { replace: true }) => {
      const r = getRoute();
      const next = new URLSearchParams(r.params);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === '' || v === 'all') next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      navigate(r.path + (qs ? `?${qs}` : ''), { replace: opts.replace !== false });
    },
    []
  );
  return [route.params, setParams];
}

export function treesUrl(filters: Record<string, string | null | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v && v !== 'all') p.set(k, v);
  const qs = p.toString();
  return '/trees' + (qs ? `?${qs}` : '');
}

export const treeUrl = (id: string) => `/trees/${encodeURIComponent(id)}`;
export const reportUrl = (id: string) => `/reports/${encodeURIComponent(id)}`;
export const caseUrl = (id: string) => `/problems/${encodeURIComponent(id)}`;
/** The fruits table (filters as in #/harvest/fruits?variant=MK) and one fruit, by its code. */
export const fruitsUrl = (filters: Record<string, string | null | undefined> = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v && v !== 'all') p.set(k, v);
  const qs = p.toString();
  return '/harvest/fruits' + (qs ? `?${qs}` : '');
};
export const fruitUrl = (key: string) => `/harvest/fruits/${encodeURIComponent(key)}`;
export const pricesUrl = () => '/prices';
export const kupasUrl = () => '/harvest/kupas';
export const storeUrl = (shop = false) => (shop ? '/qc/stok' : '/stock/toko');
export const boardUrl = () => '/grades';
/** The shop team's grading page, or one fruit on it. */
/** The shop's grading page, or one fruit on it; `from`: where to go back to after saving (the Panen page, a fruit). */
export const qcUrl = (key?: string, from?: string) => (key ? `/qc/${encodeURIComponent(key)}${from ? `?from=${encodeURIComponent(from)}` : ''}` : '/qc');
/** The shop's failed fruits, or the form for one fruit (tree:A7 for a tree's fruit not known). */
export const failedUrl = (filters: Record<string, string | null | undefined> = {}) => {
  const qs = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1])).toString();
  return `/harvest/gagal${qs ? `?${qs}` : ''}`;
};
export const failUrl = (id: string) => `/harvest/gagal/${encodeURIComponent(id)}`;
export const qcFailReportUrl = (id: string) => `/qc/gagal/r/${encodeURIComponent(id)}`;
export const qcFailUrl = (key?: string) => (key ? `/qc/gagal/${encodeURIComponent(key)}` : '/qc/gagal');
/** The Count page, optionally on one block. */
export const countUrl = (block?: string) => (block ? `/count?block=${encodeURIComponent(block)}` : '/count');

/** i18n keys, resolve with t(). */
export const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'nav.dashboard',
  trees: 'nav.trees',
  reports: 'nav.reports',
  problems: 'nav.problems',
  harvest: 'nav.harvest',
  grades: 'nav.grades',
  prices: 'nav.prices',
  more: 'nav.more',
  schedule: 'nav.schedule',
  stock: 'nav.stock',
  variants: 'nav.variants',
  workers: 'nav.workers',
  guide: 'nav.guide',
  qc: 'qcs.title',
  access: 'acc.title',
};
