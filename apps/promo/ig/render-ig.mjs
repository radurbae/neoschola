import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLaunchAssets } from './content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const FONTS_DIR = path.join(REPO_ROOT, 'node_modules/@expo-google-fonts/plus-jakarta-sans');
const SCREENSHOTS_DIR = path.join(REPO_ROOT, 'apps/promo/out/v1.0.0/screenshots');
const FAVICON_PATH = path.join(REPO_ROOT, 'apps/landing/favicon.svg');
const OUT_ROOT = path.join(REPO_ROOT, 'apps/promo/out/ig-launch');
const CONTENT_PATH = path.join(__dirname, 'content.mjs');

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

async function launchChrome(chromeBin, userDataDir) {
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
    const timer = setTimeout(() => reject(new Error('Chrome launch timeout')), 20000);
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

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLogoMark({ size = 40, variant = 'dark' } = {}) {
  const bg = variant === 'cream' ? '#FAF3DF' : '#141416';
  const stroke = variant === 'cream' ? '#141416' : '#FAF3DF';
  const radius = Math.round(size * 0.24);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128" fill="none" aria-hidden="true">
      <rect width="128" height="128" rx="${Math.round((radius / size) * 128)}" fill="${bg}"/>
      <rect x="30" y="30" width="16" height="68" rx="8" fill="${stroke}"/>
      <rect x="82" y="48" width="16" height="50" rx="8" fill="${stroke}"/>
      <path d="M38 38L88 88" stroke="${stroke}" stroke-width="16" stroke-linecap="round"/>
      <rect x="82" y="26" width="16" height="16" rx="8" fill="#3B82F6"/>
    </svg>
  `;
}

function renderHighlightIcon(name, color) {
  const common = `width="92" height="92" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
  switch (name) {
    case 'play':
      return `<svg ${common}><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
    case 'grid':
      return `<svg ${common}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
    case 'rocket':
      return `<svg ${common}><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`;
    case 'tag':
      return `<svg ${common}><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>`;
    case 'help':
    default:
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`;
  }
}

function renderCarouselFooter({ handle, slideIndex, slideTotal, dark = false, centerLabel = '' }) {
  const pad = (n) => String(n).padStart(2, '0');
  const dots = Array.from({ length: slideTotal }, (_, idx) => {
    const active = idx + 1 === slideIndex;
    return `<span class="footer-dot${active ? ' is-active' : ''}"></span>`;
  }).join('');

  return `
    <footer class="ig-footer ${dark ? 'ig-footer-dark' : 'ig-footer-light'}">
      <div class="ig-footer-brand">
        ${renderLogoMark({ size: 32, variant: dark ? 'cream' : 'dark' })}
        <span class="ig-footer-handle">${escapeHtml(handle)}</span>
      </div>
      ${centerLabel ? `<span class="ig-footer-center">${escapeHtml(centerLabel)}</span>` : `<div class="ig-footer-dots">${dots}</div>`}
      <span class="ig-footer-counter tabular-nums">${pad(slideIndex)} / ${pad(slideTotal)}</span>
    </footer>
  `;
}

function renderStoryTopBar({ handle, highlightTag, slideCounter, dark = false }) {
  return `
    <div class="story-top-bar">
      <span class="pill ${dark ? 'pill-obsidian-blue' : 'pill-obsidian'} story-tag-pill">
        ${escapeHtml(highlightTag)} · <span class="tabular-nums">${escapeHtml(slideCounter)}</span>
      </span>
      <div class="story-brand-lockup ${dark ? 'is-dark' : 'is-light'}">
        ${renderLogoMark({ size: 32, variant: dark ? 'cream' : 'dark' })}
        <span>${escapeHtml(handle)}</span>
      </div>
    </div>
  `;
}

function renderStoryLinkStickerZone(note, dark = false) {
  return `
    <div class="story-link-zone ${dark ? 'story-link-zone-dark' : 'story-link-zone-light'}">
      <span class="story-link-dot"></span>
      <span>${escapeHtml(note)}</span>
    </div>
  `;
}

function renderAssetBody(asset) {
  const { kind, data } = asset;

  if (kind === 'profile') {
    return `
      <main class="canvas canvas-obsidian profile-canvas">
        <div class="profile-outer-ring">
          <div class="profile-card">
            <svg xmlns="http://www.w3.org/2000/svg" width="440" height="440" viewBox="0 0 128 128" fill="none" aria-label="NeoSchola Logo">
              <rect x="24" y="24" width="18" height="80" rx="9" fill="#FAF3DF"/>
              <rect x="86" y="46" width="18" height="58" rx="9" fill="#FAF3DF"/>
              <path d="M33 33L93 93" stroke="#FAF3DF" stroke-width="18" stroke-linecap="round"/>
              <rect x="86" y="20" width="18" height="18" rx="9" fill="#3B82F6"/>
            </svg>
          </div>
        </div>
      </main>
    `;
  }

  if (kind === 'highlight') {
    return `
      <main class="canvas canvas-obsidian highlight-canvas">
        <div class="highlight-safe-circle">
          <div class="highlight-badge" style="background-color: ${data.bgToken};">
            ${renderHighlightIcon(data.icon, data.fgToken)}
          </div>
          <div class="highlight-label" style="color: ${data.bgToken};">${escapeHtml(data.label)}</div>
        </div>
      </main>
    `;
  }

  if (kind === 'carousel-cover-dark') {
    const roleColors = [
      { bg: '#EAF3FE', dot: '#3B82F6', label: 'Presensi & SPP' },
      { bg: '#E2F5E9', dot: '#34D399', label: 'Kelas & Rapor' },
      { bg: '#EDE7FA', dot: '#A855F7', label: 'Rekap & Excel' },
    ];
    return `
      <main class="canvas canvas-obsidian cover-canvas">
        <div class="cover-safe-zone cover-safe-dark">
          <div class="cover-brand-row">
            <div class="cover-logo-box">
              ${renderLogoMark({ size: 64, variant: 'cream' })}
            </div>
            <span class="pill pill-obsidian-blue">${escapeHtml(data.badge)}</span>
          </div>

          <h1 class="cover-title cover-title-dark">
            Satu Portal Web Sekolah.
            <span class="text-accent-blue">Tanpa Instal Aplikasi.</span>
          </h1>

          <p class="cover-subtitle cover-subtitle-dark">${escapeHtml(data.subtitle)}</p>

          <div class="cover-role-grid">
            ${data.pills
              .map(
                (role, i) => `
                  <div class="obsidian-bento-tile">
                    <span class="role-dot" style="background-color: ${roleColors[i].dot};"></span>
                    <div class="obsidian-tile-title">${escapeHtml(role)}</div>
                    <div class="obsidian-tile-sub">${escapeHtml(roleColors[i].label)}</div>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: true,
          centerLabel: `${data.swipeText}  >`,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-phone-feature') {
    return `
      <main class="canvas canvas-warm slide-canvas">
        <div class="split-feature-layout">
          <section class="split-left">
            <div>
              <span class="pill" style="background-color: ${data.toneBg}; color: ${data.toneText};">
                ${escapeHtml(data.tag)}
              </span>
              <h1 class="slide-h1-compact">${escapeHtml(data.title)}</h1>
              <p class="slide-desc-compact">${escapeHtml(data.description)}</p>
            </div>

            <div class="bento-card-box" style="background-color: ${data.toneBg};">
              <div class="bento-bullets">
                ${data.bullets
                  .map(
                    (b) => `
                      <div class="bento-bullet-row">
                        <span class="bullet-check" style="background-color: ${data.toneText};">✓</span>
                        <span>${escapeHtml(b)}</span>
                      </div>
                    `
                  )
                  .join('')}
              </div>
              <div class="bento-white-chip">${escapeHtml(data.screenshotLabel)}</div>
            </div>
          </section>

          <section class="split-right-stage">
            <div class="phone-frame-lg">
              <div class="phone-screen-lg">
                <img src="/screenshots/${escapeHtml(data.screenshot)}" alt="${escapeHtml(data.title)}" />
              </div>
            </div>
          </section>
        </div>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-desktop-feature') {
    return `
      <main class="canvas canvas-warm slide-canvas">
        <header class="slide-header">
          <span class="pill" style="background-color: ${data.toneBg}; color: ${data.toneText};">
            ${escapeHtml(data.tag)}
          </span>
          <h1 class="slide-h1">${escapeHtml(data.title)}</h1>
          <p class="slide-desc">${escapeHtml(data.description)}</p>
        </header>

        <section class="bento-stage" style="background-color: ${data.toneBg};">
          <div class="browser-frame">
            <div class="browser-bar">
              <div class="browser-dots">
                <span></span><span></span><span></span>
              </div>
              <div class="browser-url">${escapeHtml(data.browserUrl)}</div>
            </div>
            <div class="browser-screen-16-10">
              <img src="/screenshots/${escapeHtml(data.screenshot)}" alt="${escapeHtml(data.title)}" />
            </div>
          </div>
        </section>

        <section class="feature-chip-row">
          ${data.pills
            .map(
              (pill) => `
                <div class="surface-chip">
                  <span class="chip-dot" style="background-color: ${data.toneText};"></span>
                  <span>${escapeHtml(pill)}</span>
                </div>
              `
            )
            .join('')}
        </section>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-duo-feature') {
    return `
      <main class="canvas canvas-warm slide-canvas">
        <header class="slide-header">
          <span class="pill" style="background-color: #E2F5E9; color: #166534;">
            ${escapeHtml(data.tag)}
          </span>
          <h1 class="slide-h1">${escapeHtml(data.title)}</h1>
          <p class="slide-desc">${escapeHtml(data.description)}</p>
        </header>

        <section class="warm-tray-stage">
          <div class="duo-stage-row">
            <div class="browser-frame browser-frame-duo">
              <div class="browser-bar browser-bar-sm">
                <div class="browser-dots browser-dots-sm">
                  <span></span><span></span><span></span>
                </div>
                <div class="browser-url browser-url-sm">${escapeHtml(data.browserUrl)}</div>
              </div>
              <div class="browser-screen-16-10">
                <img src="/screenshots/${escapeHtml(data.desktopScreenshot)}" alt="Admin TU SPP Excel" />
              </div>
            </div>

            <div class="phone-frame-duo">
              <div class="phone-screen-duo">
                <img src="/screenshots/${escapeHtml(data.phoneScreenshot)}" alt="Wali Murid SPP" />
              </div>
            </div>
          </div>
        </section>

        <section class="duo-card-grid">
          ${data.cards
            .map(
              (c) => `
                <div class="duo-bento-card" style="background-color: ${c.bg};">
                  <div class="duo-bento-label" style="color: ${c.color};">${escapeHtml(c.label)}</div>
                  <p class="duo-bento-text">${escapeHtml(c.text)}</p>
                </div>
              `
            )
            .join('')}
        </section>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-cta-dark') {
    return `
      <main class="canvas canvas-obsidian slide-canvas">
        <div class="cta-dark-wrap">
          <div>
            <span class="pill pill-cream">${escapeHtml(data.badge)}</span>
            <h1 class="cta-dark-title">
              Pilot 1 Bulan Gratis <span class="text-mint">(Rp 0)</span>
            </h1>
            <p class="cta-dark-sub">${escapeHtml(data.subtitle)}</p>
          </div>

          <div class="cta-obsidian-box">
            <div class="cta-pill-btn">${escapeHtml(data.ctaTitle)}</div>
            <p class="cta-box-sub">${escapeHtml(data.ctaSubtitle)}</p>

            <div class="cta-facts-list">
              ${data.facts
                .map(
                  (f) => `
                    <div class="cta-fact-row">
                      <span class="cta-fact-dot"></span>
                      <span>${escapeHtml(f)}</span>
                    </div>
                  `
                )
                .join('')}
            </div>
          </div>
        </div>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: true,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-cover-light') {
    return `
      <main class="canvas canvas-warm cover-canvas">
        <div class="cover-safe-zone cover-safe-light">
          <div class="cover-light-top">
            <span class="pill pill-obsidian">${escapeHtml(data.pill)}</span>
          </div>

          <div class="cover-butter-card">
            <h1 class="cover-title-light">${escapeHtml(data.title)}</h1>
            <p class="cover-subtitle-light">${escapeHtml(data.subtitle)}</p>
          </div>

          <div class="cover-light-strip">
            <span class="strip-dot"></span>
            <span>${escapeHtml(data.bottomNote)}</span>
          </div>
        </div>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
          centerLabel: 'Geser untuk solusinya  >',
        })}
      </main>
    `;
  }

  if (kind === 'carousel-comparison') {
    return `
      <main class="canvas canvas-warm slide-canvas">
        <header class="slide-header">
          <span class="pill pill-obsidian">${escapeHtml(data.tag)}</span>
          <h1 class="slide-h1">${escapeHtml(data.title)}</h1>
        </header>

        <section class="compare-stack">
          <div class="compare-card" style="background-color: ${data.beforeBg};">
            <div class="compare-badge-before" style="color: ${data.beforeTextTone};">
              ${escapeHtml(data.beforeTitle)}
            </div>
            <p class="compare-text">${escapeHtml(data.beforeText)}</p>
          </div>

          <div class="compare-arrow-row">
            <span class="compare-arrow-pill">↓ Dirapikan dalam satu portal</span>
          </div>

          <div class="compare-card compare-card-after" style="background-color: ${data.afterBg};">
            <div class="compare-badge-after">
              ${escapeHtml(data.afterTitle)}
            </div>
            <p class="compare-text">${escapeHtml(data.afterText)}</p>
          </div>
        </section>

        <div class="compare-footnote">
          <span class="footnote-dot"></span>
          <span>${escapeHtml(data.footnote)}</span>
        </div>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-pricing-dark') {
    return `
      <main class="canvas canvas-obsidian slide-canvas">
        <header class="slide-header">
          <span class="pill pill-obsidian-blue">${escapeHtml(data.tag)}</span>
          <h1 class="slide-h1 slide-h1-dark">${escapeHtml(data.title)}</h1>
          <p class="slide-desc slide-desc-dark">${escapeHtml(data.subtitle)}</p>
        </header>

        <section class="pricing-bento-grid">
          ${data.tiers
            .map(
              (tier) => `
                <div class="pricing-tier-card">
                  <div class="pricing-tier-top">
                    <span class="pricing-tier-name">${escapeHtml(tier.name)}</span>
                    <span class="pricing-tier-cap tabular-nums" style="background-color: ${tier.accentBg}; color: ${tier.accentColor};">
                      ${escapeHtml(tier.students)}
                    </span>
                  </div>
                  <div class="pricing-tier-price-row">
                    <span class="pricing-tier-price tabular-nums">${escapeHtml(tier.price)}</span>
                    <span class="pricing-tier-unit">${escapeHtml(tier.unit)}</span>
                  </div>
                  <div class="pricing-tier-sub tabular-nums">${escapeHtml(tier.perStudent)}</div>
                </div>
              `
            )
            .join('')}
        </section>

        <section class="savings-callout">
          <div class="savings-title tabular-nums">${escapeHtml(data.savingsHeadline)}</div>
          <div class="savings-sub">${escapeHtml(data.savingsSub)}</div>
        </section>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: true,
        })}
      </main>
    `;
  }

  if (kind === 'carousel-cta-light') {
    return `
      <main class="canvas canvas-warm slide-canvas">
        <div class="cta-light-wrap">
          <header>
            <span class="pill" style="background-color: #EAF3FE; color: #1D4ED8;">${escapeHtml(data.tag)}</span>
            <h1 class="slide-h1">${escapeHtml(data.title)}</h1>
          </header>

          <section class="cta-light-obsidian-card">
            <span class="pill pill-cream">${escapeHtml(data.cardBadge)}</span>
            <h2 class="cta-card-h2">${escapeHtml(data.cardTitle)}</h2>
            <p class="cta-card-p">${escapeHtml(data.cardDesc)}</p>
            <div class="cta-pill-btn">${escapeHtml(data.ctaButton)}</div>
          </section>

          <section class="cta-light-facts">
            ${data.facts
              .map(
                (f) => `
                  <div class="surface-chip surface-chip-lg">
                    <span class="chip-dot" style="background-color: #1D4ED8;"></span>
                    <span class="tabular-nums">${escapeHtml(f)}</span>
                  </div>
                `
              )
              .join('')}
          </section>
        </div>

        ${renderCarouselFooter({
          handle: data.handle,
          slideIndex: data.slideIndex,
          slideTotal: data.slideTotal,
          dark: false,
        })}
      </main>
    `;
  }

  if (kind === 'reels-cover') {
    return `
      <main class="canvas canvas-obsidian reels-canvas">
        <div class="reels-ambient-top"></div>
        <div class="reels-safe-frame">
          <header class="reels-header">
            <div class="reels-badge-row">
              ${renderLogoMark({ size: 48, variant: 'cream' })}
              <span class="pill pill-cream">${escapeHtml(data.badge)}</span>
            </div>
            <h1 class="reels-title">${escapeHtml(data.title)}</h1>
            <p class="reels-subtitle">${escapeHtml(data.subtitle)}</p>
          </header>

          <div class="reels-devices-stage">
            <div class="reels-desktop-wrap">
              <div class="browser-frame browser-frame-reels">
                <div class="browser-bar browser-bar-sm">
                  <div class="browser-dots browser-dots-sm">
                    <span></span><span></span><span></span>
                  </div>
                  <div class="browser-url browser-url-sm">app.neoschola.floc.site</div>
                </div>
                <div class="browser-screen-16-10">
                  <img src="/screenshots/${escapeHtml(data.desktopScreenshot)}" alt="Dashboard Guru NeoSchola" />
                </div>
              </div>
            </div>

            <div class="reels-phone-wrap">
              <div class="phone-frame-reels">
                <div class="phone-screen-reels">
                  <img src="/screenshots/${escapeHtml(data.phoneScreenshot)}" alt="Beranda Wali Murid NeoSchola" />
                </div>
              </div>
            </div>
          </div>

          <div class="reels-bottom-pill">
            <span class="reels-pill-dot"></span>
            <span>${escapeHtml(data.bottomPill)}</span>
          </div>
        </div>
        <div class="reels-ambient-bottom"></div>
      </main>
    `;
  }

  if (kind === 'story-phone-demo') {
    return `
      <main class="canvas canvas-obsidian story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: true,
          })}

          <header class="story-header">
            <h1 class="story-h1 story-h1-dark">${escapeHtml(data.title)}</h1>
            <p class="story-desc story-desc-dark">${escapeHtml(data.subtitle)}</p>
            <div class="story-url-pill">
              <span class="story-url-dot"></span>
              <span>${escapeHtml(data.url)}</span>
            </div>
          </header>

          <section class="story-phone-stage-dark">
            <div class="story-phone-frame">
              <div class="story-phone-screen">
                <img src="/screenshots/${escapeHtml(data.screenshot)}" alt="${escapeHtml(data.title)}" />
              </div>
            </div>
          </section>

          ${renderStoryLinkStickerZone(data.linkStickerNote, true)}
        </div>
      </main>
    `;
  }

  if (kind === 'story-demo-accounts') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
            <p class="story-desc">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-stack-md">
            ${data.accounts
              .map(
                (acc) => `
                  <div class="story-bento-card" style="background-color: ${acc.bg};">
                    <div class="story-bento-top">
                      <span class="story-role-badge" style="background-color: #FFFFFF; color: ${acc.fg};">
                        ${escapeHtml(acc.role)}
                      </span>
                    </div>
                    <div class="story-email-line">${escapeHtml(acc.email)}</div>
                    <p class="story-card-note">${escapeHtml(acc.note)}</p>
                  </div>
                `
              )
              .join('')}
          </section>

          <section class="story-password-box">
            <span class="story-password-label">${escapeHtml(data.passwordLabel)}</span>
            <span class="story-password-pill">${escapeHtml(data.passwordValue)}</span>
          </section>
        </div>
      </main>
    `;
  }

  if (kind === 'story-phone-checklist') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
            <p class="story-desc">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-phone-stage-light">
            <div class="story-phone-frame-md">
              <div class="story-phone-screen">
                <img src="/screenshots/${escapeHtml(data.screenshot)}" alt="${escapeHtml(data.title)}" />
              </div>
            </div>
          </section>

          <section class="story-checklist-bento" style="background-color: ${data.toneBg};">
            <div class="story-check-grid">
              ${data.checks
                .map(
                  (item) => `
                    <div class="story-check-item">
                      <span class="story-check-badge" style="background-color: ${data.toneFg};">✓</span>
                      <span>${escapeHtml(item)}</span>
                    </div>
                  `
                )
                .join('')}
            </div>
          </section>
        </div>
      </main>
    `;
  }

  if (kind === 'story-desktop-checklist') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
            <p class="story-desc">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-desktop-stage" style="background-color: ${data.toneBg};">
            <div class="browser-frame">
              <div class="browser-bar">
                <div class="browser-dots">
                  <span></span><span></span><span></span>
                </div>
                <div class="browser-url">${escapeHtml(data.browserUrl)}</div>
              </div>
              <div class="browser-screen-16-10">
                <img src="/screenshots/${escapeHtml(data.screenshot)}" alt="${escapeHtml(data.title)}" />
              </div>
            </div>
          </section>

          <section class="story-check-grid story-check-grid-cards">
            ${data.checks
              .map(
                (item) => `
                  <div class="story-surface-check">
                    <span class="story-check-badge" style="background-color: ${data.toneFg};">✓</span>
                    <span>${escapeHtml(item)}</span>
                  </div>
                `
              )
              .join('')}
          </section>
        </div>
      </main>
    `;
  }

  if (kind === 'story-pilot-offer') {
    return `
      <main class="canvas canvas-obsidian story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: true,
          })}

          <header class="story-header">
            <span class="pill pill-cream">${escapeHtml(data.badge)}</span>
            <h1 class="story-h1 story-h1-dark">${escapeHtml(data.title)}</h1>
            <p class="story-desc story-desc-dark">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-stack-md">
            <div class="story-pilot-hero">
              <span class="story-pilot-hero-tag">${escapeHtml(data.heroLabel)}</span>
              <h2 class="story-pilot-hero-title">${escapeHtml(data.heroTitle)}</h2>
              <p class="story-pilot-hero-desc">${escapeHtml(data.heroDesc)}</p>
            </div>

            ${data.highlights
              .map(
                (h) => `
                  <div class="story-dark-card">
                    <div class="story-dark-card-head">
                      <span class="story-dot" style="background-color: ${h.dot};"></span>
                      <span class="story-dark-card-title">${escapeHtml(h.title)}</span>
                    </div>
                    <p class="story-dark-card-desc">${escapeHtml(h.desc)}</p>
                  </div>
                `
              )
              .join('')}
          </section>
        </div>
      </main>
    `;
  }

  if (kind === 'story-pilot-onboarding') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
            <p class="story-desc">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-stack-sm">
            ${data.items
              .map(
                (item) => `
                  <div class="story-pastel-check-row" style="background-color: ${item.bg};">
                    <span class="story-check-badge story-check-badge-lg" style="background-color: ${item.fg};">✓</span>
                    <span class="story-pastel-check-text">${escapeHtml(item.title)}</span>
                  </div>
                `
              )
              .join('')}
          </section>

          <section class="story-obsidian-cta">
            <span class="pill pill-cream">${escapeHtml(data.ctaLabel)}</span>
            <div class="story-cta-btn tabular-nums">${escapeHtml(data.ctaButton)}</div>
            <p class="story-cta-sub">${escapeHtml(data.ctaSub)}</p>
          </section>

          ${renderStoryLinkStickerZone(data.linkStickerNote, false)}
        </div>
      </main>
    `;
  }

  if (kind === 'story-pricing-tiers') {
    return `
      <main class="canvas canvas-obsidian story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: true,
          })}

          <header class="story-header">
            <h1 class="story-h1 story-h1-dark">${escapeHtml(data.title)}</h1>
            <p class="story-desc story-desc-dark">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-stack-sm">
            ${data.tiers
              .map(
                (tier) => `
                  <div class="story-tier-card">
                    <div class="story-tier-left">
                      <div class="story-tier-name-row">
                        <span class="story-tier-name">${escapeHtml(tier.name)}</span>
                        <span class="story-tier-cap tabular-nums" style="background-color: ${tier.bg}; color: ${tier.fg};">
                          ${escapeHtml(tier.students)}
                        </span>
                      </div>
                      <div class="story-tier-per tabular-nums">${escapeHtml(tier.perStudent)}</div>
                    </div>
                    <div class="story-tier-price tabular-nums">${escapeHtml(tier.price)}</div>
                  </div>
                `
              )
              .join('')}
          </section>

          <div class="story-dark-footnote">
            <span class="story-dot" style="background-color: #34D399;"></span>
            <span>${escapeHtml(data.footnote)}</span>
          </div>
        </div>
      </main>
    `;
  }

  if (kind === 'story-pricing-savings') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
            <p class="story-desc">${escapeHtml(data.subtitle)}</p>
          </header>

          <section class="story-stack-sm">
            ${data.rows
              .map(
                (r) => `
                  <div class="story-savings-card">
                    <div class="story-savings-top">
                      <div>
                        <span class="story-savings-students tabular-nums">${escapeHtml(r.students)}</span>
                        <span class="story-savings-detail tabular-nums"> · ${escapeHtml(r.detail)}</span>
                      </div>
                      <span class="story-savings-pct tabular-nums">${escapeHtml(r.pct)}</span>
                    </div>
                    <div class="story-savings-amount tabular-nums">${escapeHtml(r.savings)}</div>
                    <div class="story-savings-track">
                      <div class="story-savings-fill" style="width: ${escapeHtml(r.barWidth)};"></div>
                    </div>
                  </div>
                `
              )
              .join('')}
          </section>

          <section class="story-promo-card">
            <div class="story-promo-title">${escapeHtml(data.promoTitle)}</div>
            <div class="story-promo-pills">
              ${data.promoItems
                .map(
                  (item) => `
                    <span class="story-promo-pill">${escapeHtml(item)}</span>
                  `
                )
                .join('')}
            </div>
          </section>
        </div>
      </main>
    `;
  }

  if (kind === 'story-faq') {
    return `
      <main class="canvas canvas-warm story-canvas">
        <div class="story-safe-frame">
          ${renderStoryTopBar({
            handle: data.handle,
            highlightTag: data.highlightTag,
            slideCounter: data.slideCounter,
            dark: false,
          })}

          <header class="story-header">
            <h1 class="story-h1">${escapeHtml(data.title)}</h1>
          </header>

          <section class="story-faq-stack">
            ${data.cards
              .map(
                (card) => `
                  <div class="story-faq-card" style="background-color: ${card.bg};">
                    <div class="story-faq-q-row">
                      <span class="story-faq-q-badge" style="background-color: ${card.fg};">${escapeHtml(card.qLabel)}</span>
                      <h2 class="story-faq-q">${escapeHtml(card.question)}</h2>
                    </div>
                    <div class="story-faq-answer-box">
                      <p class="story-faq-a tabular-nums">${escapeHtml(card.answer)}</p>
                    </div>
                  </div>
                `
              )
              .join('')}
          </section>

          ${
            data.linkStickerNote
              ? renderStoryLinkStickerZone(data.linkStickerNote, false)
              : `<div class="story-hint-chip"><span>${escapeHtml(data.footerNote)}</span></div>`
          }
        </div>
      </main>
    `;
  }

  throw new Error(`Unknown asset kind: ${kind}`);
}

function buildHtml(asset) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(asset.id)}</title>
  <style>
    @font-face {
      font-family: 'Plus Jakarta Sans';
      src: url('/fonts/400Regular/PlusJakartaSans_400Regular.ttf') format('truetype');
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: 'Plus Jakarta Sans';
      src: url('/fonts/500Medium/PlusJakartaSans_500Medium.ttf') format('truetype');
      font-weight: 500;
      font-style: normal;
    }
    @font-face {
      font-family: 'Plus Jakarta Sans';
      src: url('/fonts/600SemiBold/PlusJakartaSans_600SemiBold.ttf') format('truetype');
      font-weight: 600;
      font-style: normal;
    }
    @font-face {
      font-family: 'Plus Jakarta Sans';
      src: url('/fonts/700Bold/PlusJakartaSans_700Bold.ttf') format('truetype');
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: 'Plus Jakarta Sans';
      src: url('/fonts/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf') format('truetype');
      font-weight: 800;
      font-style: normal;
    }

    :root {
      --obsidian: #141416;
      --obsidian-card: #1C1C20;
      --obsidian-hover: #27272A;
      --obsidian-border: #2E2E32;
      --obsidian-muted: #A1A1AA;
      --obsidian-fg: #FAFAFA;
      --cream-badge: #FAF3DF;
      --cream-border: #F5E6B8;
      --cream-text: #78350F;
      --surface: #FFFFFF;
      --warm-canvas: #F7F7F5;
      --warm-tray: #EFEFEB;
      --warm-tray-border: #E5E5E0;
      --pill-surface: #F4F4F5;
      --ice-blue: #EAF3FE;
      --ice-blue-text: #1D4ED8;
      --ice-blue-cta: #D6E8FF;
      --ice-blue-bar: #3B82F6;
      --lavender: #EDE7FA;
      --lavender-text: #5B21B6;
      --mint: #E2F5E9;
      --mint-text: #166534;
      --butter: #FCF4DC;
      --butter-text: #92400E;
      --pastel-muted: #3F3F46;
      --fg: #09090B;
      --muted-fg: #52525B;
      --border: #E4E4E7;
      --chart-mint-fg: #34D399;
      --radius-md: 14px;
      --radius-lg: 20px;
      --radius-xl: 24px;
      --radius-pill: 9999px;
      --font-sans: 'Plus Jakarta Sans', sans-serif;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      width: ${asset.width}px;
      height: ${asset.height}px;
      overflow: hidden;
      font-family: var(--font-sans);
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
    }

    .tabular-nums {
      font-variant-numeric: tabular-nums;
    }

    .canvas {
      width: ${asset.width}px;
      height: ${asset.height}px;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .canvas-obsidian {
      background-color: var(--obsidian);
      color: var(--obsidian-fg);
    }

    .canvas-warm {
      background-color: var(--warm-canvas);
      color: var(--fg);
    }

    .text-accent-blue {
      color: var(--ice-blue-cta);
      display: block;
    }

    .text-mint {
      color: var(--chart-mint-fg);
    }

    /* Profile Photo (1080x1080, <=70% safe zone = 756px) */
    .profile-canvas {
      align-items: center;
      justify-content: center;
    }

    .profile-outer-ring {
      width: 680px;
      height: 680px;
      border-radius: var(--radius-pill);
      border: 2px solid var(--obsidian-border);
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at 50% 35%, #1E1E24 0%, #141416 74%);
    }

    .profile-card {
      width: 580px;
      height: 580px;
      border-radius: var(--radius-pill);
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* Highlights (1080x1920, center 540x540 safe circle) */
    .highlight-canvas {
      align-items: center;
      justify-content: center;
    }

    .highlight-safe-circle {
      width: 500px;
      height: 500px;
      border-radius: var(--radius-pill);
      background-color: var(--obsidian-card);
      border: 2px solid var(--obsidian-border);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 28px;
      padding: 36px;
    }

    .highlight-badge {
      width: 210px;
      height: 210px;
      border-radius: var(--radius-pill);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .highlight-label {
      font-size: 46px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.1;
      text-align: center;
    }

    /* Common Pills & Footer */
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 20px;
      border-radius: var(--radius-pill);
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.01em;
      width: fit-content;
    }

    .pill-obsidian {
      background-color: var(--obsidian);
      color: var(--obsidian-fg);
    }

    .pill-obsidian-blue {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      color: var(--ice-blue-cta);
    }

    .pill-cream {
      background-color: var(--cream-badge);
      color: var(--cream-text);
    }

    .ig-footer {
      height: 80px;
      padding: 0 56px 24px;
      margin-top: auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    .ig-footer-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .ig-footer-handle {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .ig-footer-dark .ig-footer-handle,
    .ig-footer-dark .ig-footer-center,
    .ig-footer-dark .ig-footer-counter {
      color: var(--obsidian-muted);
    }

    .ig-footer-light .ig-footer-handle {
      color: var(--fg);
    }

    .ig-footer-light .ig-footer-center,
    .ig-footer-light .ig-footer-counter {
      color: var(--muted-fg);
    }

    .ig-footer-center {
      font-size: 19px;
      font-weight: 600;
    }

    .ig-footer-counter {
      font-size: 20px;
      font-weight: 700;
    }

    .ig-footer-dots {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .footer-dot {
      width: 8px;
      height: 8px;
      border-radius: var(--radius-pill);
      background-color: #D4D4D8;
    }

    .ig-footer-dark .footer-dot {
      background-color: #3F3F46;
    }

    .footer-dot.is-active {
      width: 24px;
      background-color: var(--ice-blue-bar);
    }

    /* Covers (1080x1350 with 1080x1080 center safe zone: y 135..1215) */
    .cover-canvas {
      justify-content: space-between;
    }

    .cover-safe-zone {
      margin-top: 145px;
      height: 1060px;
      padding: 40px 64px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 36px;
    }

    .cover-brand-row {
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .cover-logo-box {
      display: flex;
      border-radius: 16px;
      overflow: hidden;
    }

    .cover-title-dark {
      font-size: 74px;
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.035em;
      color: var(--obsidian-fg);
    }

    .cover-subtitle-dark {
      font-size: 30px;
      line-height: 1.48;
      color: var(--obsidian-muted);
      max-width: 860px;
    }

    .cover-role-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 18px;
      margin-top: 8px;
    }

    .obsidian-bento-tile {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: var(--radius-lg);
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .role-dot {
      width: 12px;
      height: 12px;
      border-radius: var(--radius-pill);
      margin-bottom: 6px;
    }

    .obsidian-tile-title {
      font-size: 24px;
      font-weight: 800;
      color: var(--obsidian-fg);
      letter-spacing: -0.02em;
    }

    .obsidian-tile-sub {
      font-size: 19px;
      font-weight: 500;
      color: var(--obsidian-muted);
    }

    /* Post 2 Light Cover */
    .cover-safe-light {
      gap: 28px;
    }

    .cover-butter-card {
      background-color: var(--butter);
      border-radius: 32px;
      padding: 52px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .cover-title-light {
      font-size: 66px;
      line-height: 1.09;
      font-weight: 800;
      letter-spacing: -0.035em;
      color: var(--fg);
    }

    .cover-subtitle-light {
      font-size: 29px;
      line-height: 1.48;
      color: var(--pastel-muted);
    }

    .cover-light-strip {
      background-color: var(--obsidian);
      color: var(--cream-badge);
      border-radius: var(--radius-lg);
      padding: 24px 32px;
      font-size: 25px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .strip-dot {
      width: 12px;
      height: 12px;
      border-radius: var(--radius-pill);
      background-color: var(--ice-blue-bar);
      flex-shrink: 0;
    }

    /* Inner Slides */
    .slide-canvas {
      justify-content: space-between;
    }

    .slide-header {
      padding: 52px 56px 0;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .slide-h1 {
      font-size: 52px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--fg);
    }

    .slide-h1-dark {
      color: var(--obsidian-fg);
    }

    .slide-desc {
      font-size: 24px;
      line-height: 1.45;
      color: var(--muted-fg);
      max-width: 900px;
    }

    .slide-desc-dark {
      color: var(--obsidian-muted);
    }

    /* Split Phone Feature (slide 02) */
    .split-feature-layout {
      padding: 56px 56px 24px;
      display: flex;
      gap: 36px;
      flex: 1;
      min-height: 0;
      align-items: stretch;
    }

    .split-left {
      width: 496px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 28px;
    }

    .slide-h1-compact {
      margin-top: 18px;
      font-size: 52px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--fg);
    }

    .slide-desc-compact {
      margin-top: 18px;
      font-size: 25px;
      line-height: 1.48;
      color: var(--muted-fg);
    }

    .bento-card-box {
      border-radius: var(--radius-xl);
      padding: 32px;
      display: flex;
      flex-direction: column;
      gap: 26px;
    }

    .bento-bullets {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .bento-bullet-row {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      font-size: 22px;
      line-height: 1.38;
      font-weight: 600;
      color: var(--fg);
    }

    .bullet-check {
      width: 28px;
      height: 28px;
      border-radius: var(--radius-pill);
      color: #FFFFFF;
      font-size: 16px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 2px;
    }

    .bento-white-chip {
      background-color: rgba(255, 255, 255, 0.88);
      color: var(--fg);
      border-radius: var(--radius-md);
      padding: 12px 18px;
      font-size: 18px;
      font-weight: 700;
      width: fit-content;
    }

    .split-right-stage {
      flex: 1;
      background-color: var(--warm-tray);
      border: 1px solid var(--warm-tray-border);
      border-radius: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }

    .phone-frame-lg {
      width: 382px;
      background-color: var(--obsidian);
      border-radius: 40px;
      padding: 12px;
      box-shadow: 0 20px 44px rgba(20, 20, 30, 0.16);
      position: relative;
    }

    .phone-screen-lg {
      width: 100%;
      aspect-ratio: 1560 / 3376;
      border-radius: 30px;
      overflow: hidden;
      background-color: #FFFFFF;
    }

    .phone-screen-lg img,
    .phone-screen-duo img,
    .phone-screen-reels img,
    .browser-screen-16-10 img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
      display: block;
    }

    /* Desktop Feature Slides (03, 04, 05) */
    .bento-stage {
      margin: 24px 56px 0;
      border-radius: 28px;
      padding: 24px;
    }

    .browser-frame {
      background-color: #FFFFFF;
      border-radius: 18px;
      border: 1px solid rgba(20, 20, 30, 0.10);
      box-shadow: 0 14px 34px rgba(20, 20, 30, 0.08);
      overflow: hidden;
    }

    .browser-bar {
      height: 38px;
      background-color: var(--obsidian);
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .browser-dots {
      display: flex;
      gap: 7px;
    }

    .browser-dots span {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: #3F3F46;
    }

    .browser-url {
      background-color: var(--obsidian-card);
      color: var(--obsidian-muted);
      border-radius: 8px;
      padding: 4px 14px;
      font-size: 13px;
      font-weight: 600;
    }

    .browser-screen-16-10 {
      width: 100%;
      aspect-ratio: 5120 / 3200;
      overflow: hidden;
      background-color: #FFFFFF;
    }

    .feature-chip-row {
      margin: 22px 56px 0;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }

    .surface-chip {
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 19px;
      font-weight: 700;
      color: var(--fg);
      box-shadow: 0 2px 8px rgba(20, 20, 30, 0.04);
    }

    .chip-dot {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      flex-shrink: 0;
    }

    /* Duo Feature (slide 06) */
    .warm-tray-stage {
      margin: 22px 56px 0;
      background-color: var(--warm-tray);
      border: 1px solid var(--warm-tray-border);
      border-radius: 26px;
      padding: 22px;
    }

    .duo-stage-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }

    .browser-frame-duo {
      width: 632px;
      flex-shrink: 0;
    }

    .browser-bar-sm {
      height: 32px;
      padding: 0 12px;
    }

    .browser-dots-sm span {
      width: 8px;
      height: 8px;
    }

    .browser-url-sm {
      font-size: 12px;
      padding: 3px 10px;
    }

    .phone-frame-duo {
      width: 264px;
      flex-shrink: 0;
      background-color: var(--obsidian);
      border-radius: 30px;
      padding: 9px;
      box-shadow: 0 16px 36px rgba(20, 20, 30, 0.16);
    }

    .phone-screen-duo {
      width: 100%;
      aspect-ratio: 1560 / 3376;
      border-radius: 22px;
      overflow: hidden;
      background-color: #FFFFFF;
    }

    .duo-card-grid {
      margin: 20px 56px 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }

    .duo-bento-card {
      border-radius: var(--radius-lg);
      padding: 24px 26px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .duo-bento-label {
      font-size: 18px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .duo-bento-text {
      font-size: 21px;
      line-height: 1.4;
      font-weight: 600;
      color: var(--fg);
    }

    /* CTA Dark (post 1 slide 07) */
    .cta-dark-wrap {
      padding: 84px 64px 24px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 44px;
      flex: 1;
    }

    .cta-dark-title {
      margin-top: 22px;
      font-size: 66px;
      line-height: 1.09;
      font-weight: 800;
      letter-spacing: -0.035em;
      color: var(--obsidian-fg);
    }

    .cta-dark-sub {
      margin-top: 22px;
      font-size: 27px;
      line-height: 1.48;
      color: var(--obsidian-muted);
      max-width: 860px;
    }

    .cta-obsidian-box {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 28px;
      padding: 40px;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .cta-pill-btn {
      background-color: var(--ice-blue-cta);
      color: var(--fg);
      border-radius: var(--radius-pill);
      padding: 20px 36px;
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.02em;
      width: fit-content;
    }

    .cta-box-sub {
      font-size: 24px;
      line-height: 1.45;
      color: var(--obsidian-fg);
      font-weight: 600;
    }

    .cta-facts-list {
      margin-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      border-top: 1px solid var(--obsidian-border);
      padding-top: 22px;
    }

    .cta-fact-row {
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 22px;
      font-weight: 600;
      color: var(--obsidian-muted);
    }

    .cta-fact-dot {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: var(--chart-mint-fg);
      flex-shrink: 0;
    }

    /* Comparison Cards (Post 2 slides 02-04) */
    .compare-stack {
      margin: 28px 56px 0;
      display: flex;
      flex-direction: column;
      gap: 18px;
      flex: 1;
      justify-content: center;
    }

    .compare-card {
      border-radius: 28px;
      padding: 40px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .compare-card-after {
      box-shadow: 0 10px 28px rgba(20, 20, 30, 0.06);
    }

    .compare-badge-before {
      background-color: rgba(255, 255, 255, 0.85);
      border-radius: var(--radius-pill);
      padding: 8px 18px;
      font-size: 19px;
      font-weight: 800;
      width: fit-content;
    }

    .compare-badge-after {
      background-color: var(--obsidian);
      color: var(--obsidian-fg);
      border-radius: var(--radius-pill);
      padding: 8px 18px;
      font-size: 19px;
      font-weight: 800;
      width: fit-content;
    }

    .compare-text {
      font-size: 31px;
      line-height: 1.38;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--fg);
    }

    .compare-arrow-row {
      display: flex;
      justify-content: center;
    }

    .compare-arrow-pill {
      background-color: var(--surface);
      border: 1px solid var(--border);
      color: var(--fg);
      border-radius: var(--radius-pill);
      padding: 10px 22px;
      font-size: 20px;
      font-weight: 700;
    }

    .compare-footnote {
      margin: 22px 56px 16px;
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 20px 26px;
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 21px;
      font-weight: 600;
      color: var(--pastel-muted);
    }

    .footnote-dot {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: var(--ice-blue-bar);
      flex-shrink: 0;
    }

    /* Pricing Slide (Post 2 slide 05) */
    .pricing-bento-grid {
      margin: 28px 56px 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }

    .pricing-tier-card {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 24px;
      padding: 32px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .pricing-tier-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .pricing-tier-name {
      font-size: 28px;
      font-weight: 800;
      color: var(--obsidian-fg);
      letter-spacing: -0.02em;
    }

    .pricing-tier-cap {
      padding: 7px 14px;
      border-radius: var(--radius-pill);
      font-size: 17px;
      font-weight: 800;
    }

    .pricing-tier-price-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }

    .pricing-tier-price {
      font-size: 46px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--obsidian-fg);
      line-height: 1.05;
    }

    .pricing-tier-unit {
      font-size: 21px;
      font-weight: 600;
      color: var(--obsidian-muted);
    }

    .pricing-tier-sub {
      font-size: 20px;
      font-weight: 600;
      color: var(--chart-mint-fg);
    }

    .savings-callout {
      margin: 24px 56px 16px;
      background-color: var(--mint);
      border-radius: 24px;
      padding: 28px 32px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .savings-title {
      font-size: 27px;
      font-weight: 800;
      color: var(--mint-text);
      letter-spacing: -0.02em;
    }

    .savings-sub {
      font-size: 21px;
      font-weight: 600;
      color: var(--pastel-muted);
    }

    /* CTA Light (Post 2 slide 06) */
    .cta-light-wrap {
      padding: 56px 56px 16px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 28px;
      flex: 1;
    }

    .cta-light-wrap header {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .cta-light-obsidian-card {
      background-color: var(--obsidian);
      border-radius: 30px;
      padding: 44px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .cta-card-h2 {
      font-size: 46px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--obsidian-fg);
      line-height: 1.12;
    }

    .cta-card-p {
      font-size: 24px;
      line-height: 1.48;
      color: var(--obsidian-muted);
    }

    .cta-light-facts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }

    .surface-chip-lg {
      padding: 22px 24px;
      font-size: 21px;
    }

    /* Reels Cover (1080x1920, strictly inside center 1080x1080 safe zone y=420..1500) */
    .reels-canvas {
      justify-content: center;
      align-items: center;
    }

    .reels-ambient-top,
    .reels-ambient-bottom {
      position: absolute;
      left: 56px;
      right: 56px;
      height: 1px;
      background-color: var(--obsidian-border);
    }

    .reels-ambient-top {
      top: 390px;
    }

    .reels-ambient-bottom {
      bottom: 390px;
    }

    .reels-safe-frame {
      width: 968px;
      height: 1040px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
    }

    .reels-header {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .reels-badge-row {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .reels-title {
      font-size: 62px;
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.035em;
      color: var(--obsidian-fg);
    }

    .reels-subtitle {
      font-size: 25px;
      line-height: 1.42;
      color: var(--obsidian-muted);
      max-width: 820px;
    }

    .reels-devices-stage {
      position: relative;
      height: 616px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }

    .reels-desktop-wrap {
      width: 650px;
      flex-shrink: 0;
    }

    .browser-frame-reels {
      border-color: var(--obsidian-border);
      box-shadow: 0 24px 56px rgba(0, 0, 0, 0.45);
    }

    .reels-phone-wrap {
      width: 274px;
      flex-shrink: 0;
    }

    .phone-frame-reels {
      width: 274px;
      background-color: var(--obsidian-card);
      border: 2px solid var(--obsidian-border);
      border-radius: 34px;
      padding: 10px;
      box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55);
    }

    .phone-screen-reels {
      width: 100%;
      aspect-ratio: 1560 / 3376;
      border-radius: 24px;
      overflow: hidden;
      background-color: #FFFFFF;
    }

    .reels-bottom-pill {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      color: var(--obsidian-fg);
      border-radius: var(--radius-pill);
      padding: 16px 28px;
      font-size: 22px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 12px;
      width: fit-content;
    }

    .reels-pill-dot {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: var(--ice-blue-bar);
    }

    /* Highlight Story Slides (1080x1920, top 220px clear, bottom 250px clear, sides >=64px) */
    .story-canvas {
      padding: 220px 64px 250px;
    }

    .story-safe-frame {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
    }

    .story-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    .story-tag-pill {
      font-size: 19px;
      padding: 9px 18px;
    }

    .story-brand-lockup {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .story-brand-lockup.is-dark {
      color: var(--obsidian-muted);
    }

    .story-brand-lockup.is-light {
      color: var(--fg);
    }

    .story-header {
      display: flex;
      flex-direction: column;
      gap: 14px;
      flex-shrink: 0;
    }

    .story-h1 {
      font-size: 54px;
      line-height: 1.1;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--fg);
    }

    .story-h1-dark {
      color: var(--obsidian-fg);
    }

    .story-desc {
      font-size: 24px;
      line-height: 1.44;
      color: var(--muted-fg);
    }

    .story-desc-dark {
      color: var(--obsidian-muted);
    }

    .story-url-pill {
      margin-top: 4px;
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      color: var(--ice-blue-cta);
      border-radius: var(--radius-pill);
      padding: 12px 22px;
      font-size: 22px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 12px;
      width: fit-content;
    }

    .story-url-dot {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: var(--chart-mint-fg);
    }

    .story-phone-stage-dark {
      flex: 1;
      min-height: 0;
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 30px;
      padding: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .story-phone-stage-light {
      flex: 1;
      min-height: 0;
      background-color: var(--warm-tray);
      border: 1px solid var(--warm-tray-border);
      border-radius: 28px;
      padding: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .story-phone-frame {
      width: 316px;
      background-color: var(--obsidian);
      border: 2px solid var(--obsidian-border);
      border-radius: 38px;
      padding: 10px;
      box-shadow: 0 24px 54px rgba(0, 0, 0, 0.48);
    }

    .story-phone-frame-md {
      width: 282px;
      background-color: var(--obsidian);
      border-radius: 36px;
      padding: 10px;
      box-shadow: 0 20px 44px rgba(20, 20, 30, 0.16);
    }

    .story-phone-screen {
      width: 100%;
      aspect-ratio: 1560 / 3376;
      border-radius: 28px;
      overflow: hidden;
      background-color: #FFFFFF;
    }

    .story-phone-screen img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
      display: block;
    }

    .story-link-zone {
      height: 82px;
      border-radius: 18px;
      padding: 0 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      font-size: 19px;
      font-weight: 700;
      flex-shrink: 0;
    }

    .story-link-zone-dark {
      border: 1px solid var(--obsidian-border);
      background-color: var(--obsidian-card);
      color: var(--ice-blue-cta);
    }

    .story-link-zone-light {
      border: 1px solid var(--border);
      background-color: var(--surface);
      color: var(--fg);
    }

    .story-link-dot {
      width: 9px;
      height: 9px;
      border-radius: var(--radius-pill);
      background-color: var(--ice-blue-bar);
      flex-shrink: 0;
    }

    .story-stack-md {
      display: flex;
      flex-direction: column;
      gap: 20px;
      flex: 1;
      justify-content: center;
    }

    .story-stack-sm {
      display: flex;
      flex-direction: column;
      gap: 16px;
      flex: 1;
      justify-content: center;
    }

    .story-bento-card {
      border-radius: 24px;
      padding: 28px 30px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .story-bento-top {
      display: flex;
      align-items: center;
    }

    .story-role-badge {
      padding: 7px 16px;
      border-radius: var(--radius-pill);
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.01em;
    }

    .story-email-line {
      font-size: 29px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--fg);
    }

    .story-card-note {
      font-size: 21px;
      line-height: 1.4;
      font-weight: 500;
      color: var(--pastel-muted);
    }

    .story-password-box {
      background-color: var(--obsidian);
      border-radius: 22px;
      padding: 24px 30px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-shrink: 0;
    }

    .story-password-label {
      font-size: 22px;
      font-weight: 600;
      color: var(--obsidian-muted);
    }

    .story-password-pill {
      background-color: var(--cream-badge);
      color: var(--cream-text);
      border-radius: var(--radius-pill);
      padding: 12px 24px;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.01em;
    }

    .story-checklist-bento {
      border-radius: 24px;
      padding: 24px 26px;
      flex-shrink: 0;
    }

    .story-check-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px 20px;
    }

    .story-check-grid-cards {
      flex-shrink: 0;
    }

    .story-check-item {
      background-color: rgba(255, 255, 255, 0.88);
      border-radius: 16px;
      padding: 18px 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 20px;
      font-weight: 700;
      color: var(--fg);
      line-height: 1.3;
    }

    .story-surface-check {
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 20px 22px;
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 20px;
      font-weight: 700;
      color: var(--fg);
      line-height: 1.3;
      box-shadow: 0 2px 8px rgba(20, 20, 30, 0.04);
    }

    .story-check-badge {
      width: 28px;
      height: 28px;
      border-radius: var(--radius-pill);
      color: #FFFFFF;
      font-size: 16px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .story-check-badge-lg {
      width: 34px;
      height: 34px;
      font-size: 18px;
    }

    .story-desktop-stage {
      border-radius: 28px;
      padding: 24px;
      flex-shrink: 0;
    }

    .story-pilot-hero {
      background-color: var(--obsidian-card);
      border: 2px solid var(--chart-mint-fg);
      border-radius: 28px;
      padding: 36px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .story-pilot-hero-tag {
      color: var(--chart-mint-fg);
      font-size: 19px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .story-pilot-hero-title {
      font-size: 42px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--obsidian-fg);
    }

    .story-pilot-hero-desc {
      font-size: 23px;
      line-height: 1.45;
      color: var(--obsidian-muted);
    }

    .story-dark-card {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 24px;
      padding: 28px 32px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .story-dark-card-head {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .story-dot {
      width: 12px;
      height: 12px;
      border-radius: var(--radius-pill);
      flex-shrink: 0;
    }

    .story-dark-card-title {
      font-size: 26px;
      font-weight: 800;
      color: var(--obsidian-fg);
      letter-spacing: -0.02em;
    }

    .story-dark-card-desc {
      font-size: 21px;
      line-height: 1.42;
      color: var(--obsidian-muted);
    }

    .story-pastel-check-row {
      border-radius: 20px;
      padding: 22px 26px;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .story-pastel-check-text {
      font-size: 24px;
      font-weight: 800;
      color: var(--fg);
      letter-spacing: -0.015em;
    }

    .story-obsidian-cta {
      background-color: var(--obsidian);
      border-radius: 26px;
      padding: 32px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      flex-shrink: 0;
    }

    .story-cta-btn {
      background-color: var(--ice-blue-cta);
      color: var(--fg);
      border-radius: var(--radius-pill);
      padding: 18px 28px;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: -0.02em;
      width: fit-content;
    }

    .story-cta-sub {
      font-size: 21px;
      font-weight: 600;
      color: var(--obsidian-muted);
    }

    .story-tier-card {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 24px;
      padding: 26px 30px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
    }

    .story-tier-left {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .story-tier-name-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .story-tier-name {
      font-size: 28px;
      font-weight: 800;
      color: var(--obsidian-fg);
      letter-spacing: -0.02em;
    }

    .story-tier-cap {
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      font-size: 17px;
      font-weight: 800;
    }

    .story-tier-per {
      font-size: 20px;
      font-weight: 600;
      color: var(--chart-mint-fg);
    }

    .story-tier-price {
      font-size: 34px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--obsidian-fg);
      white-space: nowrap;
    }

    .story-dark-footnote {
      background-color: var(--obsidian-card);
      border: 1px solid var(--obsidian-border);
      border-radius: 18px;
      padding: 18px 24px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 20px;
      font-weight: 600;
      color: var(--obsidian-muted);
      flex-shrink: 0;
    }

    .story-savings-card {
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: 22px;
      padding: 22px 26px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 2px 10px rgba(20, 20, 30, 0.04);
    }

    .story-savings-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .story-savings-students {
      font-size: 22px;
      font-weight: 800;
      color: var(--fg);
    }

    .story-savings-detail {
      font-size: 19px;
      font-weight: 600;
      color: var(--muted-fg);
    }

    .story-savings-pct {
      background-color: var(--mint);
      color: var(--mint-text);
      border-radius: var(--radius-pill);
      padding: 6px 14px;
      font-size: 19px;
      font-weight: 800;
    }

    .story-savings-amount {
      font-size: 30px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--mint-text);
    }

    .story-savings-track {
      width: 100%;
      height: 10px;
      border-radius: var(--radius-pill);
      background-color: var(--warm-tray);
      overflow: hidden;
    }

    .story-savings-fill {
      height: 100%;
      border-radius: var(--radius-pill);
      background-color: var(--mint-text);
    }

    .story-promo-card {
      background-color: var(--butter);
      border-radius: 24px;
      padding: 26px 30px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      flex-shrink: 0;
    }

    .story-promo-title {
      font-size: 23px;
      font-weight: 800;
      color: var(--butter-text);
      letter-spacing: -0.015em;
    }

    .story-promo-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .story-promo-pill {
      background-color: var(--surface);
      color: var(--fg);
      border-radius: var(--radius-pill);
      padding: 12px 20px;
      font-size: 20px;
      font-weight: 800;
    }

    .story-faq-stack {
      display: flex;
      flex-direction: column;
      gap: 24px;
      flex: 1;
      justify-content: center;
    }

    .story-faq-card {
      border-radius: 28px;
      padding: 34px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .story-faq-q-row {
      display: flex;
      align-items: flex-start;
      gap: 16px;
    }

    .story-faq-q-badge {
      color: #FFFFFF;
      border-radius: var(--radius-pill);
      padding: 8px 16px;
      font-size: 19px;
      font-weight: 800;
      flex-shrink: 0;
      margin-top: 4px;
    }

    .story-faq-q {
      font-size: 32px;
      line-height: 1.22;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--fg);
    }

    .story-faq-answer-box {
      background-color: rgba(255, 255, 255, 0.9);
      border-radius: 20px;
      padding: 24px 26px;
    }

    .story-faq-a {
      font-size: 24px;
      line-height: 1.46;
      font-weight: 600;
      color: var(--pastel-muted);
    }

    .story-hint-chip {
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      padding: 18px 28px;
      font-size: 20px;
      font-weight: 700;
      color: var(--muted-fg);
      text-align: center;
      flex-shrink: 0;
    }
  </style>
</head>
<body>
  ${renderAssetBody(asset)}
</body>
</html>`;
}

function startAssetServer(assetMap) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];

      if (urlPath.startsWith('/asset/')) {
        const id = decodeURIComponent(urlPath.slice('/asset/'.length));
        const asset = assetMap.get(id);
        if (!asset) {
          res.writeHead(404);
          res.end('Asset not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildHtml(asset));
        return;
      }

      if (urlPath === '/favicon.svg') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
        fs.createReadStream(FAVICON_PATH).pipe(res);
        return;
      }

      if (urlPath.startsWith('/screenshots/')) {
        const rel = urlPath.slice('/screenshots/'.length);
        const target = path.resolve(SCREENSHOTS_DIR, rel);
        if (!target.startsWith(SCREENSHOTS_DIR + path.sep) || !fs.existsSync(target)) {
          res.writeHead(404);
          res.end('Screenshot not found');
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
          res.end('Font not found');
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

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') {
    throw new Error(`Missing IHDR chunk in ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
  };
}

function assertNoEmDash() {
  const filesToCheck = [CONTENT_PATH, fileURLToPath(import.meta.url)];
  for (const file of filesToCheck) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\u2014')) {
      throw new Error(`Forbidden Unicode em dash (U+2014) found in ${file}`);
    }
  }
}

async function main() {
  const tStart = Date.now();
  assertNoEmDash();

  const assets = buildLaunchAssets();
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const chromeBin = findChromeBinary();
  const { server, port } = await startAssetServer(assetMap);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neoschola-ig-'));

  let chromeProc = null;
  let cdp = null;

  try {
    const launched = await launchChrome(chromeBin, userDataDir);
    chromeProc = launched.proc;
    cdp = new CdpClient(launched.wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    for (const asset of assets) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: asset.width,
        height: asset.height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      const loadDone = cdp.once('Page.loadEventFired');
      await cdp.send('Page.navigate', {
        url: `http://127.0.0.1:${port}/asset/${encodeURIComponent(asset.id)}`,
      });
      await loadDone;

      const check = await cdp.send('Runtime.evaluate', {
        expression: `(async () => {
          await document.fonts.ready;
          const imgs = Array.from(document.images);
          for (const img of imgs) {
            if (!img.complete) {
              await new Promise((res, rej) => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', () => rej(new Error('Image failed: ' + img.src)), { once: true });
              });
            }
            if (img.naturalWidth === 0) throw new Error('Broken image: ' + img.src);
            if (typeof img.decode === 'function') await img.decode().catch(() => {});
          }
          const htmlText = document.body.innerText || '';
          if (htmlText.includes('\\u2014')) throw new Error('Em dash detected in rendered DOM');
          const de = document.documentElement;
          return {
            scrollWidth: de.scrollWidth,
            clientWidth: de.clientWidth,
            scrollHeight: de.scrollHeight,
            clientHeight: de.clientHeight,
            fontsLoaded: document.fonts.size,
          };
        })()`,
        awaitPromise: true,
        returnByValue: true,
      });

      if (check.exceptionDetails) {
        throw new Error(`Page error on ${asset.id}: ${JSON.stringify(check.exceptionDetails)}`);
      }
      const metrics = check.result?.value;
      if (!metrics || metrics.scrollWidth > metrics.clientWidth || metrics.scrollHeight > metrics.clientHeight) {
        throw new Error(
          `Layout overflow on ${asset.id}: ${metrics?.scrollWidth}x${metrics?.scrollHeight} > ${metrics?.clientWidth}x${metrics?.clientHeight}`
        );
      }

      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: asset.width, height: asset.height, scale: 1 },
      });

      const destPath = path.join(OUT_ROOT, asset.outPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, Buffer.from(shot.data, 'base64'));
    }
  } finally {
    if (cdp) cdp.close();
    if (chromeProc && chromeProc.exitCode === null) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 1500);
        chromeProc.once('exit', () => { clearTimeout(t); resolve(); });
        try { chromeProc.kill('SIGKILL'); } catch { clearTimeout(t); resolve(); }
      });
    }
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  // Post-render self-check
  console.log(`\nSelf-Check Summary (${assets.length} PNG Assets):`);
  console.log('------------------------------------------------------------------------');
  for (const asset of assets) {
    const fullPath = path.join(OUT_ROOT, asset.outPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing output PNG: ${fullPath}`);
    }
    const { width, height, bytes } = readPngDimensions(fullPath);
    if (width !== asset.width || height !== asset.height) {
      throw new Error(`Dimension mismatch on ${asset.outPath}: got ${width}x${height}, expected ${asset.width}x${asset.height}`);
    }
    if (bytes <= 10240) {
      throw new Error(`PNG too small (${bytes} bytes): ${asset.outPath}`);
    }
    console.log(`PASS  ${asset.outPath.padEnd(42)} ${`${width}x${height}`.padEnd(11)} ${(bytes / 1024).toFixed(1)} KB`);
  }
  console.log('------------------------------------------------------------------------');
  console.log(`Rendered & verified ${assets.length} PNGs in ${((Date.now() - tStart) / 1000).toFixed(1)}s -> ${OUT_ROOT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
