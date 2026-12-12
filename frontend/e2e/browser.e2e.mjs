#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
    srv.on('error', reject);
  });
}

class BiDiClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.type === 'error') {
          reject(new Error(`BiDi ${msg.error}: ${msg.message}`));
        } else {
          resolve(msg.result);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`BiDi command timed out: ${method}`));
      }, 20000);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJson(context, fnBody) {
    const res = await this.send('script.evaluate', {
      expression: `JSON.stringify((async () => { ${fnBody} })())`,
      target: { context },
      awaitPromise: true,
      resultOwnership: 'none',
    });
    if (res.type === 'exception') {
      throw new Error(`Browser exception: ${res.exceptionDetails?.text ?? JSON.stringify(res)}`);
    }
    const val = res.result?.value;
    return val === undefined ? undefined : JSON.parse(val);
  }
}

async function connectBiDi(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const url = `ws://127.0.0.1:${port}/session`;
  while (Date.now() < deadline) {
    try {
      const ws = await new Promise((resolve, reject) => {
        const socket = new WebSocket(url);
        const onOpen = () => {
          cleanup();
          resolve(socket);
        };
        const onErr = (e) => {
          cleanup();
          reject(e);
        };
        const cleanup = () => {
          socket.removeEventListener('open', onOpen);
          socket.removeEventListener('error', onErr);
        };
        socket.addEventListener('open', onOpen);
        socket.addEventListener('error', onErr);
      });
      return new BiDiClient(ws);
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error(`Timed out connecting to Firefox WebDriver BiDi at ${url}`);
}

async function run() {
  const port = await getFreePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'it004-ff-e2e-'));
  console.log(`==> [Browser E2E] Launching real headless Firefox (BiDi port ${port}) against ${BASE_URL}`);

  const ff = spawn(
    'firefox',
    ['--headless', '--no-remote', `--remote-debugging-port=${port}`, '-profile', profileDir],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let client = null;
  try {
    client = await connectBiDi(port);
    await client.send('session.new', { capabilities: {} });
    const tree = await client.send('browsingContext.getTree', {});
    const ctx = tree.contexts[0].context;

    await client.send('browsingContext.navigate', {
      context: ctx,
      url: BASE_URL,
      wait: 'complete',
    });

    // Helper: wait for condition inside browser page
    const waitFor = async (description, expr, timeoutMs = 15000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const res = await client.send('script.evaluate', {
          expression: `Boolean(${expr})`,
          target: { context: ctx },
          awaitPromise: false,
          resultOwnership: 'none',
        });
        if (res.type === 'success' && res.result?.value === true) return;
        await new Promise((r) => setTimeout(r, 150));
      }
      throw new Error(`Timed out waiting for: ${description}`);
    };

    const evalPage = async (expression) => {
      const res = await client.send('script.evaluate', {
        expression: `(async () => { const __r = await (async () => { ${expression} })(); return JSON.stringify(__r ?? null); })()`,
        target: { context: ctx },
        awaitPromise: true,
        resultOwnership: 'none',
      });
      if (res.type === 'exception') {
        throw new Error(`Page eval error: ${res.exceptionDetails?.text ?? JSON.stringify(res)}`);
      }
      return JSON.parse(res.result?.value ?? 'null');
    };

    // 1. Wait for health badge + Monaco editor to hydrate
    await waitFor(
      'SQL Server connected badge',
      `document.querySelector('[data-testid="health-badge"]')?.textContent?.includes('Connected')`,
    );
    await waitFor(
      'Monaco editor mounted',
      `Boolean(document.querySelector('.monaco-editor') && window.monaco?.editor?.getModels?.().length > 0)`,
    );
    console.log('  ✓ Browser UI-01/02: Connected badge & locally bundled Monaco editor rendered in real Firefox');

    // 2. UI-03 in real Firefox DOM: QLBH-02 NOT IN -> Standard AC / Edge WA -> NOT EXISTS -> AC
    await evalPage(`
      document.querySelector('[data-testid="problem-tab-qlbh-02-never-bought-null"]').click();
    `);
    await waitFor(
      'QLBH-02 loaded',
      `document.body.innerText.includes('QLBH-02') && document.body.innerText.includes('chưa từng')`,
    );

    const wrongNotIn = `SELECT MAKH, HOTEN FROM KHACHHANG WHERE MAKH NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006);`;
    await evalPage(`
      const model = window.monaco.editor.getModels()[0];
      model.setValue(${JSON.stringify(wrongNotIn)});
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('[data-testid="submit-sql-btn"]').click();
    `);

    await waitFor(
      'QLBH-02 WA verdict rendered',
      `document.querySelector('[data-testid="overall-verdict"]')?.textContent?.trim() === 'WA'`,
    );
    const waSnapshot = await evalPage(`
      return {
        overall: document.querySelector('[data-testid="overall-verdict"]')?.textContent?.trim(),
        std: document.querySelector('[data-testid="standard-verdict"]')?.textContent?.trim(),
        edge: document.querySelector('[data-testid="edge-verdict"]')?.textContent?.trim(),
        edgeText: document.querySelector('[data-testid="edge-result-card"]')?.textContent ?? '',
        fullText: document.body.innerText,
      };
    `);
    assert.equal(waSnapshot.overall, 'WA');
    assert.equal(waSnapshot.std, 'AC');
    assert.equal(waSnapshot.edge, 'WA');
    assert.ok(waSnapshot.edgeText.includes('ROW_COUNT_MISMATCH'));
    assert.ok(!waSnapshot.fullText.includes('KH06'), 'DOM must never expose hidden KH06');
    assert.ok(!waSnapshot.fullText.includes('Bui Quoc Phong'), 'DOM must never expose hidden Edge name');

    const fixedNotExists = `SELECT k.MAKH, k.HOTEN FROM KHACHHANG k WHERE NOT EXISTS (SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006);`;
    await evalPage(`
      const model = window.monaco.editor.getModels()[0];
      model.setValue(${JSON.stringify(fixedNotExists)});
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('[data-testid="submit-sql-btn"]').click();
    `);

    await waitFor(
      'QLBH-02 AC verdict rendered',
      `document.querySelector('[data-testid="overall-verdict"]')?.textContent?.trim() === 'AC'`,
    );
    const acSnapshot = await evalPage(`
      return {
        overall: document.querySelector('[data-testid="overall-verdict"]')?.textContent?.trim(),
        std: document.querySelector('[data-testid="standard-verdict"]')?.textContent?.trim(),
        edge: document.querySelector('[data-testid="edge-verdict"]')?.textContent?.trim(),
      };
    `);
    assert.equal(acSnapshot.overall, 'AC');
    assert.equal(acSnapshot.std, 'AC');
    assert.equal(acSnapshot.edge, 'AC');
    console.log('  ✓ Browser UI-03: QLBH-02 Monaco edit + submit (NOT IN => WA -> NOT EXISTS => AC) verified in Firefox');

    // 3. UI-05 / B-01 Regression: Submit QLBH-02 (guaranteed in-flight ~150ms query) and switch to QLBH-03 5ms later.
    // QLBH-03 MUST NEVER display QLBH-02's AC verdict!
    const slowerValidNotExists = `
      SELECT k.MAKH, k.HOTEN
      FROM KHACHHANG k
      WHERE NOT EXISTS (
        SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006
      )
      AND (
        SELECT COUNT_BIG(*)
        FROM CTHD a CROSS JOIN CTHD b CROSS JOIN CTHD c CROSS JOIN CTHD d
        WHERE HASHBYTES('SHA2_256', CONCAT(a.MASP, b.MASP, c.MASP, d.MASP)) IS NOT NULL
      ) > 0;
    `;
    const raceResult = await evalPage(`
      const model = window.monaco.editor.getModels()[0];
      model.setValue(${JSON.stringify(slowerValidNotExists)});
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('[data-testid="submit-sql-btn"]').click();
      await new Promise(r => setTimeout(r, 5));
      document.querySelector('[data-testid="problem-tab-qlbh-03-max-ties"]').click();
      await new Promise(r => setTimeout(r, 1200));
      return {
        bodyText: document.body.innerText,
        overallVerdict: document.querySelector('[data-testid="overall-verdict"]')?.textContent?.trim() ?? null,
        standardVerdict: document.querySelector('[data-testid="standard-verdict"]')?.textContent?.trim() ?? null,
        edgeVerdict: document.querySelector('[data-testid="edge-verdict"]')?.textContent?.trim() ?? null,
        qlbh03TabText: document.querySelector('[data-testid="problem-tab-qlbh-03-max-ties"]')?.textContent ?? '',
        editorSql: window.monaco.editor.getModels()[0]?.getValue() ?? '',
      };
    `);

    assert.ok(raceResult.bodyText.includes('QLBH-03'), 'Active problem must be QLBH-03');
    assert.ok(raceResult.editorSql.includes('TOP 1 WITH TIES'), 'Editor must show QLBH-03 starter SQL');
    assert.equal(raceResult.overallVerdict, null, 'B-01: QLBH-03 must NOT display stale verdict from QLBH-02');
    assert.equal(raceResult.standardVerdict, null, 'B-01: QLBH-03 must NOT display stale Standard card from QLBH-02');
    assert.equal(raceResult.edgeVerdict, null, 'B-01: QLBH-03 must NOT display stale Edge card from QLBH-02');
    assert.ok(!raceResult.qlbh03TabText.includes('AC'), 'B-01: QLBH-03 tab must NOT be marked AC');
    console.log('  ✓ Browser UI-05 (B-01 regression): Rapid QLBH-02 submit -> 5ms switch to QLBH-03 never leaks stale verdict');

    console.log('[Browser E2E] ALL REAL FIREFOX DOM TESTS PASSED.');
  } finally {
    try {
      if (client) {
        await client.send('session.end', {}).catch(() => undefined);
        client.ws.close();
      }
    } catch {
      // ignore
    }
    try {
      ff.kill('SIGTERM');
    } catch {
      // ignore
    }
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[Browser E2E] FAILED:', err);
  process.exit(1);
});
