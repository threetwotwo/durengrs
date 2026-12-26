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
