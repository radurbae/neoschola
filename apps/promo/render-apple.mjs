import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateAppleAudio } from './audio-apple.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const FONTS_DIR = path.join(REPO_ROOT, 'node_modules/@expo-google-fonts/plus-jakarta-sans');
const SCENE_HTML = path.join(__dirname, 'scene-apple.html');
const OUT_DIR = path.join(__dirname, 'out');
const FRAMES_DIR = path.join(OUT_DIR, 'frames-apple');
const FINAL_MP4 = path.join(OUT_DIR, 'neoschola-promo-apple-9x16.mp4');

const FPS = 60;
const TOTAL_FRAMES = 1800; // 30.0s at 60fps
const WORKERS = 4;

const KEYFRAMES = new Map([
  [96, 'seq1.png'],   // 1.60s: Staccato "Tenggelam." Butter card
  [456, 'seq2.png'],  // 7.60s: NeoSchola Reveal + 3D Obsidian Device
  [732, 'seq3.png'],  // 12.20s: Macro Presensi + Wali Murid Live Sync
  [1008, 'seq4.png'], // 16.80s: Obsidian Contrast Cut - Izin & Edaran 28/28
  [1248, 'seq5.png'], // 20.80s: Apple Wallet Digital Receipt Slide-Out
  [1452, 'seq6.png'], // 24.20s: Apple Keynote Bento Spec Grid Pull-Back
  [1728, 'seq7.png'], // 28.80s: Grand Keynote Finale Pilot Gratis Rp 0 + CTA
]);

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
  throw new Error(`No headless Chrome binary found. Checked: ${candidates.join(', ')}`);
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/scene-apple.html' || urlPath === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(SCENE_HTML).pipe(res);
        return;
      }
      if (urlPath.startsWith('/fonts/')) {
        const rel = urlPath.slice('/fonts/'.length);
        const target = path.resolve(FONTS_DIR, rel);
        if (!target.startsWith(FONTS_DIR + path.sep) || !fs.existsSync(target)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'font/ttf' });
        fs.createReadStream(target).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.openPromise = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', (e) => reject(e.error || new Error('CDP WebSocket error')));
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`CDP ${msg.error.message}`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const list = this.events.get(msg.method);
        if (list) {
          for (const cb of list) cb(msg.params);
        }
      }
    });
  }

  async connect() {
    await this.openPromise;
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method) {
    return new Promise((resolve) => {
      const arr = this.events.get(method) || [];
      const handler = (params) => {
        this.events.set(method, (this.events.get(method) || []).filter((x) => x !== handler));
        resolve(params);
      };
      arr.push(handler);
      this.events.set(method, arr);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function launchChromeWorker(chromeBin, userDataDir) {
  const isHeadlessShell = path.basename(chromeBin).includes('headless-shell');
  const args = [
    ...(isHeadlessShell ? [] : ['--headless=new']),
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--window-size=1080,1920',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ];
  const proc = spawn(chromeBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsPort = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), 20000);
    proc.stderr.on('data', (chunk) => {
      buf += chunk.toString();
      const match = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}: ${buf}`));
    });
  });

  const targets = await fetch(`http://127.0.0.1:${wsPort}/json/list`).then((r) => r.json());
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error('Could not find Chrome page target');
  }

  return { proc, wsUrl: pageTarget.webSocketDebuggerUrl };
}

async function writeChunkSafe(stream, buf) {
  if (!stream.write(buf)) {
    await new Promise((resolve) => stream.once('drain', resolve));
  }
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    ff.stderr.on('data', (d) => { err += d.toString(); });
    ff.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${err.slice(-1200)}`));
    });
  });
}

async function renderChunk(workerIdx, startFrame, endFrame, chromeBin, httpPort) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), `neoschola-apple-${workerIdx}-`));
  const chunkMp4 = path.join(OUT_DIR, `chunk_apple_${workerIdx}.mp4`);
  let chromeProc = null;
  let cdp = null;
  let ffProc = null;

  try {
    const launched = await launchChromeWorker(chromeBin, userDataDir);
    chromeProc = launched.proc;
    cdp = new CdpClient(launched.wsUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1080,
      height: 1920,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadDone = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/scene-apple.html?render=1` });
    await loadDone;

    const fontCheck = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        await document.fonts.ready;
        return {
          regular: document.fonts.check('400 24px "Plus Jakarta Sans"'),
          bold: document.fonts.check('800 48px "Plus Jakarta Sans"'),
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (!fontCheck?.result?.value?.regular || !fontCheck?.result?.value?.bold) {
      throw new Error(`Plus Jakarta Sans font failed to load: ${JSON.stringify(fontCheck)}`);
    }

    ffProc = spawn('ffmpeg', [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(FPS),
      '-i', 'pipe:0',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '12',
      '-preset', 'ultrafast',
      chunkMp4,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffErr = '';
    ffProc.stderr.on('data', (d) => { ffErr += d.toString(); });
    const ffDone = new Promise((resolve, reject) => {
      ffProc.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`chunk ffmpeg exited ${code}: ${ffErr.slice(-800)}`));
      });
    });

    for (let f = startFrame; f < endFrame; f++) {
      await cdp.send('Runtime.evaluate', {
        expression: `window.renderFrame(${f}, ${TOTAL_FRAMES}, ${FPS})`,
        returnByValue: true,
      });

      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 },
      });
      const pngBuf = Buffer.from(shot.data, 'base64');

      const kfName = KEYFRAMES.get(f);
      if (kfName) {
        fs.writeFileSync(path.join(FRAMES_DIR, kfName), pngBuf);
      }

      await writeChunkSafe(ffProc.stdin, pngBuf);

      if ((f - startFrame + 1) % 150 === 0 || f === endFrame - 1) {
        console.log(`Worker ${workerIdx}: rendered frame ${f + 1}/${endFrame}`);
      }
    }

    ffProc.stdin.end();
    await ffDone;
    return chunkMp4;
  } finally {
    if (cdp) cdp.close();
    if (chromeProc && chromeProc.exitCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 1500);
        chromeProc.once('exit', () => { clearTimeout(timer); resolve(); });
        try { chromeProc.kill('SIGKILL'); } catch { clearTimeout(timer); resolve(); }
      });
    }
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function main() {
  const tStart = Date.now();
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

  const wavPath = path.join(OUT_DIR, 'soundtrack-apple.wav');
  console.log('1/4 Generating 128 BPM Apple Keynote audio + tactile SFX...');
  generateAppleAudio(wavPath);

  const chromeBin = findChromeBinary();
  console.log('2/4 Launching static server + Chrome workers:', chromeBin);
  const { server, port } = await startStaticServer();

  const chunkPaths = [];
  const concatFile = path.join(OUT_DIR, 'concat-apple.txt');

  try {
    const framesPerWorker = Math.ceil(TOTAL_FRAMES / WORKERS);
    const jobs = [];
    for (let w = 0; w < WORKERS; w++) {
      const s = w * framesPerWorker;
      const e = Math.min(TOTAL_FRAMES, s + framesPerWorker);
      jobs.push(renderChunk(w, s, e, chromeBin, port));
    }
    const results = await Promise.all(jobs);
    chunkPaths.push(...results);

    console.log('3/4 Concatenating chunks & encoding final MP4...');
    const concatContent = chunkPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(concatFile, concatContent);

    await runFfmpeg([
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatFile,
      '-i', wavPath,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level', '4.2',
      '-pix_fmt', 'yuv420p',
      '-crf', '17',
      '-preset', 'medium',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-ac', '2',
      '-movflags', '+faststart',
      '-shortest',
      FINAL_MP4,
    ]);

    console.log(`4/4 Done in ${((Date.now() - tStart) / 1000).toFixed(1)}s -> ${FINAL_MP4}`);
  } finally {
    server.close();
    for (const c of chunkPaths) {
      fs.rmSync(c, { force: true });
    }
    fs.rmSync(concatFile, { force: true });
    fs.rmSync(wavPath, { force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
