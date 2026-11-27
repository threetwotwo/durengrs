// Other vendors' prices (lib/prices.js): HARGA in a message, each read price as a record, the summary's lines.
const test = require('node:test');
const assert = require('node:assert/strict');
const fake = require('./fakeFirestore');
fake.install();
const { priceText, parseCommand, looksLikePrices } = require('../lib/commands');
const { toPrice, resolveDate, pricesReply, flagPrices, startReview, answerReview } = require('../lib/prices');
const { priceLines } = require('../lib/summary');

test('HARGA: alone opens the 15 minutes for screenshots; with words after it, those are the prices (a typo allowed)', () => {
  assert.equal(parseCommand('harga').kind, 'prices');
  assert.equal(priceText('HARGA Toko Jaya MK 150rb/kg'), 'Toko Jaya MK 150rb/kg');
  assert.equal(priceText('hargs\nMK 140rb'), 'MK 140rb');
  assert.equal(priceText('HARGA'), null);
  assert.equal(priceText('A1 rusak'), null);
});

test('a read price: per kg kept, per fruit turned into per kg when the weight is written, the variety matched only from the list', () => {
  const varieties = [{ code: 'MK', name: 'Musang King' }];
  assert.deepEqual(toPrice({ vendor: '', variety: 'Musang King', variety_code: 'MK', grade: 'A', price: 150000, unit: 'kg', fruit_kg: 0, note: '', confidence: 0.9 }, { vendor: 'Toko Jaya', varieties }), {
    vendor: 'Toko Jaya', variety: 'Musang King', varietyCode: 'MK', category: 'buah', form: 'utuh', grade: 'A', price: 150000, unit: 'kg', pricePerKg: 150000,
  });
  const fruit = toPrice({ variety: 'Bawor', variety_code: 'BW', price: 250000, unit: 'buah', fruit_kg: 2.5, confidence: 0.8 }, { vendor: 'Pak Ali', varieties });
  assert.equal(fruit.pricePerKg, 100000);
  assert.equal(fruit.varietyCode, undefined, 'BW is not on the list: left unmatched');
  const box = toPrice({ variety: 'Musang King', variety_code: 'MK', form: 'utuh', price: 140000, unit: 'pack', fruit_kg: 0.4, confidence: 0.9 }, { varieties });
  assert.deepEqual([box.form, box.pricePerKg], ['kupas', 350000], 'a box is peeled flesh, per kg over its weight');
  const short = toPrice({ variety: 'Musang King', variety_code: 'MK', price: 455, unit: 'kg', origin: 'Malaysia', available: 'no', confidence: 0.9 }, { varieties });
  assert.deepEqual([short.price, short.pricePerKg, short.origin, short.available], [455000, 455000, 'Malaysia', false], '"455/kg": the thousands left out; sold out');
  const frozen = toPrice({ variety: 'Musang King', price: 250, unit: 'pack', fruit_kg: 0.4, condition: 'frozen', available: 'yes', confidence: 0.9 }, { varieties });
  assert.deepEqual([frozen.form, frozen.condition, frozen.pricePerKg, frozen.available], ['kupas', 'frozen', 625000, true]);
  assert.equal(toPrice({ variety: 'X', price: 5, unit: 'kg', confidence: 0.9 }, { varieties }), null, 'not a Rupiah price');
  assert.equal(toPrice({ variety: 'X', price: 150000, unit: 'kg', confidence: 0.2 }, { varieties }), null, 'unsure: left out');
});

test('the summary\'s market prices: the day\'s, one line per variety with the range, sellers and the store\'s price; else the latest day', () => {
  const data = {
    variants: [{ id: 'MK', name: 'Musang King' }],
    storePrices: [{ id: 'MK', pricePerKg: 130000, kupasPerKg: 320000 }],
    prices: [
      { date: '2026-11-01', varietyCode: 'MK', variety: 'Musang King', price: 150000, unit: 'kg', pricePerKg: 150000, vendor: 'Toko Jaya' },
      { date: '2026-11-01', varietyCode: 'MK', variety: 'MK', price: 120000, unit: 'kg', pricePerKg: 120000, vendor: 'Pak Ali' },
      { date: '2026-11-01', varietyCode: 'MK', form: 'kupas', price: 300000, unit: 'kg', pricePerKg: 300000, vendor: 'Pak Ali' },
      { date: '2026-11-01', variety: 'Bawor', price: 200000, unit: 'buah', vendor: 'Pak Ali' },
      { date: '2026-10-30', varietyCode: 'MK', price: 99000, unit: 'kg', pricePerKg: 99000, vendor: 'Toko Jaya' },
    ],
  };
  assert.deepEqual(priceLines(data, '2026-11-01'), {
    day: '2026-11-01',
    lines: ['• Musang King: utuh Rp120.000–Rp150.000/kg, kupas Rp120.000/400g (2 penjual) · toko kita utuh Rp130.000, kupas Rp128.000/400g', '• Bawor: Rp200.000/buah (1 penjual)'],
  });
  assert.equal(priceLines(data, '2026-11-02').lines.length, 2, 'the week up to the day');
  assert.deepEqual(priceLines(data, '2026-11-20'), { day: null, lines: [] }, 'nothing in the last 7 days');
  assert.deepEqual(priceLines({ prices: [] }, '2026-11-01'), { day: null, lines: [] });
});

test('olahan (processed products) kept apart: type, size, price; the recap only counts them', () => {
  const o = toPrice({ category: 'olahan', product: 'Pancake Durian Musang King', size: '1 box isi 4', price: 65, unit: 'other', confidence: 0.9 }, { vendor: 'Good Durian', varieties: [] });
  assert.deepEqual(o, { category: 'olahan', vendor: 'Good Durian', product: 'Pancake Durian Musang King', size: '1 box isi 4', price: 65000, unit: 'other' });
  const lines = priceLines({ prices: [{ date: '2026-11-03', ...o }, { date: '2026-11-03', variety: 'Bawor', form: 'utuh', price: 165000, unit: 'kg', pricePerKg: 165000, vendor: 'Batavia' }] }, '2026-11-03').lines;
  assert.deepEqual(lines, ['• Bawor: utuh Rp165.000/kg (1 penjual)', '• Olahan: 1 produk dari 1 penjual (lihat webapp)']);
});

test('a price list is noticed without HARGA; tree IDs, words and chatter are not', () => {
  assert.equal(looksLikePrices('Pagi .\nBawor fresh 165rb/kg\nBawor kupas 400gram harga 175rb/pack'), true);
  assert.equal(looksLikePrices('Musangking lokal 275/kg ✅'), true);
  assert.equal(looksLikePrices('Pancake Durian Montong 1box *60.000* (4pcs)'), true);
  assert.equal(looksLikePrices('MK Rp 150000'), true);
  for (const no of ['A1', 'ringkasan', 'kebun', 'pohon A12 daunnya kuning', 'ok siap', 'jam 7 ke blok B']) assert.equal(looksLikePrices(no), false, no);
});

test('a pasted chat: the date in [11/3, 10:19] read either way round, the one on or before today and nearest', () => {
  assert.equal(resolveDate('11/3', '2026-11-03'), '2026-11-03', 'month/day: 3 Nov, not 11 Mar');
  assert.equal(resolveDate('3/11', '2026-11-03'), '2026-11-03', 'day/month');
  assert.equal(resolveDate('2/11/26', '2026-11-03'), '2026-11-02');
  assert.equal(resolveDate('28/10', '2026-11-03'), '2026-10-28');
  assert.equal(resolveDate('12/25', '2026-11-03'), '', 'Christmas is not yet');
  assert.equal(resolveDate('', '2026-11-03'), '');
  const p = toPrice({ sent_date: '11/2', variety: 'Bawor', price: 395, unit: 'kg', confidence: 0.9 }, { vendor: 'Durian Buis JKT', varieties: [], today: '2026-11-03' });
  assert.deepEqual([p.date, p.vendor, p.price], ['2026-11-02', 'Durian Buis JKT', 395000]);
});

test('price terms: a promo keeps its normal (crossed-out) price and condition; a bulk price its condition; regular has none (Durée, 25 Nov)', () => {
  const v = [{ code: 'MK', name: 'Musang King' }, { code: 'OC', name: 'Ochee' }];
  const read = (x) => toPrice({ confidence: 0.9, unit: 'kg', vendor: 'Durée', ...x }, { varieties: v, today: '2026-11-25' });
  const mk = read({ variety: 'Musang King', variety_code: 'MK', price: 261250, price_type: 'promo', list_price: 275000, terms: 'buah ke-1 & ke-2' });
  assert.deepEqual([mk.priceType, mk.listPrice, mk.terms], ['promo', 275000, 'buah ke-1 & ke-2']);
  const bulk = read({ variety: 'Blackthorn', variety_code: 'OC', price: 250, price_type: 'bulk', list_price: 295, terms: 'buah ke-3 dst' });
  assert.deepEqual([bulk.price, bulk.priceType, bulk.listPrice, bulk.terms], [250000, 'bulk', 295000, 'buah ke-3 dst'], 'thousands left out, on both');
  const reg = read({ variety: 'Musang King', variety_code: 'MK', price: 275000, price_type: 'regular', list_price: 300000, terms: 'x' });
  assert.equal(reg.priceType, undefined);
  assert.equal(reg.listPrice, undefined);
  assert.equal(read({ variety: 'Ochee', price: 280000, price_type: 'promo', list_price: 250000 }).listPrice, undefined, 'a list price below the price is not one');
  const reply = pricesReply([{ id: 'a', ...mk }, { id: 'b', ...bulk }]);
  assert.match(reply, /Musang King: Rp261\.250\/kg _\(promo, normal Rp275\.000: buah ke-1 & ke-2\)_/);
  assert.match(reply, /\(beli banyak, normal Rp295\.000: buah ke-3 dst\)/);
});

test('a doubtful price is flagged as saved, then asked on WhatsApp and settled with 1-4', async () => {
  fake.reset();
  for (const [id, vendor, code, price] of [['h1', 'Durée', 'OC', 295000], ['h2', 'Durée', 'MK', 275000], ['h3', 'Sentosa', 'OC', 300000], ['h4', 'Sentosa', 'MK', 265000]])
    fake.seed('marketPrices', id, { date: '2026-11-12', vendor, varietyCode: code, variety: code, price, unit: 'kg', pricePerKg: price, category: 'buah', form: 'utuh' });
  // Read as a regular price by mistake: Ochee 250k from Durée, under their Musang King.
  const prices = [
    { date: '2026-11-25', vendor: 'Durée', varietyCode: 'MK', variety: 'Musang King', price: 261250, unit: 'kg', pricePerKg: 261250, category: 'buah', form: 'utuh', priceType: 'promo', listPrice: 275000 },
    { date: '2026-11-25', vendor: 'Durée', varietyCode: 'OC', variety: 'Blackthorn', price: 250000, unit: 'kg', pricePerKg: 250000, category: 'buah', form: 'utuh' },
  ];
  await flagPrices(prices, '2026-11-25');
  assert.equal(prices[0].flag, undefined);
  assert.deepEqual(prices[1].flag.reasons.map((r) => r.code), ['vendorMove', 'orderFlip']);
  fake.seed('marketPrices', 'n1', prices[1]);
  const ask = await startReview('628111', [{ id: 'n0', ...prices[0] }, { id: 'n1', ...prices[1] }]);
  assert.match(ask, /Cek harga.*Durée · Blackthorn \*Rp250\.000\/kg\*/);
  assert.match(ask, /-15% dari biasanya Rp295\.000; lebih murah dari Musang King/);
  assert.equal(await answerReview('628111', 'halo'), null, 'not an answer');
  assert.equal(await answerReview('629999', '3'), null, 'no question open for this number');
  assert.match(await answerReview('628111', '3'), /beli banyak.*Semua harga sudah dicek/s);
  const saved = fake.get('marketPrices', 'n1');
  assert.equal(saved.priceType, 'bulk');
  assert.equal(saved.checked.as, 'bulk');
  assert.equal(await answerReview('628111', '1'), null, 'closed after the last');
});
