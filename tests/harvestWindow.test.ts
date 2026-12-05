// Failed fruits and the harvest window (src/shared/harvestWindow.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fruitOutcomes, outsideWindow, seasonDay, seasonStart, shelfDays, treeKpi, windowStats } from '../src/shared/harvestWindow';

test('season day: from the first pick after a 60-day gap', () => {
  const picks = ['2026-01-20', '2026-11-10', '2026-11-15', '2026-11-25'];
  assert.equal(seasonStart('2026-11-25', picks), '2026-11-10');
  assert.equal(seasonDay('2026-11-10', picks), 1);
  assert.equal(seasonDay('2026-11-25', picks), 16);
  assert.equal(seasonDay('2026-01-20', picks), 1, 'last season stands alone');
  assert.equal(shelfDays('2026-11-25', '2026-11-28'), 3);
});

test('outcomes: failed in the store is bad (with shelf days); graded Low bad; graded Mid+ good; ungraded none', () => {
  const harvests = [
    { id: 'h1', treeId: 'A7', date: '2026-11-10', items: [{}, {}] },
    { id: 'h2', treeId: 'A7', date: '2026-11-25', items: [{}] },
  ];
  const grades: Record<string, string> = { 'h1-0': 'high', 'h1-1': 'low', 'h2-0': 'high' };
  const out = fruitOutcomes(harvests, () => 'MK', (id) => grades[id], [{ fruitKey: 'h2/0', openedDate: '2026-11-27', pickDate: '2026-11-25' }]);
  assert.deepEqual(out, [
    { variety: 'MK', seasonDay: 1, bad: false },
    { variety: 'MK', seasonDay: 1, bad: true },
    { variety: 'MK', seasonDay: 16, bad: true, shelfDays: 2 },
  ]);
});

test('good window: the longest run of weeks with at most a quarter bad, only with enough outcomes', () => {
  const mk = (d: number, bad: boolean) => ({ variety: 'MK', seasonDay: d, bad });
  // Week 1: 3 of 4 bad (too early); weeks 2-3: 1 of 10 bad; week 4: 3 of 4 bad (too late).
  const list = [mk(2, true), mk(3, true), mk(4, true), mk(5, false), ...[9, 10, 11, 12, 13].map((d) => mk(d, false)), mk(16, true), ...[17, 18, 19, 20].map((d) => mk(d, false)), mk(23, true), mk(24, true), mk(25, true), mk(26, false)];
  const [s] = windowStats(list);
  assert.equal(s.n, 18);
  assert.deepEqual(s.window, { from: 8, to: 21 });
  assert.equal(outsideWindow(3, s.window), 'early');
  assert.equal(outsideWindow(25, s.window), 'late');
  assert.equal(outsideWindow(12, s.window), null);
  assert.equal(windowStats(list.slice(0, 10))[0].window, null, 'too few to say');
});

test('tree KPI: this season, fail rate, recheck at 2+ failed and 20%+', () => {
  const harvests = [
    { id: 'old', treeId: 'A7', date: '2026-01-05', items: [{}, {}, {}] },
    { id: 'h1', treeId: 'A7', date: '2026-11-20', items: [{}, {}, {}, {}] },
    { id: 'h2', treeId: 'A7', date: '2026-11-25', items: [{}, {}, {}, {}, {}, {}] },
  ];
  const fb = (id: string, d: string) => ({ id, treeId: 'A7', openedDate: d, pickDate: d, reasons: ['pucat' as const] });
  const k = treeKpi('A7', harvests, (id) => id === 'h1-0', [fb('f1', '2026-11-25'), fb('f2', '2026-11-27'), fb('old', '2026-01-06')]);
  assert.deepEqual([k.since, k.picked, k.graded, k.failed, k.rate, k.recheck, k.last?.id], ['2026-11-20', 10, 1, 2, 0.2, true, 'f2']);
});
