// The store's fruit stock: the day's board and TOKO messages (src/shared/storeStock.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStoreText, storeBalances, storeBoard, type StoreMove } from '../src/shared/storeStock';

let n = 0;
const mv = (p: Partial<StoreMove>): StoreMove => ({ id: `m${n++}`, date: '2026-12-20', kind: 'laku', cat: 'fresh', item: 'MK', qty: 1, loc: 'toko', at: `2026-12-20T${String(10 + (n % 10)).padStart(2, '0')}:00`, ...p }) as StoreMove;

test('board: AWAL from the day before, flows, AKHIR', () => {
  const moves = [
    mv({ date: '2026-12-19', kind: 'opname', qty: 10, at: '2026-12-19T08:00' }),
    mv({ date: '2026-12-19', kind: 'laku', qty: 4, at: '2026-12-19T12:00' }),
    mv({ kind: 'masuk', qty: 5, at: '2026-12-20T09:00' }),
    mv({ kind: 'laku', qty: 3, at: '2026-12-20T13:00' }),
    mv({ kind: 'reject', qty: 1, at: '2026-12-20T14:00' }),
    mv({ kind: 'produksi', qty: 2, at: '2026-12-20T15:00' }),
  ];
  const r = storeBoard(moves, '2026-12-20').get('toko/fresh/MK')!;
  assert.equal(r.awal, 6);
  assert.deepEqual([r.flows.masuk, r.flows.laku, r.flows.reject, r.flows.produksi], [5, 3, 1, 2]);
  assert.equal(r.akhir, 5);
});

test('board: a morning count is AWAL and shows the difference; a later count corrects AKHIR', () => {
  const moves = [
    mv({ date: '2026-12-19', kind: 'opname', qty: 6, at: '2026-12-19T08:00' }),
    mv({ kind: 'opname', qty: 5, at: '2026-12-20T07:00' }),
    mv({ kind: 'laku', qty: 2, at: '2026-12-20T12:00' }),
    mv({ kind: 'opname', qty: 2, at: '2026-12-20T20:00' }),
  ];
  const r = storeBoard(moves, '2026-12-20').get('toko/fresh/MK')!;
  assert.equal(r.awal, 5);
  assert.equal(r.diff, -1 + -1);
  assert.equal(r.akhir, 2);
  assert.ok(r.counted);
});

test('board: pindah moves stock from Puri to the shop; untouched stock still listed', () => {
  const moves = [
    mv({ date: '2026-12-19', kind: 'opname', loc: 'puri', item: 'BT', qty: 8 }),
    mv({ date: '2026-12-19', kind: 'opname', item: 'BW', qty: 3 }),
    mv({ kind: 'pindah', item: 'BT', qty: 5, loc: 'puri' }),
  ];
  const b = storeBoard(moves, '2026-12-20');
  assert.deepEqual([b.get('puri/fresh/BT')!.akhir, b.get('puri/fresh/BT')!.flows.pindah], [3, 5]);
  assert.deepEqual([b.get('toko/fresh/BT')!.akhir, b.get('toko/fresh/BT')!.flows.masuk], [5, 5]);
  assert.equal(b.get('toko/fresh/BW')!.akhir, 3);
  assert.equal(storeBalances(moves).get('toko/fresh/BT'), 5);
});

test('TOKO messages: kinds, items both ways round, aliases, categories, Puri, several lines', () => {
  assert.equal(parseStoreText('LAKU MK 3'), null);
  const p = parseStoreText('TOKO LAKU MK 3 BT2, 1 bw\nREJECT oc 1\nfrozen laku MK 2\nPURI opname MK 7\nDESSERT laku mochi 4');
  assert.deepEqual(
    p!.lines.map((l) => [l.kind, l.cat, l.loc, l.item, l.qty]),
    [
      ['laku', 'fresh', 'toko', 'MK', 3],
      ['laku', 'fresh', 'toko', 'BT', 2],
      ['laku', 'fresh', 'toko', 'BW', 1],
      ['reject', 'fresh', 'toko', 'BT', 1],
      ['laku', 'frozen', 'toko', 'MK', 2],
      ['opname', 'fresh', 'puri', 'MK', 7],
      ['laku', 'dessert', 'toko', 'Mochi', 4],
    ]
  );
  assert.deepEqual(p!.unread, []);
  assert.deepEqual(parseStoreText('toko laku durian 3 MK')!.unread, ['durian']);
  assert.deepEqual(parseStoreText('TOKO')!.lines, []);
});

test('sheet import: AWAL as counts, flows, frozen and desserts; days before the first count left out', async () => {
  const { movesFromStockSheet, serialDate } = await import('../src/lib/storeImport');
  const cells: Record<string, unknown> = {
    A9: 46341, U9: 3, // 15 Nov: sales only, before any count
    A10: 46342, C10: 2, D10: 0, H10: 2, K10: 9, U10: 6, AJ10: 1, AX10: 4, CH10: 4, CW10: 1,
    A11: 46343, C11: 7, U11: 3,
    A12: 46344, // nothing that day
    A13: 46345, C13: 1,
  };
  const m = movesFromStockSheet((a) => cells[a], '2026-11-18');
  assert.equal(serialDate(46342), '2026-11-16');
  assert.deepEqual(
    m.map((x) => [x.date.slice(5), x.kind, x.cat, x.loc, x.item, x.qty]),
    [
      ['11-16', 'opname', 'fresh', 'toko', 'MK', 2],
      ['11-16', 'opname', 'fresh', 'toko', 'BT', 0],
      ['11-16', 'opname', 'fresh', 'puri', 'MK', 2],
      ['11-16', 'masuk', 'fresh', 'toko', 'MK', 9],
      ['11-16', 'laku', 'fresh', 'toko', 'MK', 6],
      ['11-16', 'reject', 'fresh', 'toko', 'MK', 1],
      ['11-16', 'opname', 'frozen', 'toko', 'MK', 4],
      ['11-16', 'opname', 'dessert', 'toko', 'Mochi', 4],
      ['11-16', 'promo', 'dessert', 'toko', 'Mochi', 1],
      ['11-17', 'opname', 'fresh', 'toko', 'MK', 7],
      ['11-17', 'laku', 'fresh', 'toko', 'MK', 3],
    ]
  );
});
