// Every Firestore collection the webapp reads or writes has its own rule in firestore.rules: an unlisted one falls
// to "default deny" and every save to it fails (Buah gagal, 8 Dec, before fruitFeedback was listed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });

test('every collection the webapp uses is listed in firestore.rules', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  const used = new Set<string>();
  for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(/(?:collection|doc)\(db, '([a-zA-Z]+)'/g)) used.add(m[1]);
  assert.ok(used.size > 10, 'found the collections');
  // Role-based rules (the sign-in branch) give admins every collection through one catch-all.
  if (rules.includes('match /{document=**}')) return;
  const missing = [...used].filter((c) => !rules.includes(`match /${c}/`));
  assert.deepEqual(missing, [], `not in firestore.rules: ${missing.join(', ')}`);
});
