import { Timestamp, addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import type { BloomPart, TreeBloom } from './guide';
import type { ReportPhoto } from '../types';

/**
 * Farm records the Guide needs, entered in the web app (all writes for them live here).
 *
 *   harvests/{auto}                       what was picked, when, how much, quality problems          (audit A6)
 *   seasonTasks/{block}_{season}_{task}   one-off season work done (thinning, bagging, tying...)     (A11)
 *   weather/{YYYY-MM-DD}                  rain in mm from the farm's rain gauge                       (A15)
 *   labResults/{auto}                     leaf and soil analysis per block                           (A16)
 *   farmMeta/weeklyReview                 when the weekly farm check was last done                   (A7)
 *   bloomWaves/{auto}                     a tree, or some of its branches, flowering apart from its block's bloom date
 *   cropCounts/{tree}_{season}_{stage}_{date}  per-tree crop counts: flower clusters, fruit set, kept after thinning,
 *                                         fruit on the tree (repeated to follow progress)
 *
 * Calendar dates are YYYY-MM-DD in local (Indonesian) time; instants are Firestore timestamps.
 */

export const HARVEST_PROBLEMS = ['wet_core', 'uneven', 'rot', 'crack', 'borer'] as const;
export type HarvestProblem = (typeof HARVEST_PROBLEMS)[number];

/** Grades from the Codex durian standard (CXS 317-2014) and the ASEAN durian standard: Extra, Class I, Class II, reject. */
export const GRADES = ['extra', 'class1', 'class2', 'reject'] as const;
export type Grade = (typeof GRADES)[number];

export interface Harvest {
  id: string;
  block: string;
  /** Picked from one tree (per-tree tracking); absent for a whole-block entry. */
  treeId?: string;
  variant: string;
  date: string;
  fruits: number;
  weightKg?: number;
  problems: HarvestProblem[];
  /** How many of the fruits had any problem. */
  problemFruits?: number;
  /** Fruit per grade; their sum is `fruits`. Older entries have no grades. */
  grades?: Partial<Record<Grade, number>>;
  /** Bloom date of the block's season at the time (copied so later edits don't change history). */
  floweredOn?: string;
  daysFromBloom?: number;
  notes?: string;
  source?: 'webapp' | 'whatsapp';
  /** The WhatsApp number that sent it (shown by name via the Workers list). */
  workerPhone?: string;
  /** Photos sent with the harvest report on WhatsApp (same three sizes as report photos). */
  photos?: ReportPhoto[];
  /** From WhatsApp's Laporan PANEN: each fruit weighed (grams) and scored 1-5 for aroma, skin and shape. */
  items?: HarvestFruit[];
}

export interface HarvestFruit {
  /** The fruit's own code, from the WhatsApp harvest report: tree, day, the tree's fruit number that day ("A0-20261021-03"). */
  code?: string;
  /** Its code before it was put on the right tree (moveHarvestFruit). */
  movedFrom?: string;
  weightG: number;
  aroma: number;
  skin: number;
  shape: number;
  /** Where the fruit went (a buyer, a shop, an order): typed on the fruits table, free text. */
  deliverTo?: string;
  /** Management's grading, 0-5 per criterion (lib/grading.ts; aroma, skin and shape fall back to the worker's own). */
  qc?: import('./grading').QcScores;
  /** Management's note on the fruit ("A3 - best MK w bitter aftertaste"). */
  qcNote?: string;
  /** When management last graded it (ISO time). */
  qcAt?: string;
  /** Management's own grade, over the total (from the QC sheet's MGMT QC); cleared when re-scored in the webapp. */
  qcGrade?: import('./grading').Grade;
  /** 'sheet': imported from the Kb. AVINA QC sheet. */
  qcFrom?: string;
}

/** Average aroma, skin and shape scores of a harvest's fruits (1-5), or null without scored fruits. */
export function harvestScores(items?: HarvestFruit[]): { aroma: number; skin: number; shape: number } | null {
  const list = (items || []).filter((f) => f && Number.isFinite(f.aroma) && Number.isFinite(f.skin) && Number.isFinite(f.shape));
  if (!list.length) return null;
  const avg = (k: 'aroma' | 'skin' | 'shape') => Math.round((list.reduce((s, f) => s + f[k], 0) / list.length) * 10) / 10;
  return { aroma: avg('aroma'), skin: avg('skin'), shape: avg('shape') };
}

export type SeasonTaskId = 'hand_pollination' | 'fruit_thinning' | 'bagging' | 'ca_mg_spray' | 'fruit_tying';

export interface SeasonTaskDone {
  id: string;
  block: string;
  task: SeasonTaskId;
  /** The block's bloom date: identifies the season. */
  season: string;
  date: string;
}

export interface RainDay {
  date: string;
  rainMm: number;
  /** 'open-meteo': the bot's daily rain for the farm (bot/lib/rain.js); else recorded by a person. */
  source?: string;
}

export const LAB_KEYS = ['ph', 'om', 'n', 'p', 'k', 'ca', 'mg', 'b', 'zn'] as const;
export type LabKey = (typeof LAB_KEYS)[number];

export interface LabResult {
  id: string;
  block: string;
  date: string;
  lab?: string;
  values: Partial<Record<LabKey, number>>;
  notes?: string;
}

const stripUndefined = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

// ---------- harvests ----------

export async function addHarvest(h: Omit<Harvest, 'id'>): Promise<string> {
  const ref = doc(collection(db, 'harvests'));
  await setDoc(ref, stripUndefined({ ...h, source: h.source || 'webapp', createdAt: serverTimestamp() }));
  return ref.id;
}

/** A harvest's fruits changed (one fruit corrected): the weight is the fruits' weights added up again. */
export async function updateHarvestItems(id: string, items: HarvestFruit[]): Promise<void> {
  const totalG = items.reduce((s, f) => s + (Number(f.weightG) || 0), 0);
  await updateDoc(doc(db, 'harvests', id), { items, fruits: items.length, weightKg: Math.round(totalG / 10) / 100, updatedAt: serverTimestamp() });
}

/** Takes one fruit out of a harvest (sent twice, or typed by mistake); the last fruit takes the harvest with it. */
export async function removeHarvestFruit(h: { id: string; items?: HarvestFruit[] }, index: number): Promise<void> {
  const items = (h.items || []).filter((_, i) => i !== index);
  if (!items.length) await removeHarvest(h.id);
  else await updateHarvestItems(h.id, items);
  await shiftSamples(h.id, index);
}

/**
 * A tree's samplings point at their fruit by harvest id and place ("h1/2"): when a fruit leaves a harvest, the
 * fruits after it move up one place, so their samplings follow; the one that pointed at the fruit itself goes to
 * `to` (its new place, when it was moved) or loses its fruit (when it was deleted; the grading stays on the tree).
 */
async function shiftSamples(harvestId: string, index: number, to?: { fruitKey: string; fruitCode?: string; treeId: string }) {
  const { getDocs, query, where } = await import('firebase/firestore');
  const snap = await getDocs(query(collection(db, 'treeGrades'), where('fruitKey', '>=', `${harvestId}/`), where('fruitKey', '<', `${harvestId}0`)));
  const batch = writeBatch(db);
  for (const d of snap.docs) {
    const at = Number(String(d.data().fruitKey).split('/')[1]);
    if (at === index) batch.update(d.ref, to ? { ...to } : { fruitKey: deleteField(), fruitCode: deleteField() });
    else if (at > index) batch.update(d.ref, { fruitKey: `${harvestId}/${at - 1}` });
  }
  if (snap.size) await batch.commit();
}

/** A fruit's code on another tree: the tree, the day, the next number of that tree's fruits that day ("A7-20261104-01"). */
export function codeOnTree(treeId: string, date: string, taken: string[]): string {
  const stem = `${treeId}-${date.replace(/-/g, '')}-`;
  let n = 1;
  while (taken.includes(`${stem}${String(n).padStart(2, '0')}`)) n++;
  return `${stem}${String(n).padStart(2, '0')}`;
}

/**
 * Puts a fruit on the tree it really came from (a worker picked the wrong tree in Laporan PANEN): it leaves its
 * harvest (the last fruit takes the harvest with it) for a harvest of its own on the right tree, the same day and
 * reporter, with a new code; its old code is kept as `movedFrom`. A sampling that graded it follows it.
 */
export async function moveHarvestFruit(
  h: Harvest,
  index: number,
  tree: { id: string; block: string; variant: string },
  code: string
): Promise<string> {
  const item = (h.items || [])[index];
  if (!item) throw new Error('No such fruit');
  const ref = doc(collection(db, 'harvests'));
  const moved: HarvestFruit = { ...item, code, ...(item.code ? { movedFrom: item.code } : {}) };
  const rest = (h.items || []).filter((_, i) => i !== index);
  const totalG = rest.reduce((n, f) => n + (Number(f.weightG) || 0), 0);
  await runTransaction(db, async (tx) => {
    const src = doc(db, 'harvests', h.id);
    tx.set(ref, {
      block: tree.block,
      treeId: tree.id,
      variant: tree.variant,
      date: h.date,
      fruits: 1,
      weightKg: Math.round((Number(item.weightG) || 0) / 10) / 100,
      problems: [],
      items: [moved],
      ...(h.source ? { source: h.source } : {}),
      ...(h.workerPhone ? { workerPhone: h.workerPhone } : {}),
      notes: `Moved from ${h.treeId || h.block} (${item.code || `fruit ${index + 1}`})`,
      movedFromHarvest: h.id,
      createdAt: serverTimestamp(),
    });
    if (rest.length) tx.update(src, { items: rest, fruits: rest.length, weightKg: Math.round(totalG / 10) / 100, updatedAt: serverTimestamp() });
    else tx.delete(src);
  });
  await shiftSamples(h.id, index, { fruitKey: `${ref.id}/0`, fruitCode: code, treeId: tree.id });
  return code;
}

export async function removeHarvest(id: string): Promise<void> {
  await deleteDoc(doc(db, 'harvests', id));
}

// ---------- season tasks ----------

export const seasonTaskId = (block: string, season: string, task: SeasonTaskId) => `${block}_${season}_${task}`;

/** One record per block, season and task. The first record stands (same as WhatsApp): marking it again changes nothing. */
export async function markSeasonTask(block: string, season: string, task: SeasonTaskId, date: string): Promise<void> {
  const ref = doc(db, 'seasonTasks', seasonTaskId(block, season, task));
  if ((await getDoc(ref)).exists()) return;
  await setDoc(ref, {
    block,
    season,
    task,
    date,
    source: 'webapp',
    createdAt: serverTimestamp(),
  });
}

export async function unmarkSeasonTask(block: string, season: string, task: SeasonTaskId): Promise<void> {
  await deleteDoc(doc(db, 'seasonTasks', seasonTaskId(block, season, task)));
}

// ---------- crop counts ----------

/** What is counted on a tree through the season, in order. Fruit on the tree is counted again to follow progress. */
export const CROP_STAGES = ['clusters', 'set', 'kept', 'onTree'] as const;
export type CropStage = (typeof CROP_STAGES)[number];

export interface CropCount {
  id: string;
  treeId: string;
  block: string;
  /** Date the counted flowers opened (the tree's flowering wave): identifies the crop. */
  season: string;
  stage: CropStage;
  count: number;
  date: string;
  by?: string;
  note?: string;
  source?: 'webapp' | 'whatsapp';
  /** Photos of the tree taken with the count (WhatsApp, or the Count page). */
  photos?: ReportPhoto[];
  /** The WhatsApp report the count was read from. */
  reportId?: string;
  /**
   * Fruit counts: the estimated share of the counted fruit that will be grade A (high quality), a whole percent 0-100
   * (Count sheet). 30 fruit at 50: about 15 grade A fruit (lib/recount.ts gradeAFruit). The same on each of the day's
   * counts of the tree.
   */
  gradeAPct?: number;
}

export const cropCountId = (c: Pick<CropCount, 'treeId' | 'season' | 'stage' | 'date'>) => `${c.treeId}_${c.season}_${c.stage}_${c.date}`;

/**
 * Save a count (counting again on the same day replaces it). `treeField` also keeps the tree record current
 * (flower clusters, or the fruit estimate the harvest forecast uses), with the usual edit-log entry. `replaces`: other
 * counts of the tree that this one stands for (the same day's, under another flowering), removed in the same write;
 * their photos should be passed on in `c.photos`.
 */
export async function saveCropCount(
  c: Omit<CropCount, 'id'>,
  treeField?: { field: 'floweringClusters' | 'estimatedFruitCount'; from: number | undefined },
  replaces: string[] = []
): Promise<string> {
  const id = cropCountId(c);
  const batch = writeBatch(db);
  batch.set(doc(db, 'cropCounts', id), stripUndefined({ ...c, source: 'webapp', createdAt: serverTimestamp() }));
  for (const other of replaces) if (other !== id) batch.delete(doc(db, 'cropCounts', other));
  if (treeField && treeField.from !== c.count) {
    batch.update(doc(db, 'trees', c.treeId), { [treeField.field]: c.count, dateUpdated: serverTimestamp() });
    // reason 'count': the edit is the count itself, already in the tree's history (lib/fieldLog.ts).
    batch.set(doc(collection(db, 'treeEdits')), {
      treeId: c.treeId,
      changes: { [treeField.field]: { from: treeField.from ?? null, to: c.count } },
      at: serverTimestamp(),
      source: 'webapp',
      reason: 'count',
    });
  }
  await batch.commit();
  return id;
}

/** Adds photos to a count already saved (a photo that finished uploading after its count). */
export async function addCountPhotos(id: string, photos: ReportPhoto[]): Promise<void> {
  if (photos.length) await updateDoc(doc(db, 'cropCounts', id), { photos: arrayUnion(...photos) });
}

/** Sets the estimated grade-A share (null: removes it) on a tree's counts of one day. */
export async function setCountGradeA(ids: string[], pct: number | null): Promise<void> {
  const batch = writeBatch(db);
  for (const id of ids) batch.update(doc(db, 'cropCounts', id), { gradeAPct: pct === null ? deleteField() : pct });
  await batch.commit();
}

export async function removeCropCount(id: string, photos?: ReportPhoto[]): Promise<void> {
  if (photos?.length) return void (await import('./reportAdmin').then((m) => m.deleteRecordWithPhotos('cropCounts', { id, photos })));
  await deleteDoc(doc(db, 'cropCounts', id));
}

// ---------- tree bloom waves ----------

/** A tree flowered on its own date: the whole tree (replaces the block date for it) or only some branches. */
export const bloomWaveId = (treeId: string, date: string, part: BloomPart) => `${treeId}_${date}_${part}`;

/** Same id the WhatsApp bot uses, so one flowering reported in both places stays one record (not a duplicate wave). */
export async function addTreeBloom(b: { treeId: string; block: string; date: string; part: BloomPart; note?: string }): Promise<{ id: string; created: boolean }> {
  const id = bloomWaveId(b.treeId, b.date, b.part);
  const ref = doc(db, 'bloomWaves', id);
  if ((await getDoc(ref)).exists()) return { id, created: false };
  await setDoc(ref, stripUndefined({ ...b, source: 'webapp', createdAt: serverTimestamp() }));
  return { id, created: true };
}

export async function removeTreeBloom(id: string, photos?: ReportPhoto[]): Promise<void> {
  if (photos?.length) return void (await import('./reportAdmin').then((m) => m.deleteRecordWithPhotos('bloomWaves', { id, photos })));
  await deleteDoc(doc(db, 'bloomWaves', id));
}

export type { TreeBloom };

// ---------- rain ----------

/** One reading per day; saving again replaces it, null removes it. */
export async function saveRain(date: string, rainMm: number | null): Promise<void> {
  const ref = doc(db, 'weather', date);
  if (rainMm === null) return deleteDoc(ref);
  await setDoc(ref, { date, rainMm, source: 'webapp', updatedAt: serverTimestamp() });
}

// ---------- lab results ----------

export async function addLabResult(r: Omit<LabResult, 'id'>): Promise<string> {
  const ref = doc(collection(db, 'labResults'));
  await setDoc(ref, stripUndefined({ ...r, values: stripUndefined(r.values), createdAt: serverTimestamp() }));
  return ref.id;
}

export async function removeLabResult(id: string): Promise<void> {
  await deleteDoc(doc(db, 'labResults', id));
}

// ---------- weekly review ----------

export async function markWeeklyReview(date: string): Promise<void> {
  await setDoc(doc(db, 'farmMeta', 'weeklyReview'), { date, at: serverTimestamp() });
}

// ---------- new tree, archive, restore ----------

/** Creates trees/{id}. Never overwrites, and an archived tree's ID counts as taken. */
export async function createTree(t: { id: string; block: string; number: number; variant: string; datePlanted?: string }): Promise<'created' | 'exists'> {
  const ref = doc(db, 'trees', t.id);
  return runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) return 'exists' as const;
    tx.set(ref, {
      id: t.id,
      block: t.block,
      treeNumber: t.number,
      variant: t.variant,
      condition: 'not_assessed',
      active: true,
      ...(t.datePlanted ? { datePlanted: Timestamp.fromDate(new Date(`${t.datePlanted}T00:00:00`)) } : {}),
      source: 'webapp',
      dateCreated: serverTimestamp(),
      dateUpdated: serverTimestamp(),
    });
    return 'created' as const;
  });
}

/**
 * Archives a tree instead of deleting it: reports, counts, harvests and photos stay, the ID stays reserved
 * for good, and the tree leaves the lists and closes to WhatsApp. Reversible with restoreTree.
 */
export async function archiveTree(treeId: string, reason: string, note: string): Promise<'archived' | 'already' | 'missing'> {
  const ref = doc(db, 'trees', treeId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return 'missing' as const;
    if (snap.data().active === false) return 'already' as const;
    tx.update(ref, {
      active: false,
      archivedAt: serverTimestamp(),
      archivedReason: reason,
      archivedNote: note.trim() || deleteField(),
      dateUpdated: serverTimestamp(),
    });
    tx.set(doc(collection(db, 'treeEdits')), {
      treeId,
      changes: { active: { from: true, to: false } },
      reason,
      source: 'webapp',
      at: serverTimestamp(),
    });
    return 'archived' as const;
  });
}

export async function restoreTree(treeId: string): Promise<'restored' | 'already' | 'missing'> {
  const ref = doc(db, 'trees', treeId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return 'missing' as const;
    if (snap.data().active !== false) return 'already' as const;
    tx.update(ref, { active: true, archivedAt: deleteField(), archivedReason: deleteField(), archivedNote: deleteField(), dateUpdated: serverTimestamp() });
    tx.set(doc(collection(db, 'treeEdits')), {
      treeId,
      changes: { active: { from: false, to: true } },
      source: 'webapp',
      at: serverTimestamp(),
    });
    return 'restored' as const;
  });
}

// ---------- tree grades ----------

/**
 * Saves management's grading of a tree from one sampled fruit (treeGrades/{harvestId}-{index}: one sampling per
 * fruit, saved again when edited). The newest sampling grades the tree (lib/grading.ts currentGrades).
 */
export async function saveTreeGrade(id: string, g: Omit<import('./grading').TreeGrade, 'id'>): Promise<void> {
  const clean = Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined && v !== ''));
  await setDoc(doc(db, 'treeGrades', id), { ...clean, at: new Date().toISOString(), updatedAt: serverTimestamp() });
}

/** A fruit that failed in the store (shop QC page, Buah gagal): fruitFeedback/{auto}. */
export async function saveFruitFeedback(f: Omit<import('../shared/harvestWindow').FruitFeedback, 'id'>): Promise<string> {
  const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));
  const ref = await addDoc(collection(db, 'fruitFeedback'), { ...clean, at: new Date().toISOString() });
  return ref.id;
}

export async function removeFruitFeedback(id: string): Promise<void> {
  await deleteDoc(doc(db, 'fruitFeedback', id));
}
