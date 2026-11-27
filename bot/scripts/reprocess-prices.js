// scripts/reprocess-prices.js — re-reads the last weeks' price messages (their saved text or screenshot) with the
// price kinds (promo, bulk, PO; lib/prices.js) and adds to each saved price its kind, normal (list) price and
// condition. Matched by variety, form and price; nothing is added or deleted. Prints vendors and counts only.
//   node scripts/reprocess-prices.js [days] [apply]     without apply: shows what would change
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
for (const line of fs.readFileSync(path.join(root, 'env.yaml'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+):\s*(.*)$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE = path.join(root, 'service-account.json');
const { db, getBucket } = require('../lib/firestore');
const R = require('../lib/rules');
const { readAndSavePrices } = require('../lib/prices');

const norm = (x) => String(x || '').toLowerCase().replace(/^durian\s+/, '').replace(/[^a-z0-9]/g, '');

async function main() {
  const days = Number(process.argv.find((a) => /^\d+$/.test(a))) || 21;
  const apply = process.argv.includes('apply');
  const snap = await db.collection('marketPrices').where('date', '>=', R.addDays(R.todayStr(), -days)).get();
  const batches = new Map();
  for (const d of snap.docs) {
    const p = { id: d.id, ...d.data() };
    if (p.category === 'olahan' || p.priceType || p.checked) continue;
    const k = p.batchId || p.id;
    batches.set(k, [...(batches.get(k) || []), p]);
  }
  console.log(`${batches.size} messages to re-read from the last ${days} days${apply ? '' : ' (dry run)'}`);
  let changed = 0;
  for (const [, list] of batches) {
    const first = list[0];
    let image = null;
    if (first.photo?.path) {
      try {
        const [buffer] = await getBucket().file(first.photo.path).download();
        image = { buffer, mime: 'image/jpeg' };
      } catch (e) {
        console.log(`  ${first.vendor || 'a vendor'}: screenshot not found, skipped`);
        continue;
      }
    }
    if (!image && !first.raw) continue;
    let read;
    try {
      read = await readAndSavePrices({ image, text: first.raw, hint: first.vendor ? `Penjual: ${first.vendor}` : '', vendorName: first.vendor, today: first.date, dry: true });
    } catch (e) {
      console.log(`  ${first.vendor || 'a vendor'}: not read (${e.message})`);
      continue;
    }
    const typed = read.filter((r) => r.priceType);
    if (!typed.length) continue;
    for (const p of list) {
      const hit = typed.find(
        (r) => (r.varietyCode ? r.varietyCode === p.varietyCode : norm(r.variety) === norm(p.variety)) && (r.form || 'utuh') === (p.form || 'utuh') && Math.abs(r.price - p.price) <= p.price * 0.01
      );
      if (!hit) continue;
      const patch = { priceType: hit.priceType, ...(hit.listPrice ? { listPrice: hit.listPrice } : {}), ...(hit.terms ? { terms: hit.terms } : {}) };
      console.log(`  ${p.date} ${p.vendor || '—'} · ${p.variety} Rp${p.price.toLocaleString('id-ID')} -> ${hit.priceType}${hit.listPrice ? `, normal Rp${hit.listPrice.toLocaleString('id-ID')}` : ''}${hit.terms ? ` (${hit.terms})` : ''}`);
      changed++;
      if (apply) await db.collection('marketPrices').doc(p.id).update(patch);
    }
  }
  console.log(`${changed} prices ${apply ? 'updated' : 'would be updated'}.`);
}
main().then(() => process.exit(0), (e) => (console.error(e.message), process.exit(1)));
