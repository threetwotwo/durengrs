// index.js — the farm's WhatsApp bot (Cloud Run): the chat webhook, the encrypted Flow endpoint, /ai-check,
// /cases-backfill and /rain-sync (the farm's daily rain, also fetched by itself after messages).
//   A tree ID ("A1") gets the tree's last photos and two buttons, each in its own message (a WhatsApp message holds
//   one Flow button): Laporan KESEHATAN and Laporan PANEN. Both open the same Flow (flows/flow.json, FLOW_ID); the
//   flow token says which screen it starts on;
//   KEBUN (or the "Hujan & Pekerjaan" button) gets the farm Flow (flows/flow-farm.json, FARM_FLOW_ID).
//   When a report Flow completes, Gemini reads the report (lib/ai.js) and the reply comes with a fresh Flow message.
//   RINGKASAN gets the day's summary (lib/summary.js); /daily-summary sends yesterday's to the workers at 06:55 WIB
//   (Cloud Scheduler job daily-summary; .github/workflows/daily-summary.yml at 07:25 as a backup).
require('dotenv').config();
const express = require('express');
const { decryptRequest, encryptResponse } = require('./lib/encryption');
const { treeGradeLines } = require('./lib/grading');
const { parseKupas, parseWeights, kupasStore } = require('./lib/kupas');
const { parseStock, reportStock, stockList, TEMPLATE: STOCK_TEMPLATE } = require('./lib/stock');
const { reportStore } = require('./lib/store');
const { byTree: cropByTree } = require('./lib/cropData');
const { getTreeById, getTreeRecord, isArchived, getLastReport } = require('./lib/trees');
const { getCollageUrl } = require('./lib/reports');
const { CONDITION_LABELS } = require('./lib/rules');
const { route, parseFlowToken, makeTreeToken, makeFarmToken, makeHarvestToken } = require('./lib/flowScreens');
const { analyzeReport, checkGemini } = require('./lib/ai');
const { backfillCases } = require('./lib/backfill');
const { syncRain } = require('./lib/rain');
const { db: fdb, admin } = require('./lib/firestore');
const { loadDay, buildSummary, sendDailySummary, dayTitle, ownSummaryDay } = require('./lib/summary');
const { todayStr, addDays } = require('./lib/rules');
const { parseCommand, priceText, looksLikePrices } = require('./lib/commands');
const { readAndSavePrices, pricesReply, fetchWhatsAppMedia, startPriceMode, inPriceMode, startReview, answerReview } = require('./lib/prices');

const app = express();
app.use(express.json());

const { AsyncLocalStorage } = require('async_hooks');
const { VERIFY_TOKEN, WHATSAPP_TOKEN, PHONE_NUMBER_ID, FLOW_ID, FARM_FLOW_ID } = process.env;
// The daily summary's WhatsApp template (WhatsApp Manager › Message templates). A name, not a secret, so it is set
// here; SUMMARY_TEMPLATE in env.yaml overrides it ("" for none).
const SUMMARY_TEMPLATE = process.env.SUMMARY_TEMPLATE ?? 'ringkasan_harian';
// A second WhatsApp number only for other vendors' prices (same Meta app and webhook). Its phone number ID is not a
// secret: set it here or in env.yaml (PRICES_PHONE_NUMBER_ID). Empty: no prices number.
const PRICES_PHONE_NUMBER_ID = process.env.PRICES_PHONE_NUMBER_ID ?? '';
// Or set from a phone by /prices-number (saved in farmMeta/pricesNumber); read again at most every 5 minutes.
let pricesNumberCache = { id: '', at: 0 };
async function pricesNumberId() {
  if (PRICES_PHONE_NUMBER_ID) return PRICES_PHONE_NUMBER_ID;
  if (Date.now() - pricesNumberCache.at < 5 * 60e3) return pricesNumberCache.id;
  const snap = await fdb.collection('farmMeta').doc('pricesNumber').get().catch(() => null);
  pricesNumberCache = { id: (snap && snap.exists && snap.data().phoneNumberId) || '', at: Date.now() };
  return pricesNumberCache.id;
}

// Replies go out from the WhatsApp number that RECEIVED the message (taken from the webhook),
// so the test number and the production number can both work. PHONE_NUMBER_ID is only the fallback.
const sendContext = new AsyncLocalStorage();

// Cloud Run injects PORT (8080) itself — never set it in env.yaml.
const PORT = process.env.PORT || 8080;

// Tree IDs and command words (KEBUN, RINGKASAN...): lib/commands.js.

// ---------- WhatsApp helpers ----------

async function sendWhatsAppMessage(payload) {
  const phoneNumberId = sendContext.getStore()?.phoneNumberId || PHONE_NUMBER_ID;
  const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const body = await resp.json();
  if (!resp.ok) console.error('WhatsApp send failed:', JSON.stringify(body));
  return body;
}

function sendText(to, text) {
  return sendWhatsAppMessage({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } });
}

// ---------- messages workers read (Indonesian) ----------

const HELP_BODY = [
  'Halo! Selamat datang di *Laporan Kebun Cilowong* 🌳',
  '',
  'Pilih salah satu:',
  '',
  '🌳 *Laporan pohon*',
  'Kirim ID pohon, contoh: *A1*. Lalu pilih:',
  '• *KESEHATAN*: foto + keterangan (bunga, buah, hama, penyakit)',
  '• *PANEN*: buah yang dipungut hari ini, ditimbang dan dinilai',
  'Langsung ke laporan panen: kirim *PANEN A1*.',
  '',
  '📦 *Barang gudang (pupuk & obat)*',
  'Setiap ambil barang: nama barang, jumlah dipakai, sisa di gudang. Contoh: *Antracol pakai 2 bungkus, sisa 3*. Ketik *GUDANG* untuk contoh lengkap, *STOK* untuk melihat sisa.',
  '',
  '📋 *Ringkasan hari ini*',
  'Kirim kata *RINGKASAN*: semua yang Anda catat hari ini.',
  '',
  '🌧️ *Hujan & pekerjaan kebun*',
  'Ketuk tombol di bawah, atau kirim kata *KEBUN*.',
].join('\n');

// Friendly guide plus one tap to the farm Flow. Falls back to plain text if buttons are refused.
async function sendHelp(to, intro) {
  const text = intro ? `${intro}\n\n${HELP_BODY}` : HELP_BODY;
  const sent = await sendWhatsAppMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text },
      action: { buttons: [{ type: 'reply', reply: { id: 'farm', title: 'Hujan & Pekerjaan' } }] },
    },
  });
  if (sent?.error) await sendText(to, text);
}

// The latest report's photos as ONE normal chat image (a collage when there are
// several), which WhatsApp lets the worker tap, zoom and save. Flow images can't be zoomed.
async function sendLastReportPhotos(to, tree) {
  try {
    const report = await getLastReport(tree);
    const url = await getCollageUrl(tree.lastReportId, report);
    if (!url) return;
    await sendWhatsAppMessage({
      messaging_product: 'whatsapp',
      to,
      type: 'image',
      image: { link: url, caption: reportCaption(tree, report) },
    });
  } catch (err) {
    console.error('Could not send report photos:', err);
  }
}

// Caption shown under the photo(s): when, what changed, and what the worker wrote.
function reportCaption(tree, report) {
  const when = formatDate(report.createdAt);
  const change = report.conditionChanged
    ? ` · ${conditionLabel(report.conditionBefore)} → ${conditionLabel(report.conditionAfter)}`
    : '';
  const photos = (report.photos || []).slice(0, 3).length;
  const lines = [`*${tree.id} — laporan terakhir*`, `${when}${change}`.trim()];
  if (report.description) lines.push('', report.description);
  lines.push('', `📷 ${photos} foto`);
  return lines.join('\n').slice(0, 1000); // WhatsApp caption limit is 1024
}

const treeHeader = (tree) => ['Pohon ' + tree.id, tree.variant, tree.block ? `Blok ${tree.block}` : null].filter(Boolean).join(' · ');

function flowMessage(to, { header, text, token, flowId, cta }) {
  return sendWhatsAppMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'flow',
      header: { type: 'text', text: header },
      body: { text },
      action: {
        name: 'flow',
        parameters: { flow_message_version: '3', flow_token: token, flow_id: flowId, flow_cta: cta, flow_action: 'data_exchange' },
      },
    },
  });
}

// Laporan KESEHATAN: photos + words (the general report). `intro`: the answer to the report just sent.
function sendTreeFlow(to, tree, intro) {
  return flowMessage(to, {
    header: treeHeader(tree),
    text: intro
      ? `${intro}\n\nKetuk tombol di bawah untuk lapor lagi untuk pohon ini. Untuk pohon lain, kirim ID-nya. Untuk hujan atau pekerjaan kebun, kirim *KEBUN*.`
      : '🩺 *Laporan KESEHATAN*\nFoto pohon, lalu tulis apa yang Anda lihat: bunga, buah, hama, penyakit.',
    token: makeTreeToken(tree.id, to),
    flowId: FLOW_ID,
    cta: 'Laporan KESEHATAN',
  });
}

// Laporan PANEN: today's fruits from this tree, each weighed and scored. `intro`: the summary of the harvest just sent.
// Opening it shows the tree's grade and where its fruit goes (lib/grading.js); after a save it is in `intro`.
async function sendHarvestFlow(to, tree, intro) {
  const grade = intro ? [] : await treeGradeLines(cropByTree, tree.id);
  return flowMessage(to, {
    header: treeHeader(tree),
    text: intro
      ? `${intro}\n\nAda buah lagi dari pohon ini? Ketuk tombol di bawah. Untuk pohon lain, kirim ID-nya.`
      : ['🧺 *Laporan PANEN*\nIsi berat, aroma, kulit, dan bentuk setiap buah yang dipungut hari ini dari pohon ini.', grade.join('\n')].filter(Boolean).join('\n\n'),
    token: makeHarvestToken(tree.id, to),
    flowId: FLOW_ID,
    cta: 'Laporan PANEN',
  });
}

function sendFarmFlow(to, intro) {
  return sendWhatsAppMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'flow',
      header: { type: 'text', text: 'Catatan Kebun' },
      body: { text: intro ? `${intro}\n\nKetuk tombol di bawah untuk mencatat lagi. Untuk laporan pohon, kirim ID pohon, contoh: *A1*.` : 'Catat curah hujan atau pekerjaan kebun yang sudah selesai. Ketuk tombol di bawah.' },
      action: {
        name: 'flow',
        parameters: {
          flow_message_version: '3',
          flow_token: makeFarmToken(to),
          flow_id: FARM_FLOW_ID,
          flow_cta: 'Buka Catatan Kebun',
          flow_action: 'navigate',
          flow_action_payload: { screen: 'FARM_HOME' },
        },
      },
    },
  });
}

// WhatsApp greys out a Flow message once it has been completed ("Response sent"), so after every
// finished report we hand the worker a fresh one instead of making them type the ID again.
async function reopenAfterCompletion(to, message) {
  let r = {};
  try {
    r = JSON.parse(message.interactive?.nfm_reply?.response_json || '{}') || {};
  } catch (_) {}
  const { kind, treeId } = parseFlowToken(r.flow_token);
  const saved = r.saved !== false && r.saved !== 'false'; // a Flow published before `saved` existed doesn't send it
  const reportId = typeof r.report_id === 'string' ? r.report_id : '';
  const thanks = saved ? '✅ Terima kasih, laporan sudah tersimpan.' : '⚠️ Laporan belum tersimpan. Coba lagi lewat tombol di bawah, atau kirim ID pohon lain.';
  if (kind === 'report' && treeId) {
    const tree = await getTreeById(treeId);
    if (tree) {
      // Gemini reads the photos and words before the answer (Cloud Run throttles work left after the response).
      const ai = saved && reportId ? await analyzeReport(reportId, { tree, workerPhone: to }) : null;
      return sendTreeFlow(to, tree, ai ? `✅ Laporan tersimpan.\n\n${ai}`.slice(0, 850) : thanks);
    }
  }
  if (kind === 'harvest' && treeId) {
    const tree = await getTreeById(treeId);
    const summary = typeof r.message === 'string' ? r.message : '';
    if (tree) {
      if (!saved) return sendHarvestFlow(to, tree, '⚠️ Panen belum tersimpan. Coba lagi lewat tombol di bawah.');
      const text = `✅ Panen tersimpan.\n\n${summary}`.trim();
      // A long one (each fruit's band) goes whole as its own message; the button then follows with a short line.
      if (text.length <= 850) return sendHarvestFlow(to, tree, text);
      await sendText(to, text);
      return sendHarvestFlow(to, tree, '✅ Panen tersimpan (rincian di atas).');
    }
  }
  if (kind === 'farm' && FARM_FLOW_ID) return sendFarmFlow(to, thanks);
  return sendHelp(to, thanks);
}

const kupas = kupasStore(fdb, cropByTree, async (id) => {
  const tree = await getTreeRecord(id);
  return tree && !isArchived(tree) ? tree : null;
});
async function handleStock(to, typed, stock) {
  try {
    if (stock.word === 'GUDANG' && !stock.rest) return sendText(to, STOCK_TEMPLATE);
    if (!/\d/.test(stock.rest)) return sendText(to, await stockList(fdb, stock.rest));
    return sendText(to, await reportStock(fdb, { text: typed, type: stock.type, workerPhone: to }));
  } catch (err) {
    console.error('Stock report failed:', err);
    return sendText(to, 'Laporan stok belum bisa dibaca. Coba lagi sebentar lagi.');
  }
}

async function handleKupas(to, cmd) {
  try {
    return sendText(to, await kupas.start(to, cmd));
  } catch (err) {
    console.error('Kupas start failed:', err);
    return sendText(to, 'Laporan KUPAS belum bisa dibuka. Coba lagi sebentar lagi.');
  }
}

async function openFarmFlow(to) {
  if (!FARM_FLOW_ID) {
    console.error('FARM_FLOW_ID is not set');
    return sendText(to, 'Catatan kebun belum aktif. Mohon hubungi pemilik kebun.');
  }
  const sent = await sendFarmFlow(to);
  if (sent?.error) await sendText(to, 'Formulir catatan kebun belum bisa dibuka saat ini. Coba lagi sebentar lagi.');
}

const seenMessages = new Set();

// ---------- daily summary (lib/summary.js) ----------

// WhatsApp lets a business send free text only within 24 hours of the person's last message; we keep the time of
// each number's last message (chatSeen/{phone}) to know which way the summary can go.
const WINDOW_MS = 23.5 * 3600e3;
async function noteSeen(phone) {
  try {
    await fdb.collection('chatSeen').doc(String(phone)).set({ at: admin.firestore.FieldValue.serverTimestamp() });
  } catch (err) {
    console.error('chatSeen write failed:', err.message);
  }
}
async function lastSeen(phone) {
  const snap = await fdb.collection('chatSeen').doc(String(phone)).get().catch(() => null);
  const at = snap && snap.exists ? snap.data().at : null;
  return at && typeof at.toMillis === 'function' ? at.toMillis() : 0;
}

// Prices from other vendors: read by Gemini, saved, and each one read back so the sender can check it.
// "HARGA TES ..." (a typed text, or a picture with that caption): read only, nothing saved, to check the reading.
async function handlePrices(to, { imageId, text, hint, auto = false }) {
  if (!process.env.GEMINI_API_KEY) return sendText(to, 'Pembacaan harga belum aktif. Mohon hubungi pemilik kebun.');
  const test = /^\s*(TES|TEST)\b/i;
  const dry = test.test(text || '') || test.test(hint || '');
  if (dry) {
    text = text ? text.replace(test, '').trim() : text;
    hint = (hint || '').replace(test, '').trim();
  }
  try {
    const image = imageId ? await fetchWhatsAppMedia(imageId, WHATSAPP_TOKEN) : null;
    const saved = await readAndSavePrices({ image, text: text || undefined, hint, workerPhone: to, dry });
    // Not asked for (no HARGA) and no price in it: the ordinary help, as before.
    if (auto && !saved.length) return sendHelp(to, imageId ? 'Maaf, saya hanya bisa membaca teks dan harga. Foto pohon dikirim lewat formulir laporan pohon.' : undefined);
    await sendText(to, pricesReply(saved, { dry }));
    // Doubtful prices (far from the vendor's usual, a fixed-price vendor changed...): asked one by one, 1-4.
    const ask = dry ? '' : await startReview(to, saved).catch((e) => (console.error('Price review not started:', e.message), ''));
    if (ask) return sendText(to, ask);
  } catch (err) {
    console.error('Price reading failed:', err);
    return sendText(to, 'Maaf, harga belum bisa dibaca sekarang. Coba kirim lagi sebentar lagi.');
  }
}

// A vendor's message to the prices number: a picture (with its caption) or a text, read for prices, no reply.
async function handleVendorPrices(from, vendorName, message) {
  if (!process.env.GEMINI_API_KEY) return;
  try {
    const isImage = message.type === 'image' && message.image?.id;
    const text = message.type === 'text' ? message.text?.body || '' : '';
    if (!isImage && text.trim().length < 6) return; // stickers, voice notes, "ok"
    const image = isImage ? await fetchWhatsAppMedia(message.image.id, WHATSAPP_TOKEN) : null;
    const hint = [vendorName && `Penjual: ${vendorName}`, isImage ? message.image.caption : ''].filter(Boolean).join('. ');
    const saved = await readAndSavePrices({ image, text: text || undefined, hint, vendorPhone: from, vendorName });
    console.log(`Vendor prices from ${vendorName || 'a vendor'}: ${saved.length} read`);
  } catch (err) {
    console.error('Vendor price reading failed:', err);
  }
}

// RINGKASAN: today's summary; in the morning, while the worker has recorded nothing yet today, yesterday's (lib/summary.js).
async function sendOwnSummary(to) {
  const today = todayStr();
  let data = await loadDay(today);
  const date = ownSummaryDay(data, today, to);
  if (date !== today) data = await loadDay(date);
  const me = data.workers.find((w) => String(w.phone || w.id).replace(/\D/g, '') === to) || {};
  return sendText(to, buildSummary(data, date, to, Date.now(), me.name || '', { prices: me.prices === true }).slice(0, 4000));
}

// One worker's summary: free text inside the 24-hour window, else the approved template (when SUMMARY_TEMPLATE is set).
async function deliverSummary(to, text, line, date = todayStr()) {
  if (Date.now() - (await lastSeen(to)) < WINDOW_MS) {
    const r = await sendText(to, text.slice(0, 4000));
    return r?.error ? { ok: false, via: 'text', error: r.error.message } : { ok: true, via: 'text' };
  }
  if (!SUMMARY_TEMPLATE) return { ok: false, via: 'none', error: 'no message from this number in 24 hours, and SUMMARY_TEMPLATE is not set' };
  const r = await sendWhatsAppMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: SUMMARY_TEMPLATE,
      language: { code: 'id' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: dayTitle(date) }, { type: 'text', text: line.slice(0, 900) }] }],
    },
  });
  return r?.error ? { ok: false, via: 'template', error: r.error.message } : { ok: true, via: 'template' };
}

// ---------- Regular WhatsApp webhook (incoming messages) ----------

app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  // Do the work BEFORE answering. On Cloud Run (request-based billing) the CPU is
  // throttled as soon as the response is sent, so work left running afterwards
  // stalls until the next incoming request, which is what caused replies to
  // arrive late and in pairs. Duplicate deliveries are filtered by message id.
  try {
    const phoneNumberId = req.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
    await sendContext.run({ phoneNumberId }, () => handleIncomingMessage(req.body));
  } catch (err) {
    console.error('Failed to process webhook payload:', err);
  }
  // The farm's daily rain, at most every few hours, after the worker has their answer (lib/rain.js).
  if (req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.length) await syncRain();
  res.sendStatus(200);
});

async function handleIncomingMessage(body) {
  const message = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!message) return; // delivery/read receipts

  // WhatsApp re-delivers webhooks it thinks failed; don't answer the same message twice.
  if (seenMessages.has(message.id)) return;
  seenMessages.add(message.id);
  if (seenMessages.size > 500) seenMessages.delete(seenMessages.values().next().value);

  const to = message.from;

  // The prices number (PRICES_PHONE_NUMBER_ID): vendors send or broadcast their price lists to it. Every picture or
  // text is read for prices and saved quietly; the vendor gets no reply, nothing else happens there.
  const atNumber = body.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  const pricesId = atNumber ? await pricesNumberId() : '';
  if (pricesId && atNumber === pricesId) {
    const vendorName = body.entry?.[0]?.changes?.[0]?.value?.contacts?.[0]?.profile?.name || '';
    return handleVendorPrices(to, vendorName, message);
  }

  await noteSeen(to);

  // The "Hujan & Pekerjaan" button.
  if (message.type === 'interactive') {
    if (message.interactive?.button_reply?.id === 'farm') return openFarmFlow(to);
    if (message.interactive?.type === 'nfm_reply') return reopenAfterCompletion(to, message);
    return;
  }

  // Other vendors' prices (lib/prices.js): a screenshot with HARGA in its caption, or sent within 15 minutes of HARGA.
  if (message.type === 'image' && message.image?.id) {
    const caption = message.image.caption || '';
    // Any picture in the chat (tree photos go through the report form): read for prices; nothing read, the usual help.
    return handlePrices(to, { imageId: message.image.id, hint: caption, auto: priceText(caption) === null && parseCommand(caption).kind !== 'prices' });
  }

  // Photos, voice notes, stickers...: explain where photos belong instead of staying silent.
  if (message.type !== 'text') {
    return sendHelp(to, 'Maaf, saya hanya bisa membaca teks. Foto dikirim lewat formulir laporan pohon.');
  }

  // Case, spaces and small typos don't matter (lib/commands.js): "a1", "ringkasan", "Ringakasan", "kebon".
  const typed = message.text?.body || '';
  // An answer to "Cek harga" (1 Normal · 2 Promo · 3 Beli banyak · 4 Salah baca) while one is open (lib/prices.js).
  const reviewed = await answerReview(to, typed).catch((e) => (console.error('Price review answer failed:', e.message), null));
  if (reviewed) return sendText(to, reviewed);
  // Laporan KUPAS (lib/kupas.js): "KUPAS A6", then the boxes' weights ("400 410 395").
  const kupasCmd = parseKupas(typed);
  if (kupasCmd) return handleKupas(to, kupasCmd);
  const boxWeights = parseWeights(typed);
  if (boxWeights) {
    const open = await kupas.open(to);
    if (open) return sendText(to, await kupas.saveWeights(to, open, boxWeights));
  }
  // The shop's fruit stock (lib/store.js): "TOKO LAKU MK 3 BT 2", "TOKO OPNAME …", "TOKO".
  if (/^toko\b/i.test(typed.trim())) {
    return sendText(to, await reportStore(fdb, { text: typed, workerPhone: to }).catch((e) => (console.error('Store report failed:', e.message), 'Maaf, laporan toko gagal disimpan. Coba kirim lagi.')));
  }
  // The warehouse's pupuk and obat (lib/stock.js): "Antracol pakai 2 bungkus sisa 3", "MASUK …", "GUDANG", "STOK".
  const stock = parseStock(typed);
  if (stock && (/\d/.test(stock.rest) || /^(STOK|STOCK|GUDANG)$/.test(stock.word))) return handleStock(to, typed, stock);
  const typedPrices = priceText(typed);
  if (typedPrices) return handlePrices(to, { text: typedPrices, hint: typedPrices });
  const command = parseCommand(typed);
  if (command.kind === 'prices') {
    await startPriceMode(to);
    return sendText(
      to,
      '💰 Kirim screenshot atau teks harga durian dari penjual lain (status WA, katalog, Instagram, Facebook) dalam 15 menit ke depan. Tulis nama tokonya di keterangan foto jika tidak terlihat di gambar.'
    );
  }
  if (command.kind === 'help' && (looksLikePrices(typed) || (await inPriceMode(to)))) return handlePrices(to, { text: typed, hint: typed, auto: true });
  if (command.kind === 'farm') return openFarmFlow(to);
  if (command.kind === 'summary') return sendOwnSummary(to);
  if (command.kind !== 'tree' && command.kind !== 'harvest') return sendHelp(to);
  const compact = command.id;

  // Check first, so a typo gets a plain reply instead of a Flow with no
  // tree behind it (and a button that can't work).
  const tree = await getTreeRecord(compact);
  if (isArchived(tree)) {
    await sendText(to, `Pohon ${compact} sudah tidak aktif (diarsipkan), jadi tidak bisa dilaporkan lagi.\nJika ini keliru, hubungi pemilik kebun.`);
    return;
  }
  if (!tree) {
    await sendText(
      to,
      `Pohon ${compact} tidak ditemukan. 🤔\nPeriksa huruf blok dan nomornya, lalu kirim lagi. Contoh: *A1* atau *B12*.`
    );
    return;
  }

  // PANEN A0: only Laporan PANEN (with the tree's band and what to do with its fruit).
  if (command.kind === 'harvest') {
    const harvest = await sendHarvestFlow(to, tree);
    if (harvest?.error) await sendText(to, `Pohon ${tree.id}: formulir panen belum bisa dibuka saat ini. Coba lagi sebentar lagi.`);
    return;
  }

  await sendLastReportPhotos(to, tree); // zoomable; the buttons come last so they sit at the bottom
  const sent = await sendTreeFlow(to, tree);
  const harvest = sent?.error ? null : await sendHarvestFlow(to, tree);
  // If WhatsApp rejects a Flow (wrong id, Flow unpublished...) the worker should not be left in silence.
  if (sent?.error || harvest?.error) {
    await sendText(to, `Pohon ${tree.id}: formulir laporan belum bisa dibuka saat ini. Coba lagi sebentar lagi.`);
  }
}

// Manual triggers, for testing without texting. /send-tree-lookup is the older name of /send-tree-flow.
app.post(['/send-tree-flow', '/send-tree-lookup'], async (req, res) => {
  const { to, treeId } = req.body;
  if (!to || !treeId) return res.status(400).json({ error: 'Need "to" and "treeId"' });

  const tree = await getTreeById(treeId.toUpperCase());
  if (!tree) return res.status(404).json({ error: `Pohon ${treeId} tidak ditemukan` });
  res.json({ kesehatan: await sendTreeFlow(to, tree), panen: await sendHarvestFlow(to, tree) });
});

// The daily summary: https://<service>/daily-summary?token=<VERIFY_TOKEN>, called every morning at 06:55 WIB with
// &date=yesterday (Cloud Scheduler job daily-summary; the GitHub workflow at 07:25 as a backup): every worker on the Workers page whose switch is on gets theirs
// (once per day summarised, retries are skipped). &date=YYYY-MM-DD for another day (default today); &to=628… sends to
// one number only (a test), &dry=1 shows the messages without sending anything.
// The prices number, set up from a phone: https://<service>/prices-number?token=<VERIFY_TOKEN>&id=<phone number ID>&pin=<6 digits>
// registers the number with WhatsApp (the bot's own token) and makes it the prices number; &off=1 stops it.
app.get('/prices-number', async (req, res) => {
  if (!VERIFY_TOKEN || req.query.token !== VERIFY_TOKEN) return res.sendStatus(403);
  const ref = fdb.collection('farmMeta').doc('pricesNumber');
  try {
    if (req.query.off === '1') {
      await ref.delete();
      pricesNumberCache = { id: '', at: Date.now() };
      return res.json({ ok: true, prices_number: 'off' });
    }
    const id = String(req.query.id || '').trim();
    const pin = String(req.query.pin || '').trim();
    if (!/^\d{6,20}$/.test(id)) return res.status(400).json({ ok: false, error: 'id: the Phone number ID (digits) from API Setup' });
    if (id === PHONE_NUMBER_ID) return res.status(400).json({ ok: false, error: 'that is the main bot number' });
    let registered = 'skipped (no pin)';
    if (pin) {
      if (!/^\d{6}$/.test(pin)) return res.status(400).json({ ok: false, error: 'pin: 6 digits' });
      const r = await fetch(`https://graph.facebook.com/v21.0/${id}/register`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', pin }),
      }).then((x) => x.json());
      if (r.error) return res.status(400).json({ ok: false, step: 'register', error: r.error.message });
      registered = 'ok';
    }
    await ref.set({ phoneNumberId: id, at: admin.firestore.FieldValue.serverTimestamp() });
    pricesNumberCache = { id, at: Date.now() };
    res.json({ ok: true, registered, prices_number: id, next: 'Send a price screenshot to the new number, then open Harga pasar.' });
  } catch (err) {
    console.error('Prices number setup failed:', err);
    res.status(500).json({ ok: false, error: String(err.message || err).slice(0, 300) });
  }
});

app.get('/daily-summary', async (req, res) => {
  if (!VERIFY_TOKEN || req.query.token !== VERIFY_TOKEN) return res.sendStatus(403);
  try {
    const today = todayStr();
    const q = String(req.query.date || '');
    const date = q === 'yesterday' ? addDays(today, -1) : /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= today ? q : today;
    const result = await sendDailySummary({ date, to: req.query.to, dry: req.query.dry === '1', send: deliverSummary });
    console.log(`Daily summary ${result.date}: ${(result.sent || []).map((r) => `${r.to}:${r.ok ? r.via : r.skipped || r.error || 'dry'}`).join(' ') || result.note}`);
    res.json(result);
  } catch (err) {
    console.error('Daily summary failed:', err);
    res.status(500).json({ error: String(err.message || err).slice(0, 400) });
  }
});

// Open https://<service>/ai-check?token=<VERIFY_TOKEN> in a browser: says whether the Gemini key and model work.
app.get('/ai-check', async (req, res) => {
  if (!VERIFY_TOKEN || req.query.token !== VERIFY_TOKEN) return res.sendStatus(403);
  res.json(await checkGemini());
});

// Open https://<service>/rain-sync?token=<VERIFY_TOKEN> in a browser: fetches the farm's daily rain now (lib/rain.js).
app.get('/rain-sync', async (req, res) => {
  if (!VERIFY_TOKEN || req.query.token !== VERIFY_TOKEN) return res.sendStatus(403);
  res.json(await syncRain({ force: true }));
});

// Open https://<service>/cases-backfill?token=<VERIFY_TOKEN> in a browser: what problems older reports would file
// (add &apply=1 to file them, &days=60 to look further back). See lib/backfill.js.
app.get('/cases-backfill', async (req, res) => {
  if (!VERIFY_TOKEN || req.query.token !== VERIFY_TOKEN) return res.sendStatus(403);
  try {
    res.json(await backfillCases({ days: req.query.days, apply: req.query.apply === '1' }));
  } catch (err) {
    console.error('Cases backfill failed:', err);
    res.status(500).json({ error: String(err.message || err).slice(0, 400) });
  }
});

app.post('/send-farm-flow', async (req, res) => {
  const { to } = req.body;
  if (!to) return res.status(400).json({ error: 'Need "to"' });
  res.json(await sendFarmFlow(to));
});

// ---------- Flow data endpoint (the encrypted contract) ----------

app.post('/flow-endpoint', async (req, res) => {
  let decrypted;
  try {
    decrypted = decryptRequest(req.body);
  } catch (err) {
    console.error('Decryption failed:', err);
    return res.sendStatus(421); // tells WhatsApp to re-fetch the public key
  }

  const { payload, aesKey, iv } = decrypted;
  console.log(
    `Flow endpoint: action=${payload.action} screen=${payload.screen ?? '-'} flow_token=${payload.flow_token ?? '-'} dataKeys=${Object.keys(payload.data || {}).join(',') || '-'}`
  );

  try {
    const response = await buildResponse(payload);
    res.status(200).type('text/plain').send(encryptResponse(response, aesKey, iv));
  } catch (err) {
    console.error('Flow endpoint handler failed:', err);
    res.sendStatus(500);
  }
});

async function buildResponse(payload) {
  const { action, screen, flow_token } = payload;

  if (action === 'ping') return { data: { status: 'active' } };

  const { kind, treeId, workerPhone } = parseFlowToken(flow_token);
  // Screens live in lib/flowScreens.js, checks in lib/rules.js.
  return route({ kind, action, screen, data: payload.data, flowToken: flow_token, treeId, workerPhone });
}

// ---------- small helpers for the chat messages ----------

function conditionLabel(condition) {
  return CONDITION_LABELS[condition] || 'Belum dinilai';
}

function formatDate(ts) {
  if (!ts?.toDate) return '';
  return ts.toDate().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
