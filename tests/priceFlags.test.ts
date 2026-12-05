// Doubts about vendors' prices (src/shared/priceFlags.ts): far from the vendor's usual, a fixed-price vendor
// changing, a variety cheaper than one it is usually dearer than; offers are never flagged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { priceFlags, regularPerKg, vendorKey } from '../src/shared/priceFlags';

const P = (vendor: string, varietyCode: string, price: number, date: string, extra: any = {}) => ({ vendor, varietyCode, price, unit: 'kg', pricePerKg: price, date, ...extra });
// The last weeks: Ochee (OC) is the dearest, near 295k at the fixed-price vendor; Musang King (MK) near 270k.
const history = [
  P('Kebun Ochee', 'OC', 295000, '2026-11-02'), P('Kebun Ochee', 'OC', 295000, '2026-11-16'),
  P('Durée', 'OC', 295000, '2026-11-10'), P('Durée', 'MK', 275000, '2026-11-10'),
  P('Sentosa', 'MK', 265000, '2026-11-12'), P('Sentosa', 'OC', 300000, '2026-11-12'),
];

test('vendor keys: case, accents and spaces ignored', () => {
  assert.equal(vendorKey('Durée PIK'), vendorKey('duree pik'));
});

test('a bulk price misread as regular is flagged: far from the vendor usual, and under Musang King from the same message', () => {
  const mk = P('Durée', 'MK', 261250, '2026-11-25', { priceType: 'promo', listPrice: 275000 });
  const oc = P('Durée', 'OC', 250000, '2026-11-25');
  const flags = priceFlags(oc, history, [mk, oc]);
  assert.deepEqual(flags.map((f) => f.code), ['vendorMove', 'orderFlip']);
  assert.equal(flags[0].pct, -15);
  assert.equal(flags[1].below, 'MK');
});

test('offers are never flagged; a promo counts by its list price', () => {
  assert.deepEqual(priceFlags(P('Durée', 'OC', 250000, '2026-11-25', { priceType: 'bulk', listPrice: 295000 }), history), []);
  const promo = P('Durée', 'OC', 280250, '2026-11-25', { priceType: 'promo', listPrice: 295000 });
  assert.equal(regularPerKg(promo), 295000);
  assert.deepEqual(priceFlags(promo, history), []);
});

test('a fixed-price vendor: any change of 2% or more', () => {
  const fixed = new Set([vendorKey('Kebun Ochee')]);
  assert.deepEqual(priceFlags(P('Kebun Ochee', 'OC', 305000, '2026-11-25'), history, [], fixed).map((f) => [f.code, f.pct]), [['fixedVendor', 3]]);
  assert.deepEqual(priceFlags(P('Kebun Ochee', 'OC', 305000, '2026-11-25'), history), [], 'not fixed: 3% is normal');
  assert.deepEqual(priceFlags(P('Kebun Ochee', 'OC', 296000, '2026-11-25'), history, [], fixed), []);
});

test('no history for the vendor: nothing to compare, nothing flagged', () => {
  assert.deepEqual(priceFlags(P('Toko Baru', 'OC', 150000, '2026-11-25'), history), []);
});
