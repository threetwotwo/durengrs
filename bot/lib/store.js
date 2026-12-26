// lib/store.js — the shop's fruit stock on WhatsApp (the board: src/shared/storeStock.ts). Shop staff write TOKO and
// what happened, one line each, as on the whiteboard:
//   TOKO LAKU MK 3 BT 2          sold
//   TOKO MASUK MK 10             delivered        TOKO KENDOR BT 2    half-ripe fruit put out
//   TOKO PROMO BW 1              given away       TOKO PRODUKSI MK 2  opened for Kupas/Paste
//   TOKO REJECT BT 1             thrown out       TOKO PINDAH BT 5    moved from Rumah Puri to the shop
//   TOKO OPNAME MK 7 BT 5        a count          TOKO PURI OPNAME MK 7   at Rumah Puri
//   TOKO FROZEN LAKU MK 2        frozen packs     TOKO DESSERT LAKU MOCHI 4
//   TOKO                         today's board
//   TOKO KIRIMAN Suhar           a delivery, then one line per variety with each fruit's weight (src/shared/
//   BW 3.2 3.5 2.8               storeDeliveries.ts): saved as storeDeliveries, and its fruit as "masuk"
//   MK A 2.4 2.1
// Saved right away as storeMoves (mistakes are deleted on the webapp's Stok toko page).
'use strict';
const S = require('./shared');
const R = require('./rules');

const KIND_ID = { masuk: 'masuk', kendor: 'kendor', laku: 'laku', promo: 'promo', produksi: 'produksi', reject: 'reject', pindah: 'pindah dari Puri', opname: 'dihitung' };
const CAT_ID = { fresh: '', frozen: ' (frozen)', dessert: ' (dessert)' };

const HELP = [
  '🏪 *Stok toko*',
  'Kirim TOKO lalu kejadiannya, satu baris satu kejadian:',
  '• *TOKO LAKU MK 3 BT 2*',
  '• *TOKO MASUK MK 10* · *KENDOR* · *PROMO* · *PRODUKSI* · *REJECT*',
  '• *TOKO OPNAME MK 7 BT 5* (hitung stok)',
  '• *TOKO PINDAH BT 5* (dari Puri ke toko) · *TOKO PURI OPNAME MK 7*',
  '• *TOKO FROZEN LAKU MK 2* · *TOKO DESSERT LAKU MOCHI 4*',
  '• Kiriman pemasok: *TOKO KIRIMAN Suhar* lalu satu baris per varietas dengan berat tiap buah, contoh *BW 3.2 3.5 2.8*',
  'Ketik *TOKO* saja untuk melihat stok hari ini.',
].join('\n');

async function loadMoves(db, since) {
  // Every move since a count could matter; the store's history is small (a few hundred a month).
  const snap = await db.collection('storeMoves').where('date', '>=', since).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Today's board as a WhatsApp message: the shop's fresh fruit, then frozen, desserts and Puri when they hold stock. */
function boardText(moves, date) {
  const board = S.storeBoard(moves, date);
  const part = (loc, cat, title) => {
    const rows = S.STORE_ITEMS[cat].map((i) => board.get(S.storeKey(loc, cat, i))).filter((r) => r && (r.akhir || r.awal || Object.values(r.flows).some(Boolean)));
    if (!rows.length) return '';
    const lines = rows.map((r) => {
      const f = r.flows;
      const moved = S.STORE_FLOWS.filter((k) => f[k]).map((k) => `${k} ${f[k]}`);
      if (f.pindah) moved.push(`pindah ${f.pindah}`);
      const target = loc === 'toko' && cat === 'fresh' ? S.STORE_TARGET[r.item] : undefined;
      const short = target && r.akhir < target ? ` ⚠️ target ${target}` : '';
      return `• ${r.item}: awal ${r.awal}${moved.length ? `, ${moved.join(', ')}` : ''} → *sisa ${r.akhir}*${r.diff ? ` (selisih hitung ${r.diff > 0 ? '+' : ''}${r.diff})` : ''}${short}`;
    });
    return `*${title}*\n${lines.join('\n')}`;
  };
  const parts = [part('toko', 'fresh', 'Buah utuh'), part('toko', 'frozen', 'Frozen'), part('toko', 'dessert', 'Dessert'), part('puri', 'fresh', 'Rumah Puri')].filter(Boolean);
  return `🏪 *Stok toko* (${R.dateLabel(date)})\n${parts.length ? parts.join('\n\n') : 'Belum ada catatan.'}`;
}

/** TOKO KIRIMAN: the delivery, and its fruit into the shop's stock. */
async function reportDelivery(db, d, { text, workerPhone }) {
  const date = R.todayStr();
  if (!d.supplier) return '❓ Dari siapa kirimannya? Contoh:\n*TOKO KIRIMAN Suhar*\n*BW 3.2 3.5 2.8*';
  if (!d.lines.length) return `❓ Berat buahnya tidak terbaca${d.unread.length ? ` (${d.unread.join(', ')})` : ''}. Contoh:\n*TOKO KIRIMAN ${d.supplier}*\n*BW 3.2 3.5 2.8*`;
  const at = new Date().toISOString();
  const ref = db.collection('storeDeliveries').doc();
  const batch = db.batch();
  batch.set(ref, { date, from: 'pemasok', supplier: d.supplier, lines: d.lines, rejects: [], source: 'whatsapp', ...(workerPhone ? { workerPhone } : {}), raw: String(text).slice(0, 500), at });
  d.lines.forEach((l, i) => {
    batch.set(db.collection('storeMoves').doc(), {
      date, kind: 'masuk', cat: 'fresh', item: l.item, qty: l.count, loc: 'toko', source: 'whatsapp', deliveryId: ref.id,
      note: `Kiriman ${S.supplierName(d.supplier)}`, ...(workerPhone ? { workerPhone } : {}), at: `${at.slice(0, 19)}.${String(i).padStart(3, '0')}Z`,
    });
  });
  await batch.commit();
  console.log(`Store delivery: ${d.lines.length} lines saved`);
  const lines = d.lines.map((l) => `• ${l.item}${l.grade ? ` ${l.grade}` : ''}: ${l.count} butir, ${l.totalKg.toLocaleString('id-ID')} kg`);
  const unread = d.unread.length ? `\n❓ Tidak terbaca: ${d.unread.join(', ')}` : '';
  return `✅ Kiriman ${S.supplierName(d.supplier)} dicatat, masuk stok toko:\n${lines.join('\n')}${unread}\nBuah yang gagal nanti: tandai di halaman Stok toko › Kiriman.`;
}

/** A TOKO message: saves what it says and answers with what was saved and the day's board. */
async function reportStore(db, { text, workerPhone, by }) {
  const delivery = S.parseDeliveryText(text);
  if (delivery) return reportDelivery(db, delivery, { text, workerPhone });
  const parsed = S.parseStoreText(text);
  const date = R.todayStr();
  const since = R.addDays ? R.addDays(date, -120) : '2026-01-01';
  if (!parsed) return HELP;
  if (!parsed.lines.length && !parsed.unread.length) return boardText(await loadMoves(db, since), date);
  if (!parsed.lines.length) return `❓ Tidak terbaca: ${parsed.unread.join(', ')}\n\n${HELP}`;
  const at = new Date().toISOString();
  const raw = String(text).slice(0, 300);
  const save = parsed.lines.map((l, i) => ({
    date,
    kind: l.kind,
    cat: l.cat,
    item: l.item,
    qty: l.qty,
    loc: l.kind === 'pindah' ? 'puri' : l.loc,
    source: 'whatsapp',
    ...(workerPhone ? { workerPhone } : {}),
    ...(by ? { by } : {}),
    raw,
    // Lines keep their order within the message.
    at: `${at.slice(0, 19)}.${String(i).padStart(3, '0')}Z`,
  }));
  const batch = db.batch();
  for (const s of save) batch.set(db.collection('storeMoves').doc(), s);
  await batch.commit();
  console.log(`Store report: ${save.length} moves saved`);
  const moves = [...(await loadMoves(db, since))];
  const saved = save.map((s) => `${s.item}${CAT_ID[s.cat]}${s.loc === 'puri' && s.kind !== 'pindah' ? ' di Puri' : ''} ${KIND_ID[s.kind]} ${s.qty}`);
  const unread = parsed.unread.length ? `\n❓ Tidak terbaca: ${parsed.unread.join(', ')}` : '';
  return `✅ Dicatat: ${saved.join(', ')}${unread}\n\n${boardText(moves, date)}`.slice(0, 4000);
}

module.exports = { reportStore, boardText, HELP };
