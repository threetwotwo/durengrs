// This season's harvest batch and store rejects (src/lib/seasonSummary.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonSummary, shelfBin } from '../src/lib/seasonSummary';
import type { Harvest } from '../src/lib/fieldData';
import type { FruitFeedback } from '../src/shared/harvestWindow';
import type { TreeGrade } from '../src/lib/grading';

const H = (id: string, treeId: string, block: string, date: string, weights: number[]): Harvest =>
  ({ id, treeId, block, variant: '', date, fruits: weights.length, items: weights.map((weightG) => ({ weightG, aroma: 3, skin: 3, shape: 3 })) }) as unknown as Harvest;
const trees = new Map([
  ['A7', { variety: 'MK', block: 'A' }],
  ['A10', { variety: 'MK', block: 'A' }],
  ['B2', { variety: 'BT', block: 'B' }],
]);
const harvests = [
  H('old', 'A7', 'A', '2026-06-01', [2000]), // last season: left out
  H('h1', 'A7', 'A', '2026-11-10', [2000, 3000]),
  H('h2', 'B2', 'B', '2026-11-12', [1500]),
  H('h3', 'A10', 'A', '2026-11-20', [2500, 2500, 2500]),
  H('h4', 'A7', 'A', '2026-11-21', [1000]),
];
const fb = (p: Partial<FruitFeedback>): FruitFeedback => ({ id: Math.random().toString(36), treeId: 'A7', openedDate: '2026-11-25', reasons: ['pucat'], ...p }) as FruitFeedback;
const feedback = [
  fb({ id: 'f1', fruitKey: 'h1/0', reasons: ['pucat', 'tidakManis'], openedDate: '2026-11-13' }),
  fb({ id: 'f2', fruitKey: 'h4/0', reasons: ['busuk'], openedDate: '2026-11-30' }),
  fb({ id: 'f3', treeId: 'B2', pickDate: '2026-11-12', reasons: ['pucat'], openedDate: '2026-11-14' }), // a fruit of B2, unmatched
  fb({ id: 'f4', fruitKey: 'old/0', openedDate: '2026-06-05' }), // last season
];
const grades: TreeGrade[] = [{ id: 'h3-1', treeId: 'A10', qc: {}, grade: 'low' } as unknown as TreeGrade];
const base = { harvests, treeGrades: grades, feedback, trees, treeGrade: (id: string) => (id === 'A10' ? ('mid' as const) : undefined), today: '2026-12-09' };

test('season batch: fruits, kg, trees, days; split by variety, block and week', () => {
  const s = seasonSummary(base);
  assert.equal(s.since, '2026-11-10');
  assert.equal(s.through, '2026-11-21');
  assert.equal(s.total.fruits, 7);
  assert.equal(s.total.kg, 15);
  assert.equal(s.total.trees, 3);
  assert.equal(s.harvestDays, 4);
  assert.deepEqual(s.byVariety.map((v) => [v.key, v.fruits]), [['MK', 6], ['BT', 1]]);
  assert.deepEqual(s.byBlock.map((v) => [v.key, v.fruits]), [['A', 6], ['B', 1]]);
  assert.deepEqual(s.byWeek.map((w) => [w.n, w.from, w.fruits, w.failed, w.days.length]), [
    [1, '2026-11-10', 3, 2, 2],
    [2, '2026-11-17', 4, 1, 2],
  ]);
  assert.equal(s.total.grades.mid, 3);
  assert.equal(s.total.grades.ungraded, 4);
  assert.equal(s.total.sampled, 1);
  assert.equal(s.total.sampledLow, 1);
});

test('rejects: matched and unmatched this season, rate, reasons, shelf days; last season left out', () => {
  const s = seasonSummary(base);
  assert.equal(s.total.failed, 3);
  assert.equal(s.unmatched, 1);
  assert.ok(Math.abs((s.total.rate ?? 0) - 3 / 7) < 1e-9);
  assert.deepEqual(s.reasons.slice(0, 1), [{ reason: 'pucat', n: 2 }]);
  assert.deepEqual(s.reports.map((r) => r.id), ['f2', 'f3', 'f1']);
  assert.equal(s.firstReport, '2026-11-13');
  // shelf days: 3 (h1), 9 (h4), 2 (B2)
  assert.deepEqual(s.shelf, [{ bin: '0-2', n: 1 }, { bin: '3-4', n: 1 }, { bin: '5-7', n: 0 }, { bin: '8+', n: 1 }]);
  assert.equal(s.byVariety.find((v) => v.key === 'BT')?.failed, 1);
  assert.equal(shelfBin(8), '8+');
});

test('trees to watch: by tree id; "QC again" or 3+ fruits at a 20% fail rate', () => {
  const s = seasonSummary(base);
  // A7: 3 fruits, 2 failed (recheck); B2: 1 fruit, 1 failed (too few fruits for the rate rule, one fail no recheck)
  assert.deepEqual(s.watch.map((w) => [w.treeId, w.fruits, w.failed, w.recheck]), [['A7', 3, 2, true]]);
});

test('block filter keeps the season start farm-wide', () => {
  const s = seasonSummary({ ...base, block: 'B' });
  assert.equal(s.since, '2026-11-10');
  assert.equal(s.total.fruits, 1);
  assert.equal(s.total.failed, 1);
});
