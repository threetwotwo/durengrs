// lib/window.js — read back on Laporan PANEN when a tree's fruit needs QC before the store (src/shared/harvestWindow):
//   picked outside its variety's good harvest window (too early or too late in the tree's season), once the variety
//   has enough outcomes to know it; or the tree's fruit has failed in the store this season (2+ and a fifth or more).
// The windows come from every fruit's outcome (graded, or failed in the store), worked out at most every 6 hours.
'use strict';
const S = require('./shared');
const G = require('./grading');
const R = require('./rules');

const TTL_MS = 6 * 60 * 60 * 1000;
let cache = null;

/** Every variety's good window, and the season's harvests and failures, from Firestore (cached 6 hours). */
async function loadWindows(db, today) {
  if (cache && cache.until > Date.now()) return cache;
  const since = R.addDays(today, -400);
  const [h, g, f, t] = await Promise.all([
    db.collection('harvests').where('date', '>=', since).get(),
    db.collection('treeGrades').get(),
    db.collection('fruitFeedback').where('openedDate', '>=', since).get(),
    db.collection('trees').get(),
  ]);
  const harvests = h.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.treeId);
  const grades = new Map(g.docs.map((d) => [d.id, G.sampleTotal(d.data()).grade]));
  const variety = new Map(t.docs.map((d) => [d.id, d.data().variant]));
  const feedback = f.docs.map((d) => ({ id: d.id, ...d.data() }));
  const stats = S.windowStats(S.fruitOutcomes(harvests, (id) => variety.get(id), (id) => grades.get(id), feedback));
  cache = { until: Date.now() + TTL_MS, windows: new Map(stats.map((s) => [s.variety, s.window])), harvests, feedback, grades };
  return cache;
}

/**
 * The lines for a harvest just saved: outside the good window, and/or the tree to QC again. [] when neither (or
 * when it can't be worked out: a failed read says nothing rather than a wrong warning).
 */
async function windowLines(db, tree, today, { load = loadWindows } = {}) {
  try {
    const c = await load(db, today);
    const out = [];
    const days = [...c.harvests.filter((x) => x.treeId === tree.id).map((x) => x.date), today];
    const day = S.seasonDay(today, days);
    const w = c.windows.get(tree.variant);
    const where = S.outsideWindow(day, w);
    if (where)
      out.push(`⚠️ Hari ke-${day} musim pohon ${tree.id}: ${where === 'early' ? 'masih terlalu awal' : 'sudah lewat'} masa panen bagus ${tree.variant} (hari ${w.from}-${w.to}). *Pisahkan untuk QC dulu.*`);
    const k = S.treeKpi(tree.id, c.harvests, (id) => c.grades.has(id), c.feedback);
    if (k.recheck) out.push(`⚠️ Pohon ${tree.id}: ${k.failed} buah gagal di toko musim ini. *QC dulu sebelum dijual.*`);
    return out;
  } catch (err) {
    console.error('Harvest window read failed:', err.message);
    return [];
  }
}

const clearWindowCache = () => {
  cache = null;
};

module.exports = { windowLines, loadWindows, clearWindowCache };
