// Deliveries to the shop: TOKO KIRIMAN, SKUs, totals and the per-supplier summary (src/shared/storeDeliveries.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryTotals, farmItem, parseDeliveryText, parseSku, supplierName, supplierSummary, type StoreDelivery } from '../src/shared/storeDeliveries';

test('TOKO KIRIMAN: supplier, weights per variety, grades, grams, count and total', () => {
  const p = parseDeliveryText('TOKO KIRIMAN Suhar Kemranjen\nBW 3.2 3,5 2.8\nMK A 2400 2100\nBT 12 butir 41.2 kg')!;
  assert.equal(p.supplier, 'Suhar Kemranjen');
  assert.deepEqual(
    p.lines.map((l) => [l.item, l.grade, l.count, l.totalKg, l.weightsKg]),
    [
      ['BW', '', 3, 9.5, [3.2, 3.5, 2.8]],
      ['MK', 'A', 2, 4.5, [2.4, 2.1]],
      ['BT', '', 12, 41.2, undefined],
    ]
  );
  assert.deepEqual(p.unread, []);
  assert.equal(parseDeliveryText('TOKO LAKU MK 3'), null);
  const one = parseDeliveryText('toko kiriman Iwan MK 1.71 1.35')!;
  assert.deepEqual([one.supplier, one.lines[0].count], ['Iwan', 2]);
  assert.deepEqual(parseDeliveryText('TOKO KIRIMAN Rido BW')!.unread, ['BW (berat?)']);
});

test('SKUs and farm varieties map to the shop items', () => {
  assert.deepEqual(parseSku('MK A+'), { item: 'MK', grade: 'A+', note: '' });
  assert.deepEqual(parseSku('Bawor'), { item: 'BW', grade: '', note: '' });
  assert.deepEqual(parseSku('ST Lokal'), { item: 'ST', grade: '', note: 'Lokal' });
  assert.deepEqual(parseSku('MK  rdy'), { item: 'MK', grade: '', note: 'rdy' });
  assert.equal(parseSku('Masmuar').item, 'MSM');
  assert.equal(parseSku('MTG').item, 'MTG');
  assert.deepEqual([farmItem('OC'), farmItem('ST_LOKAL'), farmItem('MK'), farmItem('PLG')], ['BT', 'ST', 'MK', 'PLG']);
  assert.equal(supplierName('Rimba (Pamella), CGK'), 'Rimba (Pamella)');
  assert.equal(supplierName('suhar'), 'Suhar');
});

test('totals and the supplier summary: supplier rejects, our farm rejects from Buah gagal, open claims', () => {
  const ds: StoreDelivery[] = [
    { id: 'd1', date: '2026-12-20', from: 'pemasok', supplier: 'Suhar, Kemranjen', lines: [{ item: 'BW', grade: '', count: 4, totalKg: 12, weightsKg: [3, 3, 3, 3] }], rejects: [{ line: 0, i: 1, weightKg: 3, reasons: ['pucat'] }] },
    { id: 'd2', date: '2026-12-22', from: 'pemasok', supplier: 'suhar', lines: [{ item: 'BW', grade: '', count: 10, totalKg: 30 }], rejects: [{ line: 0, weightKg: 4.9, count: 2, reasons: [] }], claim: 'claimed' },
    { id: 'd3', date: '2026-12-21', from: 'kebun', supplier: 'Kebun AVINA', lines: [{ item: 'MK', grade: '', count: 2, totalKg: 3.5, weightsKg: [1.5, 2], fruitKeys: ['h1/0', 'h1/1'] }] },
  ];
  const failed = new Set(['h1/1']);
  assert.deepEqual(deliveryTotals(ds[2], failed), { count: 2, kg: 3.5, rejected: 1, rejectedKg: 2 });
  const s = supplierSummary(ds, failed);
  assert.deepEqual(
    s.map((r) => [r.supplier, r.deliveries, r.count, r.rejected, r.rejectedKg, r.pending]),
    [
      ['Suhar', 2, 14, 3, 7.9, 1],
      ['Kebun AVINA', 1, 2, 1, 2, 0],
    ]
  );
});
