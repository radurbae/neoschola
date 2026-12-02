# NeoSchola Landing Page v1.0.0 Redesign — Approved Design Spec (Option A)

**Date:** 2026-12-02  
**Approved Approach:** Option A (Surgical Redesign on Obsidian Slab + Pastel Bento)  
**Target Directory:** `apps/landing/` (`index.html`, `styles.css`, `script.js`, `assets/`)  
**Sources of Truth:** `docs/DESIGN.md`, `docs/PROPOSAL_SEKOLAH.md`, `apps/promo/out/perbandingan-biaya-neoschola.png`, `apps/promo/out/v1.0.0/neoschola-v1.0.0-apple-motion-16x9.mp4`, `apps/promo/apple-motion/src/Root.tsx`

## 1. Intent & Goals
Update the public landing page (`neoschola.floc.site`) to reflect NeoSchola v1.0.0 commercial pricing, transparent cost comparisons, and interactive product motion while preserving the audited **Obsidian Slab + Pastel Bento** visual identity (`antislop 4.0.0`, `ENERGY: calm`, `RHYTHM: breathing`, `MOTION: restrained`).

## 2. Approaches Considered
- **Option A (Selected):** Surgical redesign within the existing Obsidian Slab + Pastel Bento architecture. Adds a compressed 16:9 Apple Motion showcase after Hero, replaces `#skema-pilot` with a complete `#biaya` subscription & interactive comparison section (Pilot Rp 0 + 4 flat tiers + billing toggle + multi-platform chart + savings summary vs Rp 10.000/student), and syncs v1.0.0 copy without breaking existing hero/role/demo/contact flows.
- **Option B (Rejected):** Full hero video-first rebuild from scratch. Discards the proven 2-child interactive hero preview and risks mobile/LCP/accessibility regression.

## 3. Scope & Key Decisions
1. **Video Motion Showcase (`#video-motion`)**
   - Placement: Dark obsidian cinema showcase directly below `#hero`, before `#masalah`.
   - Asset: Transcode `apps/promo/out/v1.0.0/neoschola-v1.0.0-apple-motion-16x9.mp4` via `ffmpeg` to `apps/landing/assets/neoschola-motion-16x9.mp4` (`1280x720`, H.264 `yuv420p`, `+faststart`, target <= 3.5 MB, AAC 96k) + poster `apps/landing/assets/neoschola-motion-poster.jpg` (`1280x720`, <= 180 KB).
   - UX: `width="1280" height="720"`, `preload="metadata"`, `playsinline`, native controls + accessible Play/Pause, Mute/Unmute toggle, and 5 real timestamp chapter buttons derived from `Root.tsx` (`0:00 Portal`, `0:04 Presensi WIB`, `0:08 Kalender & Izin`, `0:18 Rapor & Excel`, `0:21 Kuitansi SPP`). No forced autoplay; honors `prefers-reduced-motion: reduce`.
2. **Subscription Pricing (`#biaya`, replacing `#skema-pilot`)**
   - Update all nav/mobile/footer links from `#skema-pilot` to `#biaya` (label: `Biaya & Perbandingan` in header/footer). Keep `id="biaya"` on section.
   - **Pilot Banner (Rp 0):** Pilot Uji Coba 1 Bulan, 1-2 kelas percontohan (khusus 1-3 sekolah perintis), akses penuh v1.0.0, bantu impor Excel data awal, pelatihan daring guru & TU, evaluasi mingguan 15 menit, tanpa perpanjangan otomatis/kontrak jangka panjang.
   - **Billing Period Switcher:** `Bulanan` (normal), `Semester (6 bln)` (`Hemat 10%`), `Tahunan (12 bln)` (`Gratis 2 Bulan`, bayar 10 bulan untuk 12 bulan, setara mulai `Rp 2.083/anak/bln`). Live updates all 4 tier cards with `tabular-nums`.
   - **4 Flat Tiers (not 3-column template):**
     - **Starter** (`<= 100 siswa`): `Rp 500.000/bln` (mulai `Rp 5.000/anak/bln`)
     - **Reguler** (`101 - 250 siswa`): `Rp 1.000.000/bln` (`Rp 4.000 - Rp 9.900/anak/bln`)
     - **Growth** (`251 - 500 siswa`): `Rp 1.500.000/bln` (`Rp 3.000 - Rp 6.000/anak/bln`) + prioritas pendampingan operasional
     - **Scale** (`501 - 1.000 siswa`): `Rp 2.500.000/bln` (`Rp 2.500 - Rp 5.000/anak/bln`) + alokasi kapasitas server lebih besar
   - **Custom Yayasan Strip:** `> 1.000 siswa` (setara `< Rp 2.500/anak/bln`) + CTA to `#kontak`.
   - **Transparent Terms Bar:** Toleransi pertumbuhan `+-5%` sampai evaluasi semester berikutnya; layanan opsional terpisah: WhatsApp Business API resmi (top-up) & custom domain `.sch.id`; anggaran pasti di RAPBS.
   - **Plan CTA Pre-fill:** Clicking any tier/pilot/yayasan CTA scrolls to `#kontak`, pre-fills `#lead-student-count` and `#lead-notes` with selected plan & billing period, and focuses `#lead-school-name`.
3. **Cost Comparison (`#perbandingan` block inside `#biaya`)**
   - **Interactive Scale Selector:** `100 Siswa`, `250 Siswa`, `500 Siswa`, `1.000 Siswa`.
   - **Multi-Platform Visual Bar Chart (HTML/CSS, zero external chart lib):** Exact values from `perbandingan-biaya-neoschola.png`:
     - NeoSchola (Flat Tier): `0,5` / `1,0` / `1,5` / `2,5` jt (`Rp 5.000` / `Rp 4.000` / `Rp 3.000` / `Rp 2.500` per anak)
     - Platform X Basic (`Rp 5rb/siswa, maks 500`): `0,5` / `1,25` / `2,5` / `N/A`
     - Platform X Pro (`Rp 7,5rb/siswa`): `0,75` / `1,88` / `3,75` / `7,5` jt
     - Platform Y (`Rp 15rb/siswa*`): `1,5` / `3,75` / `7,5` / `15,0` jt
   - **Market Benchmark Savings Card + Compact Table (vs Rp 10.000/siswa/bln):**
     - `100 siswa`: Hemat `Rp 500.000/bln (50%)`
     - `250 siswa`: Hemat `Rp 1.500.000/bln (60%)`
     - `500 siswa`: Hemat `Rp 3.500.000/bln (70%)`
     - `1.000 siswa`: Hemat `Rp 7.500.000/bln (75%)`
   - **Honest Footnote:** Notes Platform Y terms (min. 100 siswa; >= 1.000 custom) and Platform Z (beli putus Rp 5-6 jt + server mandiri atau tahunan Rp 750rb-9 jt/tahun).
   - **Governance Strip:** Keep UU PDP No. 27 Tahun 2022 + `privasi.html` & `ketentuan.html` links intact.
4. **v1.0.0 Feature Copy Sync**
   - Sync Hero & `#alur-peran` copy to explicitly cover: presensi per jam pelajaran (WIB) & roll-up otomatis, Rapor Digital PDF, impor/ekspor Excel `.xlsx`, konfirmasi baca pengumuman, multi-anak, kuitansi SPP bernomor unik.
   - Keep WhatsApp `+62-857-9170-2218` and email `floccreativeid@gmail.com` visible.

## 4. Non-Goals & Constraints
- No build step or new npm dependencies; `apps/landing/` stays pure static HTML/CSS/JS for Vercel.
- Strict `antislop 4.0.0`: ZERO em dash (`—`) in UI copy, WCAG AA contrast >= 4.5:1, `min-height: 44px` tap targets, visible `#3B82F6` focus ring, zero horizontal overflow from `360px` to `1440px`, no fake testimonials/stats, no dead controls.
- Do not modify `apps/api`, `apps/mobile`, or `ketentuan.html`/`privasi.html`.
