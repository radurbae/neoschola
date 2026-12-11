import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const WEB_DIR = '/tmp/neoschola-v1-web';
const TEMP_DB = '/tmp/neoschola-v1-capture.sqlite';
const OUT_DIR = path.join(__dirname, 'out/v1.0.0/screenshots');
const API_PORT = 3099;
const API_URL = `http://127.0.0.1:${API_PORT}`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
    path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
    path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
    path.join(os.homedir(), '.hermes/tools/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    path.join(os.homedir(), '.hermes/tools/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No headless Chrome binary found.');
}

function startWebServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(WEB_DIR, safePath === '/' ? 'index.html' : safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(WEB_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function waitForApi(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${API_URL}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for local capture API');
}

async function login(email, password = 'neoschola123') {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status}`);
  const data = await res.json();
  return data.token;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.openPromise = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', (e) => reject(e.error || new Error('WS error')));
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      }
    });
  }
  async connect() { await this.openPromise; }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

async function launchChrome(chromeBin, userDataDir) {
  const isHeadlessShell = path.basename(chromeBin).includes('headless-shell');
  const args = [
    ...(isHeadlessShell ? [] : ['--headless=new']),
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--window-size=1280,900',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ];
  const proc = spawn(chromeBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsPort = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome launch timeout')), 15000);
    proc.stderr.on('data', (chunk) => {
      buf += chunk.toString();
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exit ${code}: ${buf}`)); });
  });
  const targets = await fetch(`http://127.0.0.1:${wsPort}/json/list`).then((r) => r.json());
  const page = targets.find((t) => t.type === 'page') || targets[0];
  return { proc, wsUrl: page.webSocketDebuggerUrl };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function bootSession(cdp, { webBase, token, activeStudentId, width, height, scale = 2 }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: width < 600,
  });

  await cdp.send('Page.navigate', { url: `${webBase}/` });
  await sleep(600);

  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      localStorage.setItem('neoschola_auth_token', ${JSON.stringify(token)});
      if (${JSON.stringify(activeStudentId || null)}) {
        localStorage.setItem('neoschola_active_student_id', ${JSON.stringify(activeStudentId || '')});
      } else {
        localStorage.removeItem('neoschola_active_student_id');
      }
    })()`,
    returnByValue: true,
  });

  await cdp.send('Page.navigate', { url: `${webBase}/` });
  await sleep(2600);
  await cdp.send('Runtime.evaluate', {
    expression: `(async () => { await document.fonts.ready; })()`,
    awaitPromise: true,
  });
}

async function clickAriaAndWait(cdp, selector, waitMs = 1600) {
  const res = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false };
      el.click();
      return { found: true };
    })()`,
    returnByValue: true,
  });
  if (!res?.result?.value?.found) {
    console.warn(`Selector not found: ${selector}`);
  }
  await sleep(waitMs);
}

async function snap(cdp, { width, height, scale = 2, outFile }) {
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width, height, scale },
  });
  fs.writeFileSync(path.join(OUT_DIR, outFile), Buffer.from(shot.data, 'base64'));
  console.log(`Captured ${outFile} (${width}x${height} @${scale}x)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(`${TEMP_DB}${suffix}`, { force: true });
  }

  const apiProc = spawn('bun', ['run', 'apps/api/src/index.ts'], {
    cwd: REPO_ROOT,
    env: { ...process.env, PORT: String(API_PORT), DATABASE_PATH: TEMP_DB, SEED_DEMO_DATA: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const { server: webServer, port: webPort } = await startWebServer();
  const webBase = `http://127.0.0.1:${webPort}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neoschola-v1-cap-'));
  let chromeProc = null;
  let cdp = null;

  try {
    await waitForApi();

    execFileSync(
      'bun',
      [
        '-e',
        `
        import { Database } from "bun:sqlite";
        const db = new Database(${JSON.stringify(TEMP_DB)});
        db.exec(\`
          INSERT OR REPLACE INTO attendances (id, student_id, class_id, date, status, check_in_time, check_out_time, notes, recorded_by, created_at)
          VALUES
            ('att_raka_promo_izin', 'std_raka', 'cls_4a', '2026-11-26', 'IZIN', NULL, NULL, 'Mengikuti lomba sains tingkat kecamatan', 'usr_ani', datetime('now')),
            ('att_raka_promo_nov30', 'std_raka', 'cls_4a', '2026-11-30', 'HADIR', '06:48', '13:30', 'Aktif berdiskusi di kelas Bahasa Indonesia', 'usr_ani', datetime('now'));
          INSERT OR REPLACE INTO session_attendances (id, schedule_id, student_id, class_id, date, status, notes, recorded_by, created_at)
          VALUES
            ('satt_promo_1', 'sch_4a_2', 'std_raka', 'cls_4a', '2026-11-30', 'HADIR', NULL, 'usr_ani', datetime('now')),
            ('satt_promo_2', 'sch_4a_3', 'std_raka', 'cls_4a', '2026-11-30', 'HADIR', 'Aktif presentasi kelompok', 'usr_ani', datetime('now')),
            ('satt_promo_3', 'sch_4a_4', 'std_raka', 'cls_4a', '2026-12-01', 'HADIR', 'Tuntas latihan pecahan', 'usr_ani', datetime('now')),
            ('satt_promo_4', 'sch_4a_5', 'std_raka', 'cls_4a', '2026-12-01', 'HADIR', NULL, 'usr_ani', datetime('now'));
        \`);
        db.close();
        `,
      ],
      { cwd: REPO_ROOT }
    );

    const [guardianToken, teacherToken, adminToken] = await Promise.all([
      login('wali.budi@neoschola.demo'),
      login('guru.ani@neoschola.demo'),
      login('admin.tu@neoschola.demo'),
    ]);

    const chromeBin = findChromeBinary();
    const launched = await launchChrome(chromeBin, userDataDir);
    chromeProc = launched.proc;
    cdp = new CdpClient(launched.wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // === 1. GUARDIAN MOBILE (390x844 @2x, active student = Raka Pratama) ===
    await bootSession(cdp, {
      webBase,
      token: guardianToken,
      activeStudentId: 'std_raka',
      width: 390,
      height: 844,
    });
    await snap(cdp, { width: 390, height: 844, outFile: '01-wali-beranda.png' });

    // Presensi -> November 2026 interactive calendar + detail panel
    await clickAriaAndWait(cdp, '[aria-label="Tab Presensi"]', 1800);
    await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const prevBtn = document.querySelector('[aria-label="Bulan sebelumnya"]');
        if (prevBtn) prevBtn.click();
        await new Promise(r => setTimeout(r, 1200));
        const scrollers = Array.from(document.querySelectorAll('div')).filter(el => {
          const st = getComputedStyle(el);
          return (st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 80;
        });
        for (const s of scrollers) s.scrollTop = 445;
      })()`,
      awaitPromise: true,
    });
    await sleep(600);
    await snap(cdp, { width: 390, height: 844, outFile: '02-wali-presensi-kalender.png' });

    // Akademik
    await clickAriaAndWait(cdp, '[aria-label="Tab Akademik"]', 1600);
    await snap(cdp, { width: 390, height: 844, outFile: '03-wali-akademik.png' });

    // Keuangan / SPP
    await clickAriaAndWait(cdp, '[aria-label="Tab Keuangan"]', 1600);
    await snap(cdp, { width: 390, height: 844, outFile: '05-wali-spp.png' });

    // Pengumuman (via Beranda header icon)
    await clickAriaAndWait(cdp, '[aria-label="Tab Beranda"]', 1000);
    await clickAriaAndWait(cdp, '[aria-label*="Pengumuman"]', 1600);
    await snap(cdp, { width: 390, height: 844, outFile: '04-wali-edaran.png' });

    // === 2. TEACHER DESKTOP (1280x800 @2x) ===
    await bootSession(cdp, {
      webBase,
      token: teacherToken,
      width: 1280,
      height: 800,
    });
    await snap(cdp, { width: 1280, height: 800, outFile: '06-guru-dashboard.png' });

    await clickAriaAndWait(cdp, '[aria-label="Tab Presensi Kelas"]', 1800);
    await snap(cdp, { width: 1280, height: 800, outFile: '07-guru-presensi.png' });

    await clickAriaAndWait(cdp, '[aria-label="Menu Pengumuman Sekolah"]', 1800);
    await snap(cdp, { width: 1280, height: 800, outFile: '08-guru-pengumuman.png' });

    await clickAriaAndWait(cdp, '[aria-label="Tab Akademik"]', 1800);
    await snap(cdp, { width: 1280, height: 800, outFile: '09-guru-akademik-rapor.png' });

    // === 3. ADMIN TU DESKTOP (1280x800 @2x) ===
    await bootSession(cdp, {
      webBase,
      token: adminToken,
      width: 1280,
      height: 800,
    });
    await clickAriaAndWait(cdp, '[aria-label="Tab Keuangan"]', 1800);
    await snap(cdp, { width: 1280, height: 800, outFile: '10-admin-spp-excel.png' });

    console.log('All 10 v1.0.0 screenshots captured cleanly.');
  } finally {
    if (cdp) cdp.close();
    if (chromeProc && chromeProc.exitCode === null) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 1500);
        chromeProc.once('exit', () => { clearTimeout(t); resolve(); });
        try { chromeProc.kill('SIGKILL'); } catch { clearTimeout(t); resolve(); }
      });
    }
    webServer.close();
    if (apiProc && apiProc.exitCode === null) {
      try { apiProc.kill('SIGKILL'); } catch {}
    }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    for (const suffix of ['', '-wal', '-shm']) {
      try { fs.rmSync(`${TEMP_DB}${suffix}`, { force: true }); } catch {}
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
