import test from 'node:test';
import assert from 'node:assert/strict';

test('grading board and prices have their own tabs; their old Harvest addresses still land there', async () => {
  const { parseHash } = await import('../src/lib/router');
  for (const [hash, tab] of [['#/grades', 'grades'], ['#/harvest/grades', 'grades'], ['#/prices', 'prices'], ['#/harvest/prices?week=2026-11-09', 'prices'], ['#/more', 'more'], ['#/schedule', 'schedule'], ['#/harvest/kupas', 'harvest']] as const) {
    const r = parseHash(hash);
    assert.equal(r.tab, tab, hash);
    assert.equal(r.known, true, hash);
  }
  assert.equal(parseHash('#/harvest/prices').prices, true);
  assert.equal(parseHash('#/grades').board, true);
  assert.equal(parseHash('#/harvest/kupas').kupas, true);
});

test('failed fruit: the season list, one report, and the shop report page', async () => {
  const { parseHash, failedUrl, failUrl, qcFailReportUrl } = await import('../src/lib/router');
  const list = parseHash(`#${failedUrl({ reason: 'pucat', block: null })}`);
  assert.deepEqual([list.tab, list.failed, list.failId, list.params.get('reason'), list.known], ['harvest', true, null, 'pucat', true]);
  const one = parseHash(`#${failUrl('abc')}`);
  assert.deepEqual([one.tab, one.failId, one.known], ['harvest', 'abc', true]);
  const shop = parseHash(`#${qcFailReportUrl('abc')}`);
  assert.deepEqual([shop.tab, shop.qcFail, shop.failId, shop.fruitCode], ['qc', true, 'abc', null]);
  assert.equal(parseHash('#/qc/gagal/A7-20261125-01').fruitCode, 'A7-20261125-01', 'the report form still opens by fruit');
  assert.notEqual(one.pageKey, list.pageKey);
});
