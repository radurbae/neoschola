# NeoSchola Landing Page v1.0.0 Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (delegated via T3 `delegate_task` on `gemini-4-hydrogen` with Neon orchestrating). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `apps/landing/` with v1.0.0 feature copy, a web-optimized 16:9 Apple Motion showcase, and an interactive flat-tier subscription & multi-platform cost comparison section.

**Architecture:** Pure static HTML/CSS/JS extending the existing Obsidian Slab + Pastel Bento system (`apps/landing/index.html`, `styles.css`, `script.js`) plus transcoded MP4 + poster in `apps/landing/assets/`. Disjoint file boundaries allow Media Prep (Task 1) and UI Redesign (Task 2) to execute in parallel before Verification & Antislop Audit (Task 3).

**Tech Stack:** HTML5, CSS3 custom properties (`DESIGN.md` tokens), vanilla ES6 JS, `ffmpeg` (for asset transcode), Playwright/Node verification script.

**Spec:** `docs/superpowers/specs/2026-12-02-landing-redesign-v1-design.md`

## Global Constraints
- Follow `docs/DESIGN.md` palette/tokens (`#141416`, `#1C1C20`, `#F7F7F5`, `#EFEFEB`, `#FFFFFF`, `#EAF3FE`/`#1D4ED8`, `#EDE7FA`/`#5B21B6`, `#E2F5E9`/`#166534`, `#FCF4DC`/`#92400E`, focus `#3B82F6`).
- Zero em dash (`—`) anywhere in `apps/landing/index.html` or `apps/landing/script.js` UI strings.
- All interactive elements: `min-height: 44px`, keyboard operable, visible focus ring, `cursor: pointer`, zero dead controls.
- All numeric prices/percentages/counts use `.tabular-nums` (`font-variant-numeric: tabular-nums`).
- Keep visible contacts (`+62-857-9170-2218`, `floccreativeid@gmail.com`) and existing interactive features (child switcher, role tabs, credential copy, demo links, lead form, mobile drawer).
- Keep `apps/landing/` zero-dependency static HTML/CSS/JS.

## Review Focus
1. **Mobile 360px/375px horizontal overflow:** 4-tier grid, billing switcher, video chapter bar, and 4-scale comparison bars must wrap/stack cleanly with `overflow-x: hidden` never clipping readable numbers.
2. **Billing math precision:** Semester (`-10%`) and Tahunan (`Gratis 2 bulan` = 10/12 monthly effective, e.g. Scale `Rp 2.500.000` -> `Rp 2.083.333/bln` / `Rp 25.000.000/thn`, effective `Rp 2.083/anak/bln`) must compute exact Rupiah formatting without floating-point artifacts.
3. **Video playback & reduced motion:** Video uses `preload="metadata"`, explicit `width="1280" height="720"`, poster fallback, Pause/Play + Mute/Unmute sync with native controls, and chapter seek works even before first play.
4. **WCAG AA contrast on dark Obsidian & Pastel cards:** Every label, muted caption, chart axis value, and badge on `#141416`/`#1C1C20` and pastel surfaces maintains >= 4.5:1 text contrast.
5. **Anchor & form prefill integrity:** Replacing `#skema-pilot` with `#biaya` leaves zero broken internal `#` links; clicking any tier CTA pre-fills `#lead-student-count` and `#lead-notes` cleanly without overwriting user-entered school name.

---

### Task 1: Media Asset Preparation (`gemini-4-hydrogen`, `thought_level: low`)

**Files:**
- Create: `apps/landing/assets/neoschola-motion-16x9.mp4`
- Create: `apps/landing/assets/neoschola-motion-poster.jpg`

**Interfaces:**
- Consumes: `apps/promo/out/v1.0.0/neoschola-v1.0.0-apple-motion-16x9.mp4`
- Produces:
  - `apps/landing/assets/neoschola-motion-16x9.mp4` (`1280x720`, H.264 `yuv420p`, `+faststart`, AAC 96k, <= 3.5 MB)
  - `apps/landing/assets/neoschola-motion-poster.jpg` (`1280x720`, crisp UI showcase frame, <= 180 KB)

- [ ] **Step 1: Transcode 16:9 Apple Motion video for web**
  Run `/usr/local/bin/ffmpeg` scaling to `1280:720`, `-c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k` (adjust CRF if > 3.5 MB so final size is <= 3.5 MB).
- [ ] **Step 2: Extract crisp poster frame**
  Inspect candidate timestamps (e.g., `00:00:02.5`, `00:00:06.5`, `00:00:29.5`) and save the sharpest non-blank product frame as `apps/landing/assets/neoschola-motion-poster.jpg` (`1280x720`, `-q:v 4`, <= 180 KB).
- [ ] **Step 3: Verify outputs**
  Confirm both files exist, check file sizes (`ls -lh`) and dimensions (`mdls`), report exact byte sizes and chosen poster timestamp.

---

### Task 2: Landing Page UI Redesign — HTML, CSS, JS (`gemini-4-hydrogen`, `thought_level: high`)

**Files:**
- Modify: `apps/landing/index.html`
- Modify: `apps/landing/styles.css`
- Modify: `apps/landing/script.js`

**Interfaces:**
- Consumes: `assets/neoschola-motion-16x9.mp4`, `assets/neoschola-motion-poster.jpg` (from Task 1), `docs/DESIGN.md`, `docs/PROPOSAL_SEKOLAH.md`, `apps/promo/out/perbandingan-biaya-neoschola.png`
- Produces:
  - `#video-motion` section with `#motion-video`, `#btn-video-play`, `#btn-video-mute`, `[data-video-chapter]` buttons (`0`, `4`, `8`, `18`, `20.5` seconds)
  - `#biaya` section with:
    - Billing segmented control (`[data-billing-period="monthly"|"semester"|"annual"]`)
    - 4 flat tier cards (`Starter`, `Reguler`, `Growth`, `Scale`) with `[data-tier-card]` dynamic price/effective-per-student displays + `[data-select-plan]` CTAs
    - Pilot Rp 0 banner + Custom Yayasan strip + transparent terms bar
    - `#perbandingan` interactive block: scale buttons (`[data-compare-scale="100"|"250"|"500"|"1000"]`), 4-scale multi-platform bar chart (NeoSchola vs Platform X Basic/Pro & Platform Y), live savings callout + compact comparison table vs Rp 10.000/siswa/bln, honest footnote (Platform Y & Z), and existing governance strip (UU PDP No. 27/2022)
  - Updated `#hero` & `#alur-peran` v1.0.0 feature copy (presensi per jam pelajaran WIB, Rapor Digital PDF, Excel `.xlsx`, status terbaca edaran)
  - `script.js` initializers: `initMotionVideo()`, `initPricingBilling()`, `initCostComparison()`, `initPlanPrefill()`

- [ ] **Step 1: Update `apps/landing/index.html`**
  - Update `<title>` / `<meta description>`, desktop/mobile nav & footer links (`#skema-pilot` -> `#biaya`, label `Biaya`).
  - Sync `#hero` facts & `#alur-peran` role cards to explicitly mention v1.0.0 features (presensi per jam pelajaran WIB & roll-up otomatis, Rapor Digital PDF, impor/ekspor Excel `.xlsx`, konfirmasi baca pengumuman).
  - Insert `#video-motion` section right after `#hero` (before `#masalah`) with 16:9 Obsidian Cinema Frame, `<video id="motion-video" width="1280" height="720" poster="assets/neoschola-motion-poster.jpg" preload="metadata" playsinline controls>`, accessible custom toolbar (Play/Pause, Suara Aktif/Bisukan, duration badge `0:35`), and 5 clickable chapter buttons (`0:00 Portal`, `0:04 Presensi WIB`, `0:08 Kalender & Izin`, `0:18 Rapor & Excel`, `0:21 Kuitansi SPP`).
  - Replace `#skema-pilot` with `#biaya` containing Pilot Rp 0 banner, Billing Switcher, 4 Flat Tier cards, Custom Yayasan strip, Terms bar, Multi-platform Comparison Chart + Interactive Scale Selector + Market Benchmark Table vs Rp 10.000/anak, Footnote, and UU PDP Governance strip.
  - Ensure ZERO em dash (`—`) characters in the entire file.
- [ ] **Step 2: Add cohesive Obsidian Slab + Pastel Bento styles in `apps/landing/styles.css`**
  - Style `#video-motion` cinema frame, chapter pills, controls bar, and `prefers-reduced-motion` handling.
  - Style `#biaya` pilot banner, segmented billing switcher, 4-column responsive tier grid (`1 col` < 640px, `2 col` >= 640px, `4 col` >= 1120px), Custom Yayasan bar, terms strip, comparison card, scale buttons, 4-group accessible bar chart (colors with >= 3:1 graphic contrast on `#141416`/`#1C1C20`, text >= 4.5:1), live savings summary box, and responsive comparison table.
  - Remove obsolete `.pricing-grid` / `.pricing-card-dark` / `.pricing-card-light` rules if replaced cleanly; preserve all other sections intact.
- [ ] **Step 3: Add interactive handlers in `apps/landing/script.js`**
  - `initMotionVideo()`: wire Play/Pause, Mute/Unmute, video state sync (`play`/`pause`/`volumechange`/`ended`), chapter seek buttons (`currentTime`, highlight active chapter on `timeupdate`, play on chapter click unless paused intentionally).
  - `initPricingBilling()`: toggle `monthly` / `semester` (-10%) / `annual` (10/12 effective = gratis 2 bulan), update all 4 tier cards' primary price, billing subtext, and per-student equivalent with exact `id-ID` Rupiah formatting.
  - `initCostComparison()`: sync `[data-compare-scale]` selector with highlighted bar group in the multi-platform chart AND live savings callout card (NeoSchola flat vs Platform X Basic/Pro, Platform Y, and Rp 10.000/anak market benchmark).
  - `initPlanPrefill()`: clicking `[data-select-plan]` sets `#lead-student-count` and `#lead-notes` (including active billing period), scrolls smoothly to `#kontak`, and focuses `#lead-school-name`.
  - Run `node --check apps/landing/script.js` to confirm clean syntax.

---

### Task 3: Browser Verification, Click-Through & Antislop Audit (`gemini-4-hydrogen`, `thought_level: low`)

**Files:**
- Verify: `apps/landing/index.html`, `apps/landing/styles.css`, `apps/landing/script.js`, `apps/landing/assets/*`

**Interfaces:**
- Consumes: Completed outputs of Task 1 and Task 2.
- Produces: Deterministic verification report (static checks + headless browser click-through across 1280px, 768px, 375px, 360px + antislop R-02/R-03/R-24/R-25/R-26/R-32/R-35/R-39/R-40 audit).

- [ ] **Step 1: Static hygiene & link check**
  - Verify 0 em dashes (`—`) in `index.html` & `script.js`.
  - Verify every `href="#..."` matches an existing `id`.
  - Verify `node --check apps/landing/script.js` exits 0.
  - Verify `assets/neoschola-motion-16x9.mp4` <= 3.5 MB and `assets/neoschola-motion-poster.jpg` <= 180 KB.
- [ ] **Step 2: Local HTTP serve & Playwright/headless DOM click-through**
  - Serve `apps/landing/` on an ephemeral localhost port.
  - Check zero console errors, zero page errors, zero 404 assets.
  - Click through every control: billing switcher (`Bulanan`, `Semester`, `Tahunan`), comparison scale (`100`, `250`, `500`, `1.000`), video chapter buttons + play/mute controls, tier CTA pre-fill into `#kontak`, hero child switcher, role tabs, copy buttons, lead form empty validation & valid submit, mobile drawer open/close.
  - Measure `document.documentElement.scrollWidth <= window.innerWidth` at `1280x800`, `768x1024`, `375x812`, `360x780`.
  - Check tap target heights (`>= 44px`) on interactive buttons/links.
- [ ] **Step 3: Orchestrator cross-check & final patch**
  - Neon inspects `rtk git diff`, fixes any minor defects found, re-runs verification fresh, and reports final evidence.
