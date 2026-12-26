// PO & AP sheet import: weights, rejects, farm deliveries and matching our fruit by weight (src/lib/poImport.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellWeights, deliveriesFromPoSheet, matchFarmFruit } from '../src/lib/poImport';
import { addDays } from '../src/lib/treatments';

const sheet = (cells: Record<string, { v?: unknown; f?: string }>) => (a: string) => cells[a];

test('cell weights: sums, a single value, and a reference to the row', () => {
  const row = (c: string) => ({ M: { f: '1.5+2' } } as any)[c];
  assert.deepEqual(cellWeights({ f: '=1.9+2.1+1.6', v: 5.6 }, row), [1.9, 2.1, 1.6]);
  assert.deepEqual(cellWeights({ v: 2.32 }, row), [2.32]);
  assert.deepEqual(cellWeights({ f: 'M43', v: 3.5 }, row), [1.5, 2]);
  assert.deepEqual(cellWeights(undefined, row), []);
});

test('deliveries: supplier rows and their SKUs, rejects placed on their fruit, totals, farm rows; no money read', () => {
  const d = deliveriesFromPoSheet(
    sheet({
      B4: { v: 46337 }, E4: { v: 'Suhar, Kemranjen' }, K4: { v: 'Bawor' }, L4: { v: 12 }, M4: { v: 41.2 }, R4: { v: 4.9 }, T4: { v: 1 }, N4: { v: 120000 },
      B6: { v: 46340 }, E6: { v: 'Rimba (Pamella), CGK' }, K6: { v: 'MK A' }, M6: { f: '2.29+1.54+1.8' }, R6: { f: '1.54+1.8' },
      K7: { v: 'BT B' }, M7: { f: '1.65+1.73' },
      R8: { f: '1.73' }, // a reject row under the line (the sheet's "claim in next order")
      B9: { v: 46345 }, E9: { v: 'AVINA (2,3,4dec)' }, K9: { v: 'MK' }, M9: { f: '1.505+1.275' }, R9: { f: '1.275+1.9' },
      K10: { v: 'ST' }, // no weights: left out
    }),
    '2026-12-31'
  );
  assert.equal(d.length, 3);
  assert.deepEqual([d[0].supplier, d[0].lines[0]], ['Suhar, Kemranjen', { item: 'BW', grade: '', count: 12, totalKg: 41.2 }]);
  assert.deepEqual(d[0].rejects, [{ line: 0, weightKg: 4.9, reasons: [] }]);
  assert.deepEqual(d[1].lines.map((l) => [l.item, l.grade, l.count]), [['MK', 'A', 3], ['BT', 'B', 2]]);
  assert.deepEqual(d[1].rejects.map((r) => [r.line, r.i, r.weightKg]), [[0, 1, 1.54], [0, 2, 1.8], [1, 1, 1.73]]);
  assert.deepEqual([d[2].from, d[2].supplier, d[2].note, d[2].lines.length], ['kebun', 'Kebun AVINA', 'Panen 2,3,4dec', 1]);
  assert.deepEqual(d[2].rejects.map((r) => [r.i, r.weightKg]), [[1, 1.275], [undefined, 1.9]]);
  assert.ok(!JSON.stringify(d).includes('120000'));
});

test('our fruit matched by weight: same variety, picked within six days, only when one fruit fits', () => {
  const ds = [{ date: '2026-12-04', from: 'kebun' as const, lines: [{ item: 'MK', grade: '', count: 3, totalKg: 4.5, weightsKg: [1.505, 1.275, 1.7] }] }];
  const fruits = [
    { key: 'h1/0', treeId: 'A7', date: '2026-12-02', weightG: 1505, item: 'MK' },
    { key: 'h2/0', treeId: 'B4', date: '2026-12-03', weightG: 1278, item: 'MK' },
    { key: 'h3/0', treeId: 'C1', date: '2026-12-03', weightG: 1700, item: 'MK' },
    { key: 'h4/0', treeId: 'C2', date: '2026-12-01', weightG: 1702, item: 'MK' }, // two fit 1.7: left out
    { key: 'h5/0', treeId: 'D1', date: '2026-11-20', weightG: 1505, item: 'MK' }, // too early
  ];
  const m = matchFarmFruit(ds, fruits, addDays);
  assert.deepEqual(m.map((x) => [x.i, x.fruit.treeId]), [[0, 'A7'], [1, 'B4']]);
});
