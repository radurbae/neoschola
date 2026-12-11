# NeoSchola Instagram Launch Kit — Design Spec (Option B)

**Date:** 2026-12-02
**Approved Approach:** Option B — Paket Launch Siap Posting (Playbook Operasional + Generator & Render Aset Visual Awal)
**Account State:** Akun Instagram NeoSchola baru dibuat (0 konten)
- **Account Handle:** `@neo_schola` (confirmed by user)
**Sources of Truth:**
- `docs/DESIGN.md` & `apps/landing/styles.css` (NeoSchola Pastel Bento + Obsidian Frame, `antislop 4.0.0`)
- `docs/PROPOSAL_SEKOLAH.md` (Pilot Rp 0 + 4 flat tier harga + batasan jujur)
- `docs/PROMO_V1.0.0.md` (Daftar fitur v1.0.0 & copy baseline)
- `docs/THREADS_PROMO_PLAN_MUSE.md` (Guardrails anti-slop, kontak, akun demo sintetis)
- `docs/OUTREACH_SALES_PLAYBOOK_V1.md` (Alur outreach sekolah & demo 15 menit)
- `apps/landing/favicon.svg` (Mark logo resmi NeoSchola)
- `apps/promo/out/v1.0.0/screenshots/*.png` (10 screenshot fitur v1.0.0)
- `docs/paket-penawaran-v1.0.0/03c-Video-Apple-Motion-Story-IG-WA-NeoSchola-v1.0.0-9x16.mp4` & `03-Video-Promo-NeoSchola-v1.0.0-TTS-ID.mp4` (2 video Reels 9:16 siap pakai)

---

## 1. Intent & Why

Membangun fondasi akun Instagram NeoSchola dari nol untuk dua tujuan sekaligus:
1. **Wadah komunikasi resmi NeoSchola**: memberi profil yang kredibel, rapi, dan informatif ketika kepala sekolah, staf TU, guru, yayasan, atau wali murid mengecek akun setelah menerima outreach WhatsApp atau presentasi demo.
2. **Kanal akuisisi klien baru & perluasan audiens**: menjangkau pembuat keputusan sekolah (Kepala Sekolah, Yayasan, TU) sekaligus audiens lebih luas (Guru dan Wali Murid yang sering membagikan konten masalah administrasi/grup WA sekolah dan merekomendasikan solusi ke sekolahnya).

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Profil baru dapat langsung diatur (bio, kategori, CTA, 5 Highlight, 3 Pinned Launch Posts) dalam satu hari dengan aset visual PNG resolusi penuh yang konsisten 100% dengan identitas NeoSchola.
- Tersedia panduan operasional & kalender konten 30 hari siap eksekusi dengan caption verbatim Bahasa Indonesia alami, SOP balas DM, dan sinergi ke outreach WA serta demo publik (`neoschola.floc.site`).
- Template HTML-to-PNG di `apps/promo/ig/` dapat di-render ulang dengan cepat (termasuk ganti `@handle` via env variable) tanpa menambah dependency npm baru.

### Non-Goals
- Tidak memodifikasi `apps/landing/`, `apps/mobile/`, atau `apps/api/`.
- Tidak membangun bot auto-posting Instagram atau integrasi Meta Graph API.
- Tidak merender video Reels baru (menggunakan 2 video 9:16 v1.0.0 yang sudah ada di repo).

### Anti-Goals
- Tampilan akun seperti akun spam/template generik Canva yang tidak selaras dengan desain produk NeoSchola.
- Klaim palsu (jumlah sekolah pengguna, testimoni fiktif, sertifikasi ISO/SOC 2) atau menampilkan data siswa asli di luar data sintetis `SDN Nusantara Harapan`.
- Teks pada slide Carousel/Cover yang terpotong oleh crop grid Instagram (1:1 / 3:4) atau tertutup elemen UI Instagram (caption bar/tombol samping pada Reels).

---

## 3. Approaches Considered

- **Option A (Rejected):** Playbook & kalender konten teks saja (`docs/INSTAGRAM_GROWTH_PLAYBOOK.md`). Tercepat tanpa kode, tetapi akun baru tetap kosong secara visual dan mengharuskan desain manual di Canva/Figma sebelum profil bisa dipakai menunjang outreach.
- **Option B (Selected):** Paket Launch Siap Posting — `docs/INSTAGRAM_GROWTH_PLAYBOOK.md` + generator tipis HTML-to-PNG di `apps/promo/ig/` yang langsung merender PP, 5 Cover Highlight, 2 Carousel Launch (4:5), dan 1 Cover Reels (9:16) ke `apps/promo/out/ig-launch/`. Memberikan kredibilitas instan saat launch dan template siap ulang tanpa over-engineering.
- **Option C (Rejected):** Option B + modifikasi `apps/landing/index.html` + format otomatisasi bot. Terlalu dini menyentuh landing dan otomasi sebelum handle IG final dan 3 grid awal benar-benar tayang.

---

## 4. Deliverables & Architecture

### A. Operational Playbook: `docs/INSTAGRAM_GROWTH_PLAYBOOK.md`
Dokumen berbahasa Indonesia alami (tanpa karakter em dash `U+2014` di seluruh copy caption/DM/bio) yang mencakup:
1. **Single Source of Truth & Guardrails**:
   - URL (`https://neoschola.floc.site`, `https://app.neoschola.floc.site`), WA (`+62 857-9170-2218`), email (`floccreativeid@gmail.com`).
   - Penawaran SSOT: Pilot 1 Bulan Rp 0 (1-3 sekolah perintis, 1-2 kelas percontohan, bantuan impor Excel, pelatihan guru/TU, evaluasi mingguan 15 menit); Pasca-pilot flat tier: Starter (`<=100` siswa, Rp 500.000/bln), Reguler (`101-250`, Rp 1.000.000/bln), Growth (`251-500`, Rp 1.500.000/bln), Scale (`501-1.000`, Rp 2.500.000/bln); diskon 10% semester / gratis 2 bulan tahunan.
   - Akun demo sintetis `SDN Nusantara Harapan` (sandi `neoschola123`): `wali.budi@neoschola.demo`, `guru.ani@neoschola.demo`, `admin.tu@neoschola.demo`.
   - Aturan integritas konten: tanpa em dash, tanpa testimoni/angka pengguna fiktif, hanya sebut "sesuai prinsip UU PDP No. 27 Tahun 2022" dan kesiapan "MoU/DPA", tanpa data siswa asli.
2. **Setup Profil H0 (Akun Baru)**:
   - Handle resmi: `@neo_schola`, Name field SEO (`NeoSchola | Portal Web Sekolah`), kategori akun (`Software` atau `Education`), Bio siap salin (`<= 150` karakter), Link in Bio, tombol aksi WhatsApp, dan checklist aktivasi akun Bisnis/Kreator.
   - Struktur **5 Story Highlights** lengkap dengan naskah tiap slide Story untuk diisi saat H0: `Demo`, `Fitur`, `Pilot Rp0`, `Harga`, `FAQ`.
3. **Strategi Audiens & 4 Pilar Konten**:
   - *Pilar 1 — Edukasi & Pain Point Harian (35%)*: masalah grup WA kelas, rekap absen manual, kuitansi SPP hilang (jangkauan luas: guru, TU, wali murid).
   - *Pilar 2 — Demo Fitur Nyata v1.0.0 (30%)*: presensi per jam WIB, kalender kehadiran wali, pengumuman dengan Read Receipts, Rapor PDF, impor/ekspor Excel `.xlsx`.
   - *Pilar 3 — Penawaran, Transparansi Biaya & Privasi (20%)*: Pilot Rp 0, perbandingan flat tier vs harga per siswa, UU PDP & MoU/DPA.
   - *Pilar 4 — Komunikasi Resmi & Build-in-Public (15%)*: pembaruan rilis, panduan coba demo mandiri, FAQ operasional sekolah.
4. **Kalender Konten Launch 30 Hari (15 Konten Utama + Rutinitas Story)**:
   - Hari 1-3: **3 Post Pinned Grid Pembuka** (terhubung langsung ke path aset PNG di `apps/promo/out/ig-launch/` dan video 9:16 di `docs/paket-penawaran-v1.0.0/`).
   - Minggu 1-4: jadwal lengkap 15 post (campuran Carousel 4:5, Reels 9:16, Single Visual) dengan kolom: Hari, Jam tayang (WIB), Pilar, Format, Aset/Sumber, Hook, **Caption Verbatim Siap Salin**, Hashtag terkurasi (5-8 relevan, tidak spam), dan CTA spesifik (`DM "DEMO"`, `DM "PILOT"`, link bio).
   - Pola Story mingguan (3-5 hari/minggu: polling pain point, cuplikan fitur, link demo, pengingat slot Pilot).
5. **SOP Interaksi, Balas DM & Pertumbuhan Organik**:
   - Rutinitas interaksi aman harian untuk akun baru (menghindari spam/shadowban).
   - Template balas DM cepat: (1) Minta akses `DEMO`, (2) Tanya program `PILOT`, (3) Tanya rincian harga & jumlah siswa, (4) Tanya privasi data/instalasi, (5) Eskalasi ke jadwal demo 15 menit via WA/Rads.
   - Sinergi ke outreach WA (`docs/OUTREACH_SALES_PLAYBOOK_V1.md`) dan Threads (`docs/THREADS_PROMO_PLAN_MUSE.md`).
   - KPI 30 hari yang realistis untuk akun baru (Saves, Shares, Profile Visits, Bio Link Clicks, DM `DEMO`/`PILOT`, Booking Demo 15 menit).

### B. Visual Asset Generator & Rendered Launch Kit: `apps/promo/ig/` -> `apps/promo/out/ig-launch/`
Pipeline render minimalis berbasis Node ESM (`.mjs`) tanpa menambah dependency baru:
- **Engine**: Headless Chrome/Chromium yang sudah terdeteksi dengan pola `findChromeBinary()` (sama seperti `apps/promo/render-v1.mjs`) + local static HTTP server + local font `@expo-google-fonts/plus-jakarta-sans` dari `node_modules` (tanpa fetch jaringan eksternal) + `apps/promo/out/v1.0.0/screenshots/*.png` + mark SVG dari `apps/landing/favicon.svg`.
- **Konfigurasi Handle**: Default `process.env.IG_HANDLE || '@neo_schola'` agar tetap mudah di-override bila dibutuhkan.
- **File Kode (Lean, maksimal 2-3 file di `apps/promo/ig/`)**:
  - `apps/promo/ig/content.mjs`: Data teks & konfigurasi seluruh aset launch (terpisah rapi dari HTML/CSS agar mudah diedit untuk batch berikutnya).
  - `apps/promo/ig/render-ig.mjs`: Template HTML/CSS Pastel Bento + Obsidian + runner Headless Chrome (CDP/screenshot pada DPR 1 dengan viewport eksak) + self-check otomatis (verifikasi semua file output ada, non-empty, dan berdimensi PNG eksak sesuai spesifikasi).
- **Manifest Output Siap Upload (`apps/promo/out/ig-launch/`)**:
  1. `00-profile-photo.png` (`1080x1080`): Logo N NeoSchola (`#FAF3DF` + titik `#3B82F6` di atas `#141416` Obsidian, berada dalam zona aman lingkaran <= 70% diameter).
  2. `highlights/` (5 file, masing-masing `1080x1920`, ikon vektor bersih + label singkat terpusat di dalam zona aman lingkaran tengah `540x540`, latar Obsidian `#141416` dengan aksen pastel NeoSchola agar rapi di bawah bio):
     - `highlight-01-demo.png` (`Demo`)
     - `highlight-02-fitur.png` (`Fitur`)
     - `highlight-03-pilot.png` (`Pilot Rp0`)
     - `highlight-04-harga.png` (`Harga`)
     - `highlight-05-faq.png` (`FAQ`)
  3. `post1-carousel-kenalan/` (7 slide `1080x1350`, rasio 4:5 — Pinned Post 1: Pengenalan NeoSchola v1.0.0):
     - `slide-01.png`: Cover Obsidian + Cream/Ice Blue headline *"Satu Portal Web Sekolah. Tanpa Instal Aplikasi."* (judul utama berada di zona aman tengah agar rapi di crop grid 1:1 / 3:4).
     - `slide-02.png`: Beranda & Kalender Presensi Wali Murid (`02-wali-presensi-kalender.png` dalam frame mockup bersih, kartu `iceBlue #EAF3FE`).
     - `slide-03.png`: Presensi per Jam Pelajaran WIB & Roll-up TU (`07-guru-presensi.png`, kartu `mint #E2F5E9`).
     - `slide-04.png`: Edaran Resmi Anti Tenggelam + Read Receipts (`08-guru-pengumuman.png`, kartu `butter #FCF4DC`).
     - `slide-05.png`: Nilai, Impor Siswa Excel & Rapor PDF (`09-guru-akademik-rapor.png`, kartu `lavender #EDE7FA`).
     - `slide-06.png`: Tagihan, Kuitansi SPP Digital & Ekspor Excel (`05-wali-spp.png` + `10-admin-spp-excel.png`, kartu `warmCanvas #F7F7F5` + `mint`).
     - `slide-07.png`: CTA Obsidian — Program Pilot 1 Bulan Rp 0 (1-3 sekolah perintis), `neoschola.floc.site`, WA `+62 857-9170-2218`, DM `"DEMO"`.
  4. `post2-carousel-masalah-wa/` (6 slide `1080x1350`, rasio 4:5 — Pinned Post 2: Pain Point Shareable untuk jangkauan luas):
     - `slide-01.png`: Cover Warm Canvas + Obsidian badge *"Izin Sakit Anak Sering Tenggelam di Grup WA Kelas?"*
     - `slide-02.png`: Masalah 1 — Chat izin & absen manual menumpuk vs alur formulir izin resmi NeoSchola.
     - `slide-03.png`: Masalah 2 — Pengumuman penting tidak tahu siapa sudah baca vs konfirmasi baca (`Read Receipts`).
     - `slide-04.png`: Masalah 3 — Bukti transfer SPP tercecer di WA pribadi TU vs verifikasi antrean + kuitansi digital bernomor.
     - `slide-05.png`: Perbandingan Biaya Flat Tier (Starter Rp 500rb s.d. Scale Rp 2,5jt — hemat 50%-75% vs tarif Rp 10.000/siswa/bln, menggunakan `tabular-nums`).
     - `slide-06.png`: CTA Share/Save + Coba Demo Mandiri (`neoschola.floc.site`) atau DM `"PILOT"`.
  5. `post3-reels-cover/` (1 file `1080x1920` — Pinned Post 3: Cover untuk video Reels 9:16 yang sudah ada):
     - `cover-reels-launch.png`: Desain Obsidian + cuplikan UI `01-wali-beranda.png` & `06-guru-dashboard.png`, seluruh teks headline dan subjudul dikunci di zona aman tengah (`1080x1350` & `1080x1080` center) agar tidak terpotong di tampilan grid profil maupun tertutup UI Reels.

---

## 5. Design & Quality Guardrails

- **Visual System**: Strict adherence to `docs/DESIGN.md` (`#141416`, `#F7F7F5`, `#EFEFEB`, `#FFFFFF`, `#FAF3DF`, `#EAF3FE`/`#1D4ED8`, `#EDE7FA`/`#5B21B6`, `#E2F5E9`/`#166534`, `#FCF4DC`/`#92400E`, `#3B82F6`).
- **Typography**: `Plus Jakarta Sans` (loaded locally from `node_modules/@expo-google-fonts/plus-jakarta-sans`), `font-variant-numeric: tabular-nums` on all prices/metrics.
- **Accessibility & Legibility**: Text contrast >= 4.5:1 across all slides; generous whitespace (`ENERGY: calm`, `RHYTHM: breathing`); no crowded paragraphs on slides (max ~25-35 words per visual slide).
- **Copy Hygiene**: No Unicode em dash (`U+2014`) in Instagram copy/slides; natural Indonesian.
- **Verification**:
  1. Automated self-check in `render-ig.mjs` verifying all 20 PNG files exist and match exact pixel dimensions (`1080x1080`, `1080x1350`, `1080x1920`).
  2. Visual QA inspection of rendered PNGs (profile, sample highlights, carousel covers + inner slides + CTA, reels cover) to confirm zero clipping, zero text overlap, readable screenshots, and cohesive 3-column pinned grid look.

---

## 6. Decisions Left to the Builder

- Exact CSS spacing, phone/tablet mockup bezel geometry, SVG highlight icon strokes, and slide indicator dots inside the Pastel Bento + Obsidian visual system.
- Exact CDP or headless Chrome `--screenshot` capture implementation inside `apps/promo/ig/render-ig.mjs` (so long as it uses the local Chrome binary, waits for local fonts/images, outputs exact dimensions with zero new npm dependencies, and exits cleanly).
- Exact day-by-day phrasing of posts 4-15 in `docs/INSTAGRAM_GROWTH_PLAYBOOK.md` within the defined 4 content pillars, SSOT pricing, and anti-slop guardrails.
