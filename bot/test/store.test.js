// The shop's fruit stock on WhatsApp (lib/store.js): TOKO messages save storeMoves and answer with the day's board.
const test = require('node:test');
const assert = require('node:assert/strict');
const fake = require('./fakeFirestore');
fake.install();
const { db } = require('../lib/firestore');
const { reportStore } = require('../lib/store');

test('TOKO: saves each line and answers with the board; TOKO alone shows it; nonsense gets the help', async () => {
  fake.reset();
  const a = await reportStore(db, { text: 'TOKO OPNAME MK 7 BT 5', workerPhone: '628111' });
  assert.match(a, /Dicatat: MK dihitung 7, BT dihitung 5/);
  const b = await reportStore(db, { text: 'toko laku mk 3 oc 1\nreject bt 1', workerPhone: '628111' });
  assert.match(b, /MK laku 3, BT laku 1, BT reject 1/);
  assert.match(b, /MK: awal 7, laku 3 → \*sisa 4\* ⚠️ target 5/);
  assert.match(b, /BT: awal 5, laku 1, reject 1 → \*sisa 3\* ⚠️ target 5/);
  const moves = fake.all('storeMoves');
  assert.equal(moves.length, 5);
  assert.ok(moves.every((m) => m.source === 'whatsapp' && m.workerPhone === '628111' && m.cat === 'fresh' && m.loc === 'toko'));
  assert.match(await reportStore(db, { text: 'TOKO' }), /Stok toko/);
  assert.match(await reportStore(db, { text: 'TOKO halo' }), /Tidak terbaca: halo/);
});

test('TOKO KIRIMAN: saves the delivery and its fruit as masuk; asks for the supplier or weights', async () => {
  fake.reset();
  const a = await reportStore(db, { text: 'TOKO KIRIMAN Suhar Kemranjen\nBW 3.2 3.5 2.8\nMK A 2.4', workerPhone: '628111' });
  assert.match(a, /Kiriman Suhar Kemranjen dicatat/);
  assert.match(a, /BW: 3 butir, 9,5 kg/);
  const [d] = fake.all('storeDeliveries');
  assert.deepEqual([d.from, d.supplier, d.lines.length, d.lines[1].grade], ['pemasok', 'Suhar Kemranjen', 2, 'A']);
  const moves = fake.all('storeMoves');
  assert.deepEqual(moves.map((m) => [m.kind, m.item, m.qty, m.deliveryId === d.id]), [['masuk', 'BW', 3, true], ['masuk', 'MK', 1, true]]);
  assert.match(await reportStore(db, { text: 'TOKO KIRIMAN BW 3.2' }), /Dari siapa/);
  assert.match(await reportStore(db, { text: 'TOKO KIRIMAN Rido' }), /Berat buahnya tidak terbaca/);
});
