// scripts/tree-changes.js: a field update to the tree list (bot/data/tree-changes.json), as the webapp would save it.
//   thin:    trees cut down for thinning (penjarangan). They are archived with reason "removed", never deleted, so
//            their reports, harvests and photos stay.
//   replant: gap fills (tambal sulam) with a new variety. A spot whose tree has no harvests is updated in place
//            (variety, planting date, condition reset); one with harvests is left for a decision (its history must
//            not show under the new variety).
// Every change is logged in treeEdits, as the webapp does.
//   node scripts/tree-changes.js [apply]     without apply: show the trees and what would change
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
for (const line of fs.readFileSync(path.join(root, 'env.yaml'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+):\s*(.*)$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE = path.join(root, 'service-account.json');
const { db, admin } = require('../lib/firestore');

const day = (ts) => (ts && ts.toDate ? ts.toDate().toISOString().slice(0, 10) : ts || '-');

async function look(id) {
  const snap = await db.collection('trees').doc(id).get();
  const [h, r] = await Promise.all([
    db.collection('harvests').where('treeId', '==', id).get(),
    db.collection('reports').where('treeId', '==', id).get(),
  ]);
  const d = snap.exists ? snap.data() : null;
  const fruits = h.docs.reduce((n, x) => n + ((x.data().items || []).length || x.data().fruits || 0), 0);
  console.log(
    d
      ? `${id}: ${d.active === false ? `ARCHIVED (${d.archivedReason})` : 'active'}, variety ${d.variant || '-'}, planted ${day(d.datePlanted)}, condition ${d.condition || '-'}; ${h.size} harvests (${fruits} fruit), ${r.size} reports`
      : `${id}: NOT FOUND`
  );
  return { ref: snap.ref, d, harvests: h.size };
}

async function main() {
  const apply = process.argv[2] === 'apply';
  const plan = JSON.parse(fs.readFileSync(path.join(root, 'data/tree-changes.json'), 'utf8'));
  const variants = new Set((await db.collection('variants').get()).docs.map((x) => x.id));
  console.log(`variety ${plan.replant.variant}: ${variants.has(plan.replant.variant) ? 'in the catalog' : 'NOT in the catalog'} (catalog: ${[...variants].join(', ')})`);
  const now = admin.firestore.FieldValue.serverTimestamp();

  console.log('\nThinning (archive, reason removed):');
  for (const id of plan.thin) {
    const t = await look(id);
    if (!t.d || t.d.active === false) continue;
    console.log(`  -> archive ${id}`);
    if (!apply) continue;
    const b = db.batch();
    b.update(t.ref, { active: false, archivedAt: now, archivedReason: 'removed', archivedNote: `Ditebang untuk penjarangan (${plan.date})`, dateUpdated: now });
    b.set(db.collection('treeEdits').doc(), { treeId: id, changes: { active: { from: true, to: false } }, reason: 'removed', note: plan.source, source: 'script', at: now });
    await b.commit();
    console.log('     saved');
  }

  console.log(`\nReplanting with ${plan.replant.variant} (tambal sulam):`);
  for (const id of plan.replant.trees) {
    const t = await look(id);
    if (!t.d) continue;
    if (t.harvests > 0) {
      console.log(`  -> SKIPPED: ${id} has harvests; needs a decision (new ID or keep history under the old variety)`);
      continue;
    }
    if (!variants.has(plan.replant.variant)) {
      console.log(`  -> SKIPPED: variety ${plan.replant.variant} not in the catalog`);
      continue;
    }
    const changes = {
      variant: { from: t.d.variant || null, to: plan.replant.variant },
      datePlanted: { from: day(t.d.datePlanted), to: plan.date },
      ...(t.d.active === false ? { active: { from: false, to: true } } : {}),
    };
    console.log(`  -> update ${id}: ${JSON.stringify(changes)}`);
    if (!apply) continue;
    const b = db.batch();
    b.update(t.ref, {
      variant: plan.replant.variant,
      datePlanted: admin.firestore.Timestamp.fromDate(new Date(`${plan.date}T00:00:00+07:00`)),
      condition: 'not_assessed',
      active: true,
      archivedAt: admin.firestore.FieldValue.delete(),
      archivedReason: admin.firestore.FieldValue.delete(),
      archivedNote: admin.firestore.FieldValue.delete(),
      replantedNote: `Tambal sulam ${plan.date}: diganti ${plan.replant.variant} (sebelumnya ${t.d.variant || '-'})`,
      dateUpdated: now,
    });
    b.set(db.collection('treeEdits').doc(), { treeId: id, changes, reason: 'replanted', note: plan.source, source: 'script', at: now });
    await b.commit();
    console.log('     saved');
  }
}
main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
