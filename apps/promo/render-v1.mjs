import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildAudioAndTimeline } from './v1-audio.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const FONTS_DIR = path.join(REPO_ROOT, 'node_modules/@expo-google-fonts/plus-jakarta-sans');
const SCENE_HTML = path.join(__dirname, 'scene-v1.html');
const OUT_DIR = path.join(__dirname, 'out/v1.0.0');
const SCREENSHOTS_DIR = path.join(OUT_DIR, 'screenshots');
const FRAMES_DIR = path.join(OUT_DIR, 'frames');
const TIMELINE_JSON = path.join(OUT_DIR, 'timeline.json');
const SOUNDTRACK_WAV = path.join(OUT_DIR, 'soundtrack-v1.wav');
const FINAL_MP4 = path.join(OUT_DIR, 'neoschola-v1.0.0-promo-9x16.mp4');

const FPS = 30;
const WORKERS = 4;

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

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/scene-v1.html' || urlPath === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(SCENE_HTML).pipe(res);
        return;
      }
      if (urlPath === '/timeline.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        fs.createReadStream(TIMELINE_JSON).pipe(res);
        return;
      }
      if (urlPath.startsWith('/screenshots/')) {
        const rel = urlPath.slice('/screenshots/'.length);
        const target = path.resolve(SCREENSHOTS_DIR, rel);
        if (!target.startsWith(SCREENSHOTS_DIR + path.sep) || !fs.existsSync(target)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'image/png' });
        fs.createReadStream(target).pipe(res);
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
      resolve({ server, port: server.address().port });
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
      this.ws.addEventListener('error', (e) => reject(e.error || new Error('CDP WS error')));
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
        if (list) for (const cb of list) cb(msg.params);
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
  close() { try { this.ws.close(); } catch {} }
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
    const timer = setTimeout(() => reject(new Error('Chrome worker timeout')), 20000);
    proc.stderr.on('data', (chunk) => {
      buf += chunk.toString();
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited ${code}`)); });
  });
  const targets = await fetch(`http://127.0.0.1:${wsPort}/json/list`).then((r) => r.json());
  const page = targets.find((t) => t.type === 'page') || targets[0];
  return { proc, wsUrl: page.webSocketDebuggerUrl };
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

async function renderChunk(workerIdx, startFrame, endFrame, totalFrames, keyframeMap, chromeBin, httpPort) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), `neoschola-v1-w${workerIdx}-`));
  const chunkMp4 = path.join(OUT_DIR, `chunk_v1_${workerIdx}.mp4`);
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
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/scene-v1.html` });
    await loadDone;

    await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        await document.fonts.ready;
        while (!window.__READY__) await new Promise(r => setTimeout(r, 30));
      })()`,
      awaitPromise: true,
    });

    ffProc = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'png',
        '-r', String(FPS),
        '-i', 'pipe:0',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '14',
        '-preset', 'ultrafast',
        chunkMp4,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );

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
        expression: `window.renderFrame(${f}, ${totalFrames}, ${FPS})`,
        returnByValue: true,
      });
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 },
      });
      const pngBuf = Buffer.from(shot.data, 'base64');

      const kfName = keyframeMap.get(f);
      if (kfName) {
        fs.writeFileSync(path.join(FRAMES_DIR, kfName), pngBuf);
      }
      await writeChunkSafe(ffProc.stdin, pngBuf);

      if ((f - startFrame + 1) % 100 === 0 || f === endFrame - 1) {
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
        const t = setTimeout(resolve, 1500);
        chromeProc.once('exit', () => { clearTimeout(t); resolve(); });
        try { chromeProc.kill('SIGKILL'); } catch { clearTimeout(t); resolve(); }
      });
    }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  const tStart = Date.now();
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

  let timeline;
  if (fs.existsSync(TIMELINE_JSON) && fs.existsSync(SOUNDTRACK_WAV) && !process.argv.includes('--rebuild-audio')) {
    timeline = JSON.parse(fs.readFileSync(TIMELINE_JSON, 'utf8'));
    console.log(`1/4 Reusing cached TTS + soundtrack (${timeline.totalDurationSec}s)`);
  } else {
    console.log('1/4 Generating Indonesian Neural TTS + soundtrack...');
    ({ timeline } = await buildAudioAndTimeline());
  }

  const totalFrames = Math.ceil(timeline.totalDurationSec * FPS);
  const keyframeMap = new Map();
  timeline.scenes.forEach((sc, idx) => {
    const midSec = sc.ttsStartSec + (sc.ttsEndSec - sc.ttsStartSec) * 0.55;
    const f = Math.min(totalFrames - 1, Math.max(0, Math.round(midSec * FPS)));
    keyframeMap.set(f, `scene${idx + 1}-${sc.id}.png`);
  });

  const chromeBin = findChromeBinary();
  console.log(`2/4 Rendering ${totalFrames} frames @ ${FPS}fps (${timeline.totalDurationSec}s) across ${WORKERS} workers...`);
  const { server, port } = await startStaticServer();

  const chunkPaths = [];
  const concatFile = path.join(OUT_DIR, 'concat-v1.txt');

  try {
    const framesPerWorker = Math.ceil(totalFrames / WORKERS);
    const jobs = [];
    for (let w = 0; w < WORKERS; w++) {
      const s = w * framesPerWorker;
      const e = Math.min(totalFrames, s + framesPerWorker);
      if (s < e) {
        jobs.push(renderChunk(w, s, e, totalFrames, keyframeMap, chromeBin, port));
      }
    }
    const results = await Promise.all(jobs);
    chunkPaths.push(...results);

    console.log('3/4 Muxing video + Indonesian TTS soundtrack -> MP4...');
    const concatContent = chunkPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(concatFile, concatContent);

    await runFfmpeg([
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatFile,
      '-i', SOUNDTRACK_WAV,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level', '4.2',
      '-pix_fmt', 'yuv420p',
      '-crf', '18',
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
      try { fs.rmSync(c, { force: true }); } catch {}
    }
    try { fs.rmSync(concatFile, { force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
