# NeoSchola Instagram Launch Kit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (delegated via T3 `delegate_task` on `antigravity_2/gemini-4-hydrogen`, with Neon orchestrating, cross-checking, and doing final visual QA). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the complete `@neo_schola` Instagram Launch Kit consisting of a 30-day operational growth playbook (`docs/INSTAGRAM_GROWTH_PLAYBOOK.md`) and a zero-dependency HTML-to-PNG generator (`apps/promo/ig/`) that renders 20 launch-ready PNG assets (`apps/promo/out/ig-launch/`) using the exact NeoSchola Pastel Bento + Obsidian design system from the app and website.

**Architecture:** Disjoint two-track build executed in parallel: Track 1 authors the SSOT-aligned Indonesian operational playbook and 30-day calendar (`docs/INSTAGRAM_GROWTH_PLAYBOOK.md`); Track 2 builds the modular content data + HTML/CSS template renderer (`apps/promo/ig/content.mjs`, `apps/promo/ig/render-ig.mjs`) reusing headless Chrome, local `Plus Jakarta Sans` `.ttf` fonts, `apps/landing/favicon.svg`, and the 10 verified `v1.0.0` product screenshots to output 20 exact-dimension PNGs. Track 3 runs deterministic hygiene, dimension, contrast/safe-zone, and visual QA verification before Neon's final sign-off.

**Tech Stack:** Markdown (Indonesian operational copy), Node.js ESM (`.mjs`), HTML5/CSS3 custom properties matching `apps/landing/styles.css` & `docs/DESIGN.md`, local Headless Chrome (CDP / `--screenshot`), local `@expo-google-fonts/plus-jakarta-sans`. Zero new npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-instagram-launch-kit-design.md`

## Global Constraints
- **Official Handle:** `@neo_schola` (configurable via `process.env.IG_HANDLE || '@neo_schola'`).
- **Exact App & Website Design System (`docs/DESIGN.md` & `apps/landing/styles.css`):**
  - Obsidian: `--obsidian: #141416`, `--obsidian-card: #1C1C20`, `--obsidian-hover: #27272A`, `--obsidian-border: #2E2E32`, `--obsidian-muted: #A1A1AA`, `--obsidian-fg: #FAFAFA`.
  - Surfaces & Cream: `--surface: #FFFFFF`, `--warm-canvas: #F7F7F5`, `--warm-tray: #EFEFEB`, `--pill-surface: #F4F4F5`, `--cream-badge: #FAF3DF`, `--cream-border: #F5E6B8`, `--cream-text: #78350F`.
  - Pastel Bento: `--ice-blue: #EAF3FE` / `--ice-blue-text: #1D4ED8` / `--ice-blue-cta: #D6E8FF` / `--ice-blue-bar: #3B82F6`; `--lavender: #EDE7FA` / `--lavender-text: #5B21B6`; `--mint: #E2F5E9` / `--mint-text: #166534`; `--butter: #FCF4DC` / `--butter-text: #92400E`; `--pastel-muted: #3F3F46`; `--fg: #09090B`; `--muted-fg: #52525B`; `--border: #E4E4E7`.
  - Chart tokens: `--chart-neoschola: #3B82F6`, `--chart-x-basic: #14B8A6`, `--chart-x-pro: #F59E0B`, `--chart-y: #A855F7`, `--chart-mint-fg: #34D399`.
  - Radii: `--radius-md: 14px`, `--radius-lg: 20px`, `--radius-xl: 24px`, `--radius-pill: 9999px`.
  - Typography: `'Plus Jakarta Sans'` loaded locally from `node_modules/@expo-google-fonts/plus-jakarta-sans/{400Regular,500Medium,600SemiBold,700Bold,800ExtraBold}/` + `font-variant-numeric: tabular-nums` on all prices, percentages, and counts.
- **SSOT Business Facts (`docs/PROPOSAL_SEKOLAH.md` & `docs/THREADS_PROMO_PLAN_MUSE.md`):**
  - URLs: `https://neoschola.floc.site`, `https://app.neoschola.floc.site`.
  - Contacts: WhatsApp `+62 857-9170-2218`, email `floccreativeid@gmail.com`.
  - Demo accounts (`SDN Nusantara Harapan`, password `neoschola123`): `wali.budi@neoschola.demo`, `guru.ani@neoschola.demo`, `admin.tu@neoschola.demo`.
  - Offer: Pilot 1 Bulan Gratis (`Rp 0`) untuk 1-3 sekolah perintis (1-2 kelas percontohan, bantuan impor Excel, pelatihan daring guru & TU, evaluasi mingguan 15 menit, tanpa kontrak panjang).
  - Post-pilot flat tiers: Starter (`<= 100` siswa, `Rp 500.000/bln`), Reguler (`101-250`, `Rp 1.000.000/bln`), Growth (`251-500`, `Rp 1.500.000/bln`), Scale (`501-1.000`, `Rp 2.500.000/bln`); diskon 10% semester (6 bln) / gratis 2 bulan tahunan (12 bln); hemat 50%-75% vs benchmark `Rp 10.000/siswa/bln`.
- **Anti-Slop & Copy Integrity:**
  - ZERO Unicode em dash (`—`, `U+2014`) in `docs/INSTAGRAM_GROWTH_PLAYBOOK.md`, `apps/promo/ig/content.mjs`, and all rendered slides.
  - ZERO fabricated user counts, fake testimonials, fake ISO/SOC 2 claims, or real student data. Mention only "sesuai prinsip UU PDP No. 27 Tahun 2022" and readiness for "MoU/DPA".
- **Scope Boundary:** Do NOT modify `apps/landing/`, `apps/mobile/`, `apps/api/`, or `package.json`. Zero new npm dependencies.

## Review Focus
1. **Instagram Crop & UI Safe Zones:** Profile photo logo must sit inside <= 70% circular safe zone; 5 Highlight covers must center icon + short label inside a `540x540` circle on `1080x1920`; Carousel 4:5 covers (`1080x1350`) must keep primary title/badge inside the centered `1080x1080` grid square; Reels cover (`1080x1920`) must keep all text inside the centered `1080x1350` & `1080x1080` safe zone away from bottom caption and right action rails.
2. **Screenshot Aspect Ratio Fidelity:** Mobile screenshots (`01-wali-*`..`05-wali-*`) are portrait `1560x3376` (~0.462 ratio) and desktop/staff screenshots (`06-guru-*`..`10-admin-*`) are landscape `5120x3200` (16:10 ratio). Mockup frames must match each asset's natural orientation (`object-fit: cover; object-position: top center` or exact aspect box) with zero stretching or unreadable tiny UI.
3. **Offline Font & Image Determinism:** `render-ig.mjs` must serve local `.ttf` fonts and `.png`/`.svg` assets over localhost HTTP and wait for `document.fonts.ready` plus all `<img>` loads before capturing so zero system-font fallback or broken image icons appear.
4. **SSOT Pricing, Handle & Em-Dash Hygiene:** Automated checks must verify `@neo_schola` appears consistently, zero `U+2014` em dash exists in playbook/content data, and all tier prices match `docs/PROPOSAL_SEKOLAH.md` verbatim.
5. **Contrast & Calm Density (`antislop 4.0.0`):** Every text/background pair across Obsidian (`#141416`/`#1C1C20`) and Pastel Bento cards (`#EAF3FE`, `#E2F5E9`, `#FCF4DC`, `#EDE7FA`, `#F7F7F5`) must maintain >= 4.5:1 WCAG AA contrast, with <= ~35 words per visual slide and zero text overflow/clipping.

---

### Task 1: Operational Playbook & 30-Day Content Calendar (`gemini-4-hydrogen`, `thought_level: low`)

**Files:**
- Create: `docs/INSTAGRAM_GROWTH_PLAYBOOK.md`

**Interfaces:**
- Consumes: `docs/PROPOSAL_SEKOLAH.md`, `docs/PROMO_V1.0.0.md`, `docs/THREADS_PROMO_PLAN_MUSE.md`, `docs/OUTREACH_SALES_PLAYBOOK_V1.md`, `docs/DESIGN.md`, and the exact output asset manifest defined in Task 2 (`apps/promo/out/ig-launch/...` + `docs/paket-penawaran-v1.0.0/03c-...mp4` & `03-...mp4`).
- Produces: Complete self-contained operational guide `docs/INSTAGRAM_GROWTH_PLAYBOOK.md` ready for Day-0 profile setup and 30-day execution on `@neo_schola`.

- [ ] **Step 1: Author Sections 1-3 (SSOT, Guardrails, H0 Profile Setup, 5 Highlights & 4 Pillars)**
  - Section 1: Single Source of Truth (`@neo_schola`, URLs, WA/email, demo accounts, Pilot Rp 0 + 4 flat tiers, anti-slop & privacy rules).
  - Section 2: Setup Profil H0 (`@neo_schola`, Name field `NeoSchola | Portal Web Sekolah`, kategori akun, Bio <= 150 karakter terverifikasi panjangnya, Link in Bio, tombol aksi WA, checklist akun Bisnis/Kreator, serta naskah slide Story siap pakai untuk 5 Highlight: `Demo`, `Fitur`, `Pilot Rp0`, `Harga`, `FAQ`).
  - Section 3: Segmentasi audiens (Kepala Sekolah/Yayasan, Guru/TU, Wali Murid) dan 4 pilar konten (35% Edukasi/Pain Point, 30% Demo Fitur v1.0.0, 20% Penawaran/Transparansi Biaya & Privasi, 15% Komunikasi Resmi & Build-in-Public).
- [ ] **Step 2: Author Section 4 (30-Day Launch Calendar: 15 Main Posts + Weekly Story Cadence)**
  - Map Post 1, Post 2, Post 3 (Pinned Launch Grid, Hari 1-3) directly to the exact rendered paths in `apps/promo/out/ig-launch/` (`post1-carousel-kenalan/slide-01.png`..`slide-07.png`, `post2-carousel-masalah-wa/slide-01.png`..`slide-06.png`, `post3-reels-cover/cover-reels-launch.png` + `docs/paket-penawaran-v1.0.0/03c-Video-Apple-Motion-Story-IG-WA-NeoSchola-v1.0.0-9x16.mp4`).
  - Map Post 4..15 across Minggu 1-4 (including `03-Video-Promo-NeoSchola-v1.0.0-TTS-ID.mp4`, `apps/promo/out/perbandingan-biaya-neoschola.png`, and `apps/promo/out/v1.0.0/screenshots/*.png`) with Hari, Jam WIB, Pilar, Format, Aset/Sumber, Hook, Caption Verbatim siap salin, Hashtag terkurasi (5-8 tag), dan CTA (`DM "DEMO"`, `DM "PILOT"`, link bio).
  - Include weekly Story schedule (3-5x/week).
- [ ] **Step 3: Author Section 5 (Organic Growth SOP, DM Templates, Outreach/Threads Synergy & 30-Day KPIs)**
  - Safe daily engagement routine for brand-new accounts (anti-spam pacing).
  - 5 ready-to-paste DM reply templates (`DEMO`, `PILOT`, tanya harga/jumlah siswa, tanya privasi/instalasi, eskalasi jadwal demo 15 menit ke Rads/WA).
  - Synergy workflow with `docs/OUTREACH_SALES_PLAYBOOK_V1.md` and `docs/THREADS_PROMO_PLAN_MUSE.md`.
  - Realistic 30-day KPIs (Saves, Shares, Profile Visits, Bio Clicks, DM `DEMO`/`PILOT`, Booking Demo 15 menit).
- [ ] **Step 4: Self-check `docs/INSTAGRAM_GROWTH_PLAYBOOK.md`**
  - Verify zero em dash (`U+2014`), exact Bio character length <= 150, all 15 posts have verbatim captions, `@neo_schola` used consistently, and all referenced repo paths exist (or match Task 2 manifest).

---

### Task 2: IG Visual Asset Generator & 20-PNG Render Pipeline (`gemini-4-hydrogen`, `thought_level: high`)

**Files:**
- Create: `apps/promo/ig/content.mjs`
- Create: `apps/promo/ig/render-ig.mjs`
- Generate: 20 PNG files under `apps/promo/out/ig-launch/`:
  - `00-profile-photo.png` (`1080x1080`)
  - `highlights/highlight-01-demo.png` .. `highlight-05-faq.png` (`1080x1920`, 5 files)
  - `post1-carousel-kenalan/slide-01.png` .. `slide-07.png` (`1080x1350`, 7 files)
  - `post2-carousel-masalah-wa/slide-01.png` .. `slide-06.png` (`1080x1350`, 6 files)
  - `post3-reels-cover/cover-reels-launch.png` (`1080x1920`, 1 file)

**Interfaces:**
- Consumes:
  - `apps/landing/favicon.svg`
  - `apps/promo/out/v1.0.0/screenshots/{01-wali-beranda,02-wali-presensi-kalender,05-wali-spp,06-guru-dashboard,07-guru-presensi,08-guru-pengumuman,09-guru-akademik-rapor,10-admin-spp-excel}.png`
  - `node_modules/@expo-google-fonts/plus-jakarta-sans/{400Regular/PlusJakartaSans_400Regular.ttf,500Medium/PlusJakartaSans_500Medium.ttf,600SemiBold/PlusJakartaSans_600SemiBold.ttf,700Bold/PlusJakartaSans_700Bold.ttf,800ExtraBold/PlusJakartaSans_800ExtraBold.ttf}`
  - Chrome binary discovery pattern from `apps/promo/render-v1.mjs`
- Produces:
  - Exported `buildLaunchAssets(handle)` in `apps/promo/ig/content.mjs` returning the exact array of 20 asset descriptors `{ id, outPath, width, height, kind, data }`
  - CLI command `node apps/promo/ig/render-ig.mjs` (honoring `IG_HANDLE`, default `@neo_schola`) that renders all 20 PNGs and runs a built-in PNG header dimension + file size + zero-em-dash + zero-overflow self-check, exiting non-zero on any failure.

- [ ] **Step 1: Create `apps/promo/ig/content.mjs`**
  - Export `DEFAULT_HANDLE = '@neo_schola'` and `buildLaunchAssets(handle = process.env.IG_HANDLE || DEFAULT_HANDLE)`.
  - Define exact Indonesian copy (zero em dash `U+2014`, <= 35 words per slide, SSOT pricing/features) for all 20 assets matching Section 4B of the design spec:
    - Profile Photo (`1080x1080`)
    - 5 Highlight Covers (`Demo`, `Fitur`, `Pilot Rp0`, `Harga`, `FAQ`) with distinct pastel accent tones from `DESIGN.md` (`#EAF3FE`/`#3B82F6`, `#EDE7FA`/`#5B21B6`, `#E2F5E9`/`#166534`, `#FCF4DC`/`#92400E`, `#FAF3DF`/`#78350F`)
    - Post 1 Carousel (`slide-01`..`slide-07`, `1080x1350`) using real `v1.0.0` screenshots in orientation-matched frames (portrait phone frame for `02-wali-presensi-kalender`, `05-wali-spp`; landscape browser/tablet frame for `07-guru-presensi`, `08-guru-pengumuman`, `09-guru-akademik-rapor`, `10-admin-spp-excel`)
    - Post 2 Carousel (`slide-01`..`slide-06`, `1080x1350`): Cover, 3 pain-point-to-solution comparison cards (Grup WA vs Form Izin, Edaran Tenggelam vs Read Receipts, Bukti Transfer WA Pribadi vs Kuitansi Digital), Flat Tier Cost Comparison card (`Starter Rp 500rb`..`Scale Rp 2,5jt`, hemat 50%-75% vs `Rp 10.000/siswa/bln` with `.tabular-nums`), and CTA slide
    - Post 3 Reels Cover (`1080x1920`) showcasing `01-wali-beranda.png` + `06-guru-dashboard.png` with headline/badge locked inside the centered `1080x1080` / `1080x1350` grid safe zone.
- [ ] **Step 2: Create `apps/promo/ig/render-ig.mjs`**
  - Reuse `findChromeBinary()` pattern and a local Node `http` server mounting `/fonts/*`, `/screenshots/*`, and per-asset rendered HTML routes.
  - Inject exact CSS custom properties from `apps/landing/styles.css` & `docs/DESIGN.md` (`#141416`, `#1C1C20`, `#2E2E32`, `#FAF3DF`, `#F7F7F5`, `#EFEFEB`, `#FFFFFF`, `#EAF3FE`/`#1D4ED8`, `#EDE7FA`/`#5B21B6`, `#E2F5E9`/`#166534`, `#FCF4DC`/`#92400E`, `#3B82F6`), `@font-face` rules pointing to `/fonts/...ttf`, `.tabular-nums`, and crisp Obsidian Slab + Borderless Pastel Bento layouts (matching app & website aesthetic).
  - Capture all 20 PNGs via headless Chrome CDP (`Page.captureScreenshot` with exact `Emulation.setDeviceMetricsOverride` `width`, `height`, `deviceScaleFactor: 1`) after awaiting `document.fonts.ready`, image decode, and an in-page bounding-box overflow check (`scrollWidth <= clientWidth && scrollHeight <= clientHeight`).
  - Include a built-in post-render self-check that parses PNG IHDR dimensions for all 20 files, checks `size > 10KB`, verifies zero `U+2014` in `content.mjs`, and prints a clean summary table.
- [ ] **Step 3: Run syntax check & full render**
  - Run: `node --check apps/promo/ig/content.mjs && node --check apps/promo/ig/render-ig.mjs && node apps/promo/ig/render-ig.mjs`
  - Expected: Exit code 0; all 20 PNGs written to `apps/promo/out/ig-launch/` with exact dimensions (`1080x1080`, `1080x1350`, `1080x1920`), zero overflow, zero missing assets.

---

### Task 3: Cross-Track Verification, Hygiene & Visual QA (`gemini-4-hydrogen`, `thought_level: low` + Neon Visual Inspection)

**Files:**
- Verify: `docs/INSTAGRAM_GROWTH_PLAYBOOK.md`, `apps/promo/ig/content.mjs`, `apps/promo/ig/render-ig.mjs`, `apps/promo/out/ig-launch/**`

**Interfaces:**
- Consumes: Outputs of Task 1 and Task 2.
- Produces: Deterministic pass/fail verification report covering static hygiene, path existence, PNG dimensions, and env-override re-render check, followed by Neon's direct visual inspection of rendered PNGs (`read_file`) and surgical patch of any visual/copy flaw.

- [ ] **Step 1: Automated hygiene, SSOT & path cross-check**
  - Verify zero `U+2014` em dash across `docs/INSTAGRAM_GROWTH_PLAYBOOK.md` and `apps/promo/ig/content.mjs`.
  - Verify `@neo_schola` consistency (no leftover `@neoschola.id`).
  - Verify every repo asset path mentioned in `docs/INSTAGRAM_GROWTH_PLAYBOOK.md` exists on disk.
  - Verify all 20 PNGs exist with exact PNG dimensions (`sips` / IHDR) and verify `apps/landing/`, `apps/mobile/`, `apps/api/`, `package.json` are untouched (`rtk git status`).
- [ ] **Step 2: Visual QA by Neon**
  - Visually inspect rendered PNGs (`00-profile-photo.png`, sample Highlight covers, `post1` cover + mobile slide + desktop slide + CTA, `post2` cover + comparison slide + CTA, `post3` Reels cover) via `read_file` to verify design-system fidelity with app/website, safe zones, contrast, screenshot legibility, and zero clipping/overlap.
  - Apply any small surgical visual/copy fixes directly if found, re-render, and re-verify.
