#!/usr/bin/env node
import assert from 'node:assert/strict';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

async function getJson(path) {
  const res = await fetch(`${BASE_URL}${path}`, { cache: 'no-store' });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Expected JSON from ${path} (HTTP ${res.status}), got: ${text.slice(0, 200)}`);
  }
  return { status: res.status, body: json };
}

async function postJson(path, payload) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  return { status: res.status, body };
}

async function run() {
  console.log(`==> [E2E] Running M2 real-stack E2E against ${BASE_URL}`);

  // 1. UI-01: Frontend SSR HTML renders IT004 workspace cleanly
  const pageRes = await fetch(`${BASE_URL}/`, { cache: 'no-store' });
  assert.equal(pageRes.status, 200, 'Frontend root page must return HTTP 200');
  const html = await pageRes.text();
  assert.ok(html.includes('IT004 T-SQL Practice Lab'), 'Rendered HTML must contain IT004 T-SQL Practice Lab title');
  console.log('  ✓ UI-01a: Frontend root HTML renders (HTTP 200)');

  // 2. Live health through Next.js /api proxy -> real NestJS -> real SQL Server
  const health = await getJson('/api/health');
  assert.equal(health.status, 200, '/api/health must return 200');
  assert.equal(health.body.status, 'ok');
  assert.equal(health.body.sqlServer.connected, true);
  assert.equal(health.body.databases.standard.connected, true);
  assert.equal(health.body.databases.edge.connected, true);
  console.log(`  ✓ UI-01b: Live /api/health OK (SQL Server ${health.body.sqlServer.productVersion})`);

  // 3. UI-01: Problem list + all 3 problem details (live Standard sampleRows, zero Edge leakage)
  const list = await getJson('/api/problems');
  assert.equal(list.status, 200);
  const ids = list.body.problems.map((p) => p.id);
  assert.deepEqual(ids, ['qlbh-01-date-order', 'qlbh-02-never-bought-null', 'qlbh-03-max-ties']);

  for (const id of ids) {
    const detail = await getJson(`/api/problems/${id}`);
    assert.equal(detail.status, 200, `Problem detail ${id} must return 200`);
    assert.equal(detail.body.id, id);
    assert.equal(detail.body.schema.tables.length, 5);
    const kh = detail.body.schema.tables.find((t) => t.name === 'KHACHHANG');
    assert.equal(kh.sampleRows.length, 5, 'Standard KHACHHANG sample preview must have 5 rows');
    const serialized = JSON.stringify(detail.body);
    assert.ok(!serialized.includes('KH06'), `Detail ${id} must never leak hidden Edge KH06`);
    assert.ok(!serialized.includes('Bui Quoc Phong'), `Detail ${id} must never leak hidden Edge names`);
    assert.ok(!('oracles' in detail.body), `Detail ${id} must not expose oracles`);
  }
  console.log('  ✓ UI-01c: All 3 QLBH problems & live Standard sample tables loaded with zero hidden leakage');

  // 4. UI-03: Mandatory Web Demo Flow on qlbh-02-never-bought-null (NOT IN -> WA on Edge -> NOT EXISTS -> AC)
  const wrongNotIn = `
    SELECT MAKH, HOTEN
    FROM KHACHHANG
    WHERE MAKH NOT IN (
      SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006
    );
  `;
  const step1 = await postJson('/api/submissions', {
    problemId: 'qlbh-02-never-bought-null',
    sql: wrongNotIn,
  });
  assert.equal(step1.status, 200);
  assert.equal(step1.body.verdict, 'WA');
  assert.equal(step1.body.datasets.standard.verdict, 'AC');
  assert.equal(step1.body.datasets.standard.actualRowCount, 2);
  assert.equal(step1.body.datasets.edge.verdict, 'WA');
  assert.equal(step1.body.datasets.edge.actualRowCount, 0);
  assert.equal(step1.body.datasets.edge.actualPreview, null);
  assert.equal(step1.body.datasets.edge.previewTruncated, false);
  assert.equal(step1.body.datasets.edge.diff.reasonCode, 'ROW_COUNT_MISMATCH');
  assert.equal(step1.body.datasets.edge.diff.hasMissingRows, true);
  assert.equal(step1.body.datasets.edge.diff.hasExtraRows, false);
  assert.ok(!('expectedRowCount' in step1.body.datasets.edge));
  assert.ok(!JSON.stringify(step1.body.datasets.edge).includes('KH06'));

  const fixedNotExists = `
    SELECT k.MAKH, k.HOTEN
    FROM KHACHHANG k
    WHERE NOT EXISTS (
      SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006
    );
  `;
  const step2 = await postJson('/api/submissions', {
    problemId: 'qlbh-02-never-bought-null',
    sql: fixedNotExists,
  });
  assert.equal(step2.status, 200);
  assert.equal(step2.body.verdict, 'AC');
  assert.equal(step2.body.datasets.standard.verdict, 'AC');
  assert.equal(step2.body.datasets.edge.verdict, 'AC');
  console.log('  ✓ UI-03: QLBH-02 demo verified (NOT IN => Standard AC / Edge WA -> edit NOT EXISTS => AC)');

  // 5. UI-04: Remaining 2 QLBH problems + SQL_ERROR check
  const p1Ac = await postJson('/api/submissions', {
    problemId: 'qlbh-01-date-order',
    sql: `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD BETWEEN '01/10/2006' AND '31/12/2006' AND TRIGIA >= 500000
      ORDER BY NGHD ASC, SOHD ASC;
    `,
  });
  assert.equal(p1Ac.status, 200);
  assert.equal(p1Ac.body.verdict, 'AC');

  const p3Wa = await postJson('/api/submissions', {
    problemId: 'qlbh-03-max-ties',
    sql: `
      SELECT TOP 1 MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      ORDER BY SUM(TRIGIA) DESC;
    `,
  });
  assert.equal(p3Wa.status, 200);
  assert.equal(p3Wa.body.verdict, 'WA');
  assert.equal(p3Wa.body.datasets.standard.verdict, 'AC');
  assert.equal(p3Wa.body.datasets.edge.verdict, 'WA');

  const p3Ac = await postJson('/api/submissions', {
    problemId: 'qlbh-03-max-ties',
    sql: `
      SELECT TOP 1 WITH TIES MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      ORDER BY SUM(TRIGIA) DESC;
    `,
  });
  assert.equal(p3Ac.status, 200);
  assert.equal(p3Ac.body.verdict, 'AC');

  const sqlErr = await postJson('/api/submissions', {
    problemId: 'qlbh-01-date-order',
    sql: 'SELECT 1\nGO\nSELECT 2',
  });
  assert.equal(sqlErr.status, 200);
  assert.equal(sqlErr.body.verdict, 'SQL_ERROR');
  assert.equal(sqlErr.body.datasets.edge.verdict, 'SKIPPED');
  console.log('  ✓ UI-04: All 3 QLBH problems (AC + Edge WA) and SQL_ERROR + Edge SKIPPED verified');

  console.log('[E2E] ALL M2 REAL-STACK E2E ASSERTIONS PASSED.');
}

run().catch((err) => {
  console.error('[E2E] FAILED:', err);
  process.exit(1);
});
