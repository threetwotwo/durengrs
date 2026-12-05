// The PANEN read-back for fruit to QC first (lib/window.js): outside the good window, or a tree failing in the store.
const test = require('node:test');
const assert = require('node:assert/strict');
const { windowLines } = require('../lib/window');

const tree = { id: 'A7', variant: 'MK' };
const stub = (over = {}) => async () => ({
  windows: new Map([['MK', { from: 8, to: 35 }]]),
  harvests: [{ id: 'h1', treeId: 'A7', date: '2026-11-20', items: [{}, {}, {}, {}, {}] }],
  feedback: [],
  grades: new Map(),
  ...over,
});

test('picked too early in the tree season: QC first', async () => {
  const lines = await windowLines(null, tree, '2026-11-23', { load: stub() });
  assert.deepEqual(lines, ['⚠️ Hari ke-4 musim pohon A7: masih terlalu awal masa panen bagus MK (hari 8-35). *Pisahkan untuk QC dulu.*']);
});

test('inside the window and no failures: nothing', async () => {
  assert.deepEqual(await windowLines(null, tree, '2026-12-01', { load: stub() }), []);
});

test('no window yet (not enough data): no window warning; 2 of 5 failed: QC again', async () => {
  const feedback = [1, 2].map((i) => ({ id: `f${i}`, treeId: 'A7', openedDate: '2026-11-25', pickDate: '2026-11-20', reasons: ['pucat'] }));
  const lines = await windowLines(null, tree, '2026-11-23', { load: stub({ windows: new Map(), feedback }) });
  assert.deepEqual(lines, ['⚠️ Pohon A7: 2 buah gagal di toko musim ini. *QC dulu sebelum dijual.*']);
});

test('a failed read says nothing', async () => {
  assert.deepEqual(await windowLines(null, tree, '2026-11-23', { load: async () => { throw new Error('offline'); } }), []);
});
