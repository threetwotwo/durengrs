// Market prices: other vendors' prices per variety, the suggested store price, typed Rupiah.
import test from 'node:test';
import assert from 'node:assert/strict';
import { marketByVariety, parseRupiah, priceDays, suggestPrice } from '../src/lib/market';

const p = (x: any) => ({ id: Math.random().toString(36), date: '2026-11-02', unit: 'kg', ...x });

test('per variety: range, median and sellers per kg; per-fruit prices without a weight kept apart; the store price beside', () => {
  const rows = marketByVariety(
    [
      p({ varietyCode: 'MK', price: 150000, pricePerKg: 150000, vendor: 'Toko Jaya' }),
      p({ varietyCode: 'MK', price: 120000, pricePerKg: 120000, vendor: 'pak ali' }),
      p({ varietyCode: 'MK', price: 131000, pricePerKg: 131000, vendor: 'Pak Ali' }),
      p({ varietyCode: 'MK', form: 'kupas', price: 140000, unit: 'pack', fruitKg: 0.4, pricePerKg: 350000, vendor: 'Pak Ali' }),
      p({ variety: 'Bawor', price: 200000, unit: 'buah' }),
    ],
    (c) => (c === 'MK' ? 'Musang King' : c),
    new Map([['MK', { utuh: 125000, kupas: 330000 }]])
  );
  assert.deepEqual(rows.map((r) => [r.name, r.form, r.low, r.high, r.median, r.sellers, r.suggested, r.store, r.perFruit]), [
    ['Musang King', 'utuh', 120000, 150000, 131000, 2, 130000, 125000, []],
    ['Musang King', 'kupas', 140000, 140000, 140000, 1, 140000, 132000, []], // kupas per 400 g box
    ['Bawor', 'utuh', undefined, undefined, undefined, 0, undefined, undefined, [200000]],
  ]);
  const mk = marketByVariety(
    [
      p({ varietyCode: 'MK', price: 455000, pricePerKg: 455000, origin: 'Malaysia', available: false }),
      p({ varietyCode: 'MK', price: 275000, pricePerKg: 275000, origin: 'Lokal' }),
      p({ varietyCode: 'MK', form: 'kupas', unit: 'pack', price: 250000, pricePerKg: 625000, origin: 'Malaysia', condition: 'frozen' }),
    ],
    (c) => (c === 'MK' ? 'Musang King' : c),
    new Map([['MK', { utuh: 260000 }]])
  );
  assert.deepEqual(mk.map((r) => [r.name, r.form, r.median, r.store]), [
    ['Musang King', 'utuh', 275000, 260000],
    ['Musang King (Malaysia)', 'utuh', 455000, undefined],
    ['Musang King (Malaysia, frozen)', 'kupas', 250000, undefined],
  ]);
  assert.equal(suggestPrice([100000, 110000]), 105000);
  assert.deepEqual(priceDays([p({ date: '2026-11-01' }), p({}), p({})]), [{ date: '2026-11-02', n: 2 }, { date: '2026-11-01', n: 1 }]);
});

test('typed Rupiah', () => {
  assert.equal(parseRupiah('150000'), 150000);
  assert.equal(parseRupiah('Rp 150.000'), 150000);
  assert.equal(parseRupiah('150rb'), 150000);
  assert.equal(parseRupiah('150k'), 150000);
  assert.equal(parseRupiah('1,2jt'), 1200000);
  assert.equal(parseRupiah('abc'), null);
  assert.equal(parseRupiah(''), null);
});

test('the Buah grid: one line per variety, whole and kupas side by side; olahan sorted by product and size', async () => {
  const { fruitGrid, sortOlahan } = await import('../src/lib/market');
  const grid = fruitGrid(
    marketByVariety(
      [p({ varietyCode: 'BW', price: 165000, pricePerKg: 165000, vendor: 'Batavia' }), p({ varietyCode: 'BW', form: 'kupas', unit: 'pack', fruitKg: 0.4, price: 175000, pricePerKg: 437500, vendor: 'Batavia' })],
      (c) => (c === 'BW' ? 'Bawor' : c),
      new Map()
    )
  );
  assert.deepEqual(grid.map((g) => [g.name, g.utuh?.median, g.kupas?.median, g.sellers]), [['Bawor', 165000, 175000, 1]]);
  const o = sortOlahan([p({ category: 'olahan', product: 'Pancake', size: '4pcs', price: 65000 }), p({ category: 'olahan', product: 'Pancake', size: '1pcs', price: 20000 }), p({ category: 'olahan', product: 'Cake', size: 'L', price: 890000 })]);
  assert.deepEqual(o.map((x) => `${x.product} ${x.size}`), ['Cake L', 'Pancake 1pcs', 'Pancake 4pcs']);
});

test('weekly: weeks start on Monday, labelled W1 Nov; a vendor counts once a week (newest); the chart series per variety', async () => {
  const { weekStart, weekLabel, latestPerVendor, priceWeeks, weeklySeries } = await import('../src/lib/market');
  assert.equal(weekStart('2026-11-03'), '2026-11-02');
  assert.equal(weekStart('2026-11-08'), '2026-11-02');
  assert.equal(weekStart('2026-11-09'), '2026-11-09');
  assert.equal(weekLabel('2026-11-02', 'en-GB'), 'W1 Nov');
  assert.equal(weekLabel('2026-11-09', 'en-GB'), 'W2 Nov');
  const prices = [
    p({ date: '2026-11-02', vendor: 'A', varietyCode: 'MK', price: 270000, pricePerKg: 270000 }),
    p({ date: '2026-11-04', vendor: 'A', varietyCode: 'MK', price: 280000, pricePerKg: 280000 }),
    p({ date: '2026-11-04', vendor: 'B', varietyCode: 'MK', price: 300000, pricePerKg: 300000 }),
    p({ date: '2026-11-10', vendor: 'A', varietyCode: 'MK', price: 320000, pricePerKg: 320000 }),
    p({ date: '2026-11-10', vendor: 'A', varietyCode: 'BW', price: 170000, pricePerKg: 170000 }),
    p({ date: '2026-11-10', vendor: 'A', varietyCode: 'MK', origin: 'Malaysia', price: 455000, pricePerKg: 455000 }),
  ];
  assert.deepEqual(latestPerVendor(prices.slice(0, 3)).map((x) => x.price).sort(), [280000, 300000]);
  assert.deepEqual(priceWeeks(prices), [{ week: '2026-11-09', n: 3 }, { week: '2026-11-02', n: 2 }]);
  const w = weeklySeries(prices, 'utuh', ['MK', 'BW'], (c) => c);
  assert.deepEqual(w.weeks, ['2026-11-02', '2026-11-09']);
  assert.deepEqual(w.series.map((s) => [s.code, s.values]), [['MK', [290000, 320000]], ['BW', [undefined, 170000]]], 'Malaysian MK left out; B and A in W1: middle 290');
});

test('a kupas pack whose weight was not written counts as a 400 g box (Matahari frozen 175.000/pack)', () => {
  const [r] = marketByVariety(
    [{ id: 'x', date: '2026-11-05', vendor: 'Good Durian Pluit', variety: 'Matahari', category: 'buah', form: 'kupas', condition: 'frozen', price: 175000, unit: 'pack' } as any],
    (c) => c,
    new Map()
  );
  assert.equal(r.low, 175000, 'shown per 400 g box: the pack price');
  assert.deepEqual(r.perPack, []);
});

test("a variety's frozen and other-origin rows sit right under it; unmatched varieties last", async () => {
  const { fruitGrid } = await import('../src/lib/market');
  const names = (c: string) => ({ MTH: 'Matahari', MK: 'Musang King' })[c] || c;
  const grid = fruitGrid(
    marketByVariety(
      [
        p({ varietyCode: 'MK', price: 300000, pricePerKg: 300000 }),
        p({ variety: 'Tawan', price: 300000, pricePerKg: 300000 }),
        p({ varietyCode: 'MTH', form: 'kupas', unit: 'pack', price: 175000, condition: 'frozen' }),
        p({ varietyCode: 'MK', form: 'kupas', unit: 'pack', price: 250000, pricePerKg: 625000, origin: 'Malaysia', condition: 'frozen' }),
        p({ varietyCode: 'MTH', price: 90000, pricePerKg: 90000 }),
      ],
      names,
      new Map()
    )
  );
  assert.deepEqual(grid.map((g) => g.name), ['Matahari', 'Matahari (frozen)', 'Musang King', 'Musang King (Malaysia, frozen)', 'Tawan']);
  assert.equal(grid[1].kupas?.low, 175000);
});

test('the vendors table: each quote against the market middle and our price; sorted by any column, blanks last', async () => {
  const { vendorRows, sortVendorRows } = await import('../src/lib/market');
  const p = (id: string, vendor: string, price: number, extra = {}) => ({ id, date: '2026-11-14', vendor, varietyCode: 'MK', price, unit: 'kg' as const, pricePerKg: price, ...extra });
  const rows = vendorRows(
    [p('a', 'Toko A', 150000), p('b', 'Toko B', 200000), p('c', '', 250000), p('d', 'Toko D', 175000, { form: 'kupas', unit: 'pack', pricePerKg: undefined })],
    () => 'Musang King',
    new Map([['MK', { utuh: 180000 }]])
  );
  const a = rows.find((r) => r.p.id === 'a')!;
  assert.equal(a.median, 200000);
  assert.equal(a.vsMarket, -25);
  assert.equal(a.store, 180000);
  assert.equal(a.vsStore, -16.7);
  const d = rows.find((r) => r.p.id === 'd')!;
  assert.equal(d.compare, 175000, 'a kupas pack as a 400 g box');
  assert.equal(d.vsMarket, undefined, 'the only kupas quote: nothing to compare');
  assert.deepEqual(sortVendorRows(rows, 'compare', 'desc').map((r) => r.p.id), ['c', 'b', 'd', 'a']);
  assert.deepEqual(sortVendorRows(rows, 'vendor', 'asc').map((r) => r.p.id), ['a', 'b', 'd', 'c'], 'no vendor name: last');
  assert.deepEqual(sortVendorRows(rows, 'vendor', 'desc').map((r) => r.p.id), ['d', 'b', 'a', 'c'], 'still last the other way');
});

test('same vendor, product and day: the normal price counts, whatever order prices load in (Durée, 25 Nov)', async () => {
  const { latestPerVendor } = await import('../src/lib/market');
  const p = (id: string, varietyCode: string, price: number, priceType?: any) => ({ id, date: '2026-11-25', vendor: 'Durée', varietyCode, price, unit: 'kg' as const, pricePerKg: price, ...(priceType ? { priceType } : {}) });
  // As saved before price types: four prices that look alike. The dearer is the normal one.
  const old = [p('a', 'OC', 250000), p('b', 'MK', 261250), p('c', 'OC', 280250), p('d', 'MK', 250000)];
  for (const order of [old, [...old].reverse()]) {
    const got = Object.fromEntries(latestPerVendor(order).map((x) => [x.varietyCode, x.price]));
    assert.deepEqual(got, { OC: 280250, MK: 261250 });
  }
  // With types: regular beats a promo and a bulk price even when they are dearer or come first.
  const typed = [p('e', 'OC', 250000, 'bulk'), p('f', 'OC', 300000, 'promo'), p('g', 'OC', 295000)];
  assert.equal(latestPerVendor(typed)[0].price, 295000);
});

test('what counts: regular prices and a promo by its list price; bulk and flagged prices shown, not counted (Durée, 25 Nov)', async () => {
  const { splitPrices, marketByVariety } = await import('../src/lib/market');
  const p = (id: string, varietyCode: string, price: number, extra: any = {}) => ({ id, date: '2026-11-25', vendor: 'Durée', varietyCode, price, unit: 'kg' as const, pricePerKg: price, ...extra });
  const week = [
    p('mk1', 'MK', 261250, { priceType: 'promo', listPrice: 275000, terms: 'buah ke-1 & ke-2' }),
    p('oc1', 'OC', 280250, { priceType: 'promo', listPrice: 295000, terms: 'buah ke-1 & ke-2' }),
    p('mk3', 'MK', 250000, { priceType: 'bulk', listPrice: 275000, terms: 'buah ke-3 dst' }),
    p('oc3', 'OC', 250000, { priceType: 'bulk', listPrice: 295000, terms: 'buah ke-3 dst' }),
    p('x', 'OC', 150000, { vendor: 'Toko X', flag: { reasons: [{ code: 'vendorMove', pct: -50 }] } }),
  ];
  const { reference, offers, pending } = splitPrices(week);
  assert.deepEqual(Object.fromEntries(reference.map((r) => [r.varietyCode, r.price])), { MK: 275000, OC: 295000 }, 'the normal prices');
  assert.equal(offers.length, 4, 'both promos and both bulk prices are offers');
  assert.deepEqual(pending.map((x) => x.id), ['x']);
  const groups = marketByVariety(reference, (c) => c, new Map(), offers);
  const oc = groups.find((g) => g.key.startsWith('code:OC|'))!;
  assert.equal(oc.median, 295000, 'Ochee stays the dearest');
  assert.deepEqual(oc.offer, { price: 250000, type: 'bulk' });
  const checked = splitPrices([{ ...week[4], checked: { as: 'regular' } }]);
  assert.equal(checked.reference.length, 1, 'counted once checked');
});
