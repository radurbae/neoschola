# Playbook Pertumbuhan & Launch Instagram NeoSchola (`@neo_schola`)

Panduan operasional lengkap untuk membangun dan menjalankan akun Instagram resmi **NeoSchola** (`@neo_schola`) dari nol (H0) hingga 30 hari pertama. Dokumen ini dirancang sebagai acuan langsung untuk tim pengelola agar setiap konten, bio, highlight, dan balasan DM selaras dengan identitas produk **NeoSchola**.

---

## 1. Identitas, Single Source of Truth (SSOT) & Guardrails Anti-Slop

### A. Identitas Resmi & Kontak
- **Handle Instagram Resmi**: `@neo_schola`
- **URL Utama**: `https://neoschola.floc.site`
- **URL Demo App**: `https://app.neoschola.floc.site`
- **WhatsApp Resmi (Demo & Pilot)**: `+62 857-9170-2218` (`https://wa.me/6285791702218`)
- **Email Resmi**: `neoschola@floc.site`

### B. Akun Demo Publik (Data Sintetis)
Seluruh tampilan demo menggunakan studi kasus sintetis **SDN Nusantara Harapan** dengan kata sandi semua akun: `neoschola123`:
- **Wali Murid (2 anak)**: `wali.budi@neoschola.demo`
- **Wali Kelas 4A (Guru)**: `guru.ani@neoschola.demo`
- **Admin Tata Usaha (TU)**: `admin.tu@neoschola.demo`

### C. Penawaran Resmi & Skema Harga (SSOT)
- **Program Pilot 1 Bulan Gratis (`Rp 0`)**:
  - Khusus untuk **1-3 sekolah perintis** (*Founding School*).
  - Cukup uji coba pada **1-2 kelas percontohan** terlebih dahulu.
  - Sudah termasuk bantuan impor Excel (`.xlsx`) data awal, pelatihan daring guru & staf TU, serta evaluasi mingguan 15 menit.
  - **Tanpa kewajiban kontrak panjang**.
- **Paket Tier Flat Pasca-Pilot** (pasti di anggaran RAPBS, tidak berubah tiap ada mutasi siswa):
  - **Starter** (`<= 100` siswa): **Rp 499.000/bln**
  - **Reguler** (`101-250` siswa): **Rp 999.000/bln**
  - **Growth** (`251-500` siswa): **Rp 1.499.000/bln**
  - **Scale** (`501-1.000` siswa): **Rp 2.499.000/bln**
- **Ketentuan Tambahan**:
  - Pembayaran per semester (6 bulan): **diskon 10%**.
  - Pembayaran tahunan (12 bulan): **gratis 2 bulan** (bayar 10 bulan untuk 12 bulan layanan).
  - **Hemat 50%-75%** dibanding benchmark tarif per siswa di pasaran (`Rp 10.000/siswa/bln`).

### D. Guardrails Anti-Slop & Integritas Konten
1. **Bahasa & Gaya**: Gunakan Bahasa Indonesia yang alami, hangat, jelas, dan profesional. Hindari bahasa kaku seperti terjemahan mesin atau jargon berlebihan.
2. **Larangan Karakter Em Dash**: Dilarang menggunakan tanda pisah panjang Unicode (`U+2014`) di seluruh bio, caption, highlight, maupun balasan DM. Gunakan koma, titik, titik dua, atau tanda hubung biasa (`-`).
3. **Kejujuran Klaim**: Dilarang mengarang jumlah sekolah pengguna, testimoni fiktif, atau klaim sertifikasi eksternal (seperti ISO atau SOC 2).
4. **Privasi & Keamanan Data**: Hanya sebutkan bahwa sistem dirancang **sesuai prinsip UU PDP No. 27 Tahun 2022** dan siap dilengkapi **MoU/DPA** (Perjanjian Pemrosesan Data) bersama sekolah.
5. **Data Visual**: Dilarang menampilkan data siswa asli. Seluruh tangkapan layar dan demo hanya menggunakan data sintetis **SDN Nusantara Harapan**.

---

## 2. Setup Profil H0 (`@neo_schola`)

Lakukan seluruh pengaturan ini pada Hari 0 sebelum mempublikasikan Post 1.

### A. Konfigurasi Dasar Profil
- **Foto Profil**: Unggah `apps/promo/out/ig-launch/00-profile-photo.png` (`1080x1080`).
- **Username / Handle**: `@neo_schola`
- **Name Field (SEO)**: `NeoSchola | Portal Web Sekolah`
- **Kategori Akun**: `Software` (atau `Education` jika ingin lebih dekat ke audiens sekolah).
- **Tipe Akun**: Aktifkan akun **Bisnis** (disarankan agar tombol kontak WhatsApp dan analitik dasar aktif) atau **Kreator**.
- **Bio Siap Salin** (127 karakter, batas maksimal Instagram 150 karakter):
```text
Portal web sekolah: presensi, izin, edaran & kuitansi SPP tanpa instal aplikasi. Pilot 1 Bulan Rp 0 untuk 1-3 sekolah perintis.
```
- **Link in Bio**: `https://neoschola.floc.site` (judul tautan: `Coba Demo & Info Pilot Rp 0`).
- **Tombol Aksi (Action Button / Contact)**: Hubungkan WhatsApp Bisnis `+62 857-9170-2218` dan email `neoschola@floc.site`.

### B. Checklist Aktivasi Akun H0
- [ ] Ganti ke akun Bisnis/Kreator dan pilih kategori `Software` / `Education`.
- [ ] Pasang foto profil `apps/promo/out/ig-launch/00-profile-photo.png`.
- [ ] Isi Name field `NeoSchola | Portal Web Sekolah` dan Bio 127 karakter di atas.
- [ ] Pasang Link in Bio `https://neoschola.floc.site` dan tombol kontak WhatsApp `+62 857-9170-2218`.
- [ ] Unggah 5 Story Highlights berikut menggunakan cover resmi dari `apps/promo/out/ig-launch/highlights/` dan 10 slide konten Story (9:16) dari `apps/promo/out/ig-launch/highlight-stories/`.

### C. Struktur & Naskah 5 Story Highlights (Siap Isi H0)

#### 1. Highlight `Demo`
- **Cover**: `apps/promo/out/ig-launch/highlights/highlight-01-demo.png`
- **Slide 1 (Cara Akses)** - `apps/promo/out/ig-launch/highlight-stories/01-demo-slide-1.png`:
  `Coba NeoSchola langsung dari browser HP atau laptop, tanpa instal aplikasi. Buka https://app.neoschola.floc.site`
- **Slide 2 (Akun Demo SDN Nusantara Harapan)** - `apps/promo/out/ig-launch/highlight-stories/01-demo-slide-2.png`:
  `Gunakan akun demo (sandi: neoschola123): Wali Murid (wali.budi@neoschola.demo), Guru (guru.ani@neoschola.demo), Admin TU (admin.tu@neoschola.demo).`

#### 2. Highlight `Fitur`
- **Cover**: `apps/promo/out/ig-launch/highlights/highlight-02-fitur.png`
- **Slide 1 (Wali Murid)** - `apps/promo/out/ig-launch/highlight-stories/02-fitur-slide-1.png`:
  `Portal Wali Murid: kalender presensi per jam WIB, ajukan izin sakit digital, rapor PDF, edaran resmi, dan kuitansi SPP.`
- **Slide 2 (Guru & Tata Usaha)** - `apps/promo/out/ig-launch/highlight-stories/02-fitur-slide-2.png`:
  `Portal Guru & TU: absen 1-tap, persetujuan izin terpusat, Read Receipts edaran, impor siswa & ekspor rekap Excel (.xlsx).`

#### 3. Highlight `Pilot Rp0`
- **Cover**: `apps/promo/out/ig-launch/highlights/highlight-03-pilot.png`
- **Slide 1 (Penawaran Perintis)** - `apps/promo/out/ig-launch/highlight-stories/03-pilot-slide-1.png`:
  `Program Pilot 1 Bulan Gratis (Rp 0) untuk 1-3 sekolah perintis. Cukup uji coba 1-2 kelas percontohan dulu.`
- **Slide 2 (Pendampingan Penuh)** - `apps/promo/out/ig-launch/highlight-stories/03-pilot-slide-2.png`:
  `Sudah termasuk bantuan impor Excel data awal, pelatihan daring guru & TU, evaluasi mingguan 15 menit, tanpa kontrak panjang.`

#### 4. Highlight `Harga`
- **Cover**: `apps/promo/out/ig-launch/highlights/highlight-04-harga.png`
- **Slide 1 (Paket Tier Flat)** - `apps/promo/out/ig-launch/highlight-stories/04-harga-slide-1.png`:
  `Biaya flat pasti di RAPBS: Starter (<=100 siswa) Rp 499rb/bln, Reguler (101-250) Rp 999rb/bln, Growth (251-500) Rp 1,499jt/bln, Scale (501-1.000) Rp 2,499jt/bln.`
- **Slide 2 (Hemat & Diskon)** - `apps/promo/out/ig-launch/highlight-stories/04-harga-slide-2.png`:
  `Hemat 50%-75% dibanding tarif Rp 10.000/siswa/bln. Diskon 10% bayar 6 bulan, atau gratis 2 bulan untuk pembayaran tahunan.`

#### 5. Highlight `FAQ`
- **Cover**: `apps/promo/out/ig-launch/highlights/highlight-05-faq.png`
- **Slide 1 (Instalasi & Perangkat)** - `apps/promo/out/ig-launch/highlight-stories/05-faq-slide-1.png`:
  `Q: Apakah orang tua harus download aplikasi? A: Tidak. NeoSchola berbasis web/PWA, langsung dibuka dari browser HP apa saja. Q: Harus langsung seluruh sekolah? A: Tidak, pilot bisa dimulai dari 1-2 kelas percontohan.`
- **Slide 2 (Privasi & Jadwal Demo)** - `apps/promo/out/ig-launch/highlight-stories/05-faq-slide-2.png`:
  `Q: Bagaimana keamanan data siswa? A: Dirancang sesuai prinsip UU PDP No. 27 Tahun 2022, isolasi akses per peran, dan siap MoU/DPA. Q: Cara jadwalkan demo 15 menit? A: Kunjungi neoschola.floc.site atau chat WA +62 857-9170-2218.`

---

## 3. Segmentasi Audiens & 4 Pilar Konten

### A. Segmentasi Audiens Utama
1. **Kepala Sekolah & Pengurus Yayasan**: Fokus pada efisiensi anggaran RAPBS, kepastian biaya flat, tata kelola sekolah yang rapi, dan kepatuhan privasi data (UU PDP & MoU/DPA).
2. **Guru & Staf Tata Usaha (TU)**: Fokus pada pengurangan kerja manual (rekap absen akhir bulan, cek bukti transfer SPP di WA pribadi, impor/ekspor Excel `.xlsx`, dan edaran dengan status terbaca).
3. **Wali Murid**: Fokus pada kemudahan memantau kehadiran anak per jam pelajaran, mengajukan izin sakit tanpa tenggelam di grup WA, serta mengakses rapor PDF dan kuitansi SPP kapan saja.

### B. 4 Pilar Konten (Proporsi 30 Hari)
1. **Pilar 1: Edukasi & Pain Point Harian (35%)** - Masalah grup WA kelas yang penuh, rekap absen manual, dan bukti transfer SPP tercecer. Konten ini paling mudah dibagikan (*shareable*) oleh guru dan wali murid.
2. **Pilar 2: Demo Fitur Nyata (30%)** - Cuplikan layar asli dari NeoSchola (kalender presensi, form izin, Read Receipts, Rapor PDF, ekspor Excel `.xlsx`).
3. **Pilar 3: Penawaran, Transparansi Biaya & Privasi (20%)** - Program Pilot 1 Bulan Rp 0, perbandingan paket flat vs tarif per siswa, serta kesiapan UU PDP & MoU/DPA.
4. **Pilar 4: Komunikasi Resmi & Build-in-Public (15%)** - Pengenalan produk, panduan coba demo mandiri, dan jawaban atas pertanyaan umum sekolah.

---

## 4. Kalender Launch 30 Hari (15 Post Utama + Rutinitas Story)

### A. Jadwal 15 Post Utama (Minggu 1 - Minggu 4)

#### Post 1 (Hari 1 - Pinned Launch Grid)
- **Hari / Jam**: Hari 1 | 09:00 WIB
- **Pilar**: Pilar 4 (Komunikasi Resmi & Build-in-Public)
- **Format**: Carousel 4:5 (7 Slide)
- **Aset / Sumber**:
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-01.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-02.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-03.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-04.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-05.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-06.png`
  - `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-07.png`
- **Hook**: Satu portal web sekolah. Tanpa instal aplikasi.
- **Caption Verbatim Siap Salin**:
```text
Kenalkan NeoSchola: satu portal web sekolah untuk Guru, Tata Usaha, dan Wali Murid.

Semua pihak cukup buka lewat browser HP atau laptop, tanpa perlu mengunduh aplikasi tambahan dan tanpa membebani memori HP orang tua.

Di dalam satu portal yang rapi, sekolah bisa langsung mengelola:
- Presensi per jam pelajaran (WIB) dan kalender kehadiran wali murid
- Pengajuan izin & sakit digital yang langsung sinkron ke daftar hadir guru
- Edaran resmi sekolah lengkap dengan status Sudah Dibaca (Read Receipts)
- Input nilai, impor siswa Excel, dan unduh Rapor Digital (PDF)
- Tagihan serta kuitansi SPP digital bernomor unik + ekspor rekap .xlsx

Saat ini kami membuka Program Pilot 1 Bulan Gratis (Rp 0) khusus untuk 1-3 sekolah perintis.

Ingin coba langsung dari HP Anda? Ketik "DEMO" di kolom komentar atau DM kami, atau kunjungi tautan di bio.
```
- **Hashtag**: `#NeoSchola #DigitalisasiSekolah #SistemSekolah #AdministrasiSekolah #EdTechIndonesia #SekolahSwasta #TataUsahaSekolah`
- **CTA**: Ketik/DM `"DEMO"` atau klik link bio `https://neoschola.floc.site`.

---

#### Post 2 (Hari 2 - Pinned Launch Grid)
- **Hari / Jam**: Hari 2 | 12:00 WIB
- **Pilar**: Pilar 1 (Edukasi & Pain Point Harian)
- **Format**: Carousel 4:5 (6 Slide)
- **Aset / Sumber**:
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-01.png`
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-02.png`
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-03.png`
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-04.png`
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-05.png`
  - `apps/promo/out/ig-launch/post2-carousel-masalah-wa/slide-06.png`
- **Hook**: Izin sakit anak sering tenggelam di grup WA kelas?
- **Caption Verbatim Siap Salin**:
```text
Izin sakit anak sering tenggelam di grup WA kelas?

Di banyak sekolah, pesan izin, edaran penting, dan bukti transfer SPP bercampur jadi satu di obrolan harian. Akibatnya, wali kelas harus scroll ulang, dan staf TU lembur mencocokkan mutasi di akhir bulan.

NeoSchola memisahkan urusan resmi sekolah dari obrolan grup:
1. Izin sakit diajukan lewat formulir terstruktur dan langsung masuk ke daftar hadir guru.
2. Edaran sekolah punya Read Receipts, jadi guru tahu siapa yang sudah membaca.
3. Bukti transfer SPP diverifikasi dalam satu antrean, lalu kuitansi digital terbit otomatis.

Dengan skema biaya flat mulai Rp 499.000/bulan, anggaran sekolah tetap pasti di RAPBS dan hemat 50%-75% dibanding tarif per siswa.

Simpan postingan ini untuk bahan diskusi tim sekolah, atau DM "PILOT" untuk uji coba 1 bulan Rp 0.
```
- **Hashtag**: `#MasalahSekolah #GrupWASekolah #TataUsaha #WaliKelas #ManajemenSekolah #NeoSchola`
- **CTA**: Simpan (Save), bagikan ke rekan guru/TU, atau DM `"PILOT"`.

---

#### Post 3 (Hari 3 - Pinned Launch Grid)
- **Hari / Jam**: Hari 3 | 17:00 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Reels 9:16 + Cover
- **Aset / Sumber**:
  - Video: `docs/paket-penawaran-v1.0.0/03c-Video-Apple-Motion-Story-IG-WA-NeoSchola-v1.0.0-9x16.mp4`
  - Cover: `apps/promo/out/ig-launch/post3-reels-cover/cover-reels-launch.png`
- **Hook**: Satu menit melihat alur kerja NeoSchola dari HP dan laptop.
- **Caption Verbatim Siap Salin**:
```text
Begini gambaran singkat bagaimana NeoSchola merapikan alur kerja harian sekolah dalam satu portal web.

Mulai dari wali murid yang memantau kalender kehadiran anak, guru yang mengisi presensi per jam pelajaran, hingga staf TU yang mengekspor rekap presensi dan SPP ke Excel (.xlsx).

Semua berjalan di browser, tanpa instal aplikasi tambahan.

Kami membuka kuota Program Pilot 1 Bulan Gratis (Rp 0) untuk 1-3 sekolah perintis. Cukup dicoba di 1-2 kelas dulu, data awal kami bantu siapkan.

DM "DEMO" untuk mendapatkan akses uji coba langsung.
```
- **Hashtag**: `#NeoSchola #PortalSekolah #DemoAplikasiSekolah #SekolahDigital #EdTechID #WaliMurid`
- **CTA**: DM `"DEMO"` atau WhatsApp `+62 857-9170-2218`.

---

#### Post 4 (Hari 5 - Minggu 1)
- **Hari / Jam**: Hari 5 | 08:30 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Single Visual (Screenshot + Frame/Crop rapi)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/02-wali-presensi-kalender.png`
- **Hook**: Orang tua bisa cek kehadiran anak per jam pelajaran langsung dari kalender HP.
- **Caption Verbatim Siap Salin**:
```text
Tidak perlu lagi menunggu akhir semester untuk tahu detail kehadiran anak di sekolah.

Di portal Wali Murid NeoSchola, orang tua bisa membuka kalender presensi bulanan interaktif. Cukup ketuk salah satu tanggal untuk melihat:
- Status hadir, sakit, izin, atau alpa
- Rincian kehadiran per jam pelajaran
- Catatan dari wali kelas
- Tombol Ajukan Izin langsung jika ada keperluan mendadak

Semua tercatat rapi sesuai waktu WIB dan langsung tersinkron dengan akun guru.

Mau coba klik langsung tampilan ini? Kunjungi https://neoschola.floc.site atau DM "DEMO".
```
- **Hashtag**: `#PresensiSekolah #WaliMurid #KalenderKehadiran #SekolahModern #NeoSchola`
- **CTA**: Klik link bio atau DM `"DEMO"`.

---

#### Post 5 (Hari 7 - Minggu 1)
- **Hari / Jam**: Hari 7 | 19:00 WIB
- **Pilar**: Pilar 1 (Edukasi & Pain Point Harian)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/08-guru-pengumuman.png`
- **Hook**: Pernah kirim edaran penting di grup WA, tapi tidak tahu siapa yang sudah baca?
- **Caption Verbatim Siap Salin**:
```text
Salah satu kendala paling sering terjadi di grup WhatsApp sekolah: edaran resmi sudah dikirim, tetapi 10 menit kemudian tertimbun ratusan chat baru. Guru pun tidak tahu wali murid mana yang sudah membaca.

Di NeoSchola, setiap pengumuman kelas maupun edaran sekolah dilengkapi fitur Read Receipts (status Sudah Dibaca).

Guru dan staf TU bisa langsung memantau berapa banyak dan siapa saja wali murid yang sudah membuka edaran tersebut, termasuk menandai pengumuman penting agar selalu berada di posisi atas.

Komunikasi sekolah jadi lebih tenang dan terukur.
```
- **Hashtag**: `#EdaranSekolah #KomunikasiSekolah #GuruIndonesia #TataUsaha #NeoSchola`
- **CTA**: Bagikan ke grup guru atau DM `"DEMO"`.

---

#### Post 6 (Hari 9 - Minggu 2)
- **Hari / Jam**: Hari 9 | 09:00 WIB
- **Pilar**: Pilar 3 (Penawaran, Transparansi Biaya & Privasi)
- **Format**: Single Visual (Grafik Perbandingan Biaya)
- **Aset / Sumber**: `apps/promo/out/perbandingan-biaya-neoschola.png`
- **Hook**: Kenapa biaya per siswa sering bikin anggaran RAPBS sekolah membengkak?
- **Caption Verbatim Siap Salin**:
```text
Banyak platform sekolah mematok tarif sekitar Rp 10.000 per siswa per bulan. Jika sekolah memiliki 500 siswa, biayanya bisa mencapai Rp 5.000.000 setiap bulan.

NeoSchola menggunakan paket tier flat berdasarkan ukuran sekolah, sehingga biaya tetap pasti di anggaran RAPBS:
- Starter (<= 100 siswa): Rp 499.000/bln
- Reguler (101-250 siswa): Rp 999.000/bln
- Growth (251-500 siswa): Rp 1.499.000/bln
- Scale (501-1.000 siswa): Rp 2.499.000/bln

Semakin banyak siswa, biaya efektif per anak justru semakin ringan (hemat 50%-75%). Tersedia juga diskon 10% untuk pembayaran 6 bulan dan gratis 2 bulan untuk pembayaran tahunan.

DM "PILOT" untuk mencoba gratis 1 bulan (Rp 0) di 1-2 kelas percontohan.
```
- **Hashtag**: `#RAPBS #AnggaranSekolah #KepalaSekolah #YayasanPendidikan #NeoSchola`
- **CTA**: DM `"PILOT"` atau hubungi WA `+62 857-9170-2218`.

---

#### Post 7 (Hari 11 - Minggu 2)
- **Hari / Jam**: Hari 11 | 12:30 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/07-guru-presensi.png`
- **Hook**: Absen per jam pelajaran cukup 1-tap, otomatis direkap ke Tata Usaha.
- **Caption Verbatim Siap Salin**:
```text
Guru pengampu tidak perlu lagi menyalin ulang buku absen di akhir pekan.

Di NeoSchola, guru mengisi presensi sesuai jendela jam pelajaran (WIB). Ada tombol 1-tap "Semua Hadir" untuk mempercepat input, dan siswa yang izin/sakitnya sudah disetujui otomatis terisi di lembar hadir.

Begitu disimpan, rekap harian langsung masuk ke dasbor Tata Usaha dan bisa diekspor ke Excel (.xlsx) kapan saja.

Praktis untuk guru, rapi untuk arsip sekolah.
```
- **Hashtag**: `#PresensiGuru #WaliKelas #AdministrasiGuru #SekolahRapi #NeoSchola`
- **CTA**: DM `"DEMO"` untuk mencoba akun guru (`guru.ani@neoschola.demo`).

---

#### Post 8 (Hari 13 - Minggu 2)
- **Hari / Jam**: Hari 13 | 17:00 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Reels 9:16 (Video Promo Lengkap dengan Narasi Bahasa Indonesia)
- **Aset / Sumber**: `docs/paket-penawaran-v1.0.0/03-Video-Promo-NeoSchola-v1.0.0-TTS-ID.mp4`
- **Hook**: Penjelasan lengkap NeoSchola dalam Bahasa Indonesia.
- **Caption Verbatim Siap Salin**:
```text
Masih ragu bagaimana alur kerja portal sekolah tanpa aplikasi tambahan?

Video ini merangkum bagaimana Wali Murid, Guru, dan Staf Tata Usaha bekerja di dalam satu ekosistem NeoSchola yang saling terhubung namun tetap terpisah hak aksesnya.

Seluruh fitur sudah siap diuji coba melalui Program Pilot 1 Bulan Gratis (Rp 0) untuk 1-3 sekolah perintis.

Tulis "PILOT" di komentar atau kirim DM jika sekolah Anda ingin menjadwalkan sesi demo 15 menit.
```
- **Hashtag**: `#NeoSchola #SistemInformasiSekolah #DemoProduk #SekolahSwastaIndonesia #EdTech`
- **CTA**: Komen/DM `"PILOT"` untuk jadwal demo 15 menit.

---

#### Post 9 (Hari 15 - Minggu 3)
- **Hari / Jam**: Hari 15 | 09:00 WIB
- **Pilar**: Pilar 1 (Edukasi & Pain Point Harian)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/10-admin-spp-excel.png`
- **Hook**: Bukti transfer SPP menumpuk di WA pribadi staf TU?
- **Caption Verbatim Siap Salin**:
```text
Staf Tata Usaha sering kewalahan saat menerima puluhan tangkapan layar bukti transfer SPP di nomor WhatsApp pribadi. Risiko chat terlewat atau kuitansi kertas hilang selalu ada.

Di NeoSchola, verifikasi pembayaran SPP dilakukan dalam satu antrean terpusat. Begitu disetujui oleh TU:
- Nomor kuitansi digital resmi terbit otomatis
- Arsip tersimpan permanen di akun orang tua dan sekolah
- Rekap tagihan dan pelunasan bulanan bisa diunduh langsung ke Excel (.xlsx) untuk laporan yayasan

Satu alur kerja yang menyelamatkan banyak jam kerja tim TU setiap bulan.
```
- **Hashtag**: `#TataUsahaSekolah #AdministrasiSPP #KeuanganSekolah #KuitansiDigital #NeoSchola`
- **CTA**: Simpan postingan ini atau DM `"DEMO"`.

---

#### Post 10 (Hari 17 - Minggu 3)
- **Hari / Jam**: Hari 17 | 12:00 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/09-guru-akademik-rapor.png`
- **Hook**: Impor data siswa dari Excel dan cetak Rapor PDF langsung dari browser.
- **Caption Verbatim Siap Salin**:
```text
Pindah ke sistem baru sering terasa berat karena harus input data siswa satu per satu.

Di NeoSchola, sekolah bisa mengimpor data siswa secara massal menggunakan template Excel (.xlsx) bawaan lengkap dengan pratinjau validasi sebelum disimpan.

Untuk kebutuhan akademik, guru juga dapat mengelola tugas, menginput nilai (UH, UTS, UAS, Tugas), serta mempratinjau dan mengunduh Rapor Digital (PDF) langsung dari browser.

Semua dirancang agar transisi sekolah tetap ringan.
```
- **Hashtag**: `#RaporDigital #ImporExcel #GuruIndonesia #KurikulumSekolah #NeoSchola`
- **CTA**: DM `"PILOT"` untuk dibantu impor data awal gratis.

---

#### Post 11 (Hari 19 - Minggu 3)
- **Hari / Jam**: Hari 19 | 16:30 WIB
- **Pilar**: Pilar 3 (Penawaran, Transparansi Biaya & Privasi)
- **Format**: Single Visual (Screenshot Beranda Wali Murid)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/01-wali-beranda.png`
- **Hook**: Bagaimana NeoSchola menjaga privasi data siswa dan wali murid?
- **Caption Verbatim Siap Salin**:
```text
Data anak didik adalah amanah besar bagi setiap sekolah. Karena itu, NeoSchola dirancang sesuai prinsip Undang-Undang Perlindungan Data Pribadi (UU PDP No. 27 Tahun 2022).

Beberapa langkah perlindungan yang kami terapkan:
1. Isolasi Akses Ketat (RBAC): Akun wali murid hanya bisa melihat data anak asuhnya sendiri, tanpa akses ke data atau nomor kontak siswa lain.
2. Pemisahan Hak Kelola: Presensi dan nilai dikunci untuk guru, sementara administrasi SPP dikelola staf TU.
3. Kepemilikan Data Penuh: Sekolah tetap menjadi Pengendali Data dan dapat mengekspor data ke Excel (.xlsx) kapan saja.
4. Kesiapan MoU / DPA: Tersedia dokumen Perjanjian Pemrosesan Data tertulis bersama sekolah.

Ada pertanyaan teknis soal privasi data? Silakan DM kami.
```
- **Hashtag**: `#PrivasiDataSiswa #UUPDP #KeamananDataSekolah #YayasanSekolah #NeoSchola`
- **CTA**: DM untuk konsultasi privasi & MoU/DPA.

---

#### Post 12 (Hari 21 - Minggu 3)
- **Hari / Jam**: Hari 21 | 10:00 WIB
- **Pilar**: Pilar 1 (Edukasi & Pain Point Harian)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/05-wali-spp.png`
- **Hook**: Orang tua punya lebih dari satu anak di sekolah yang sama?
- **Caption Verbatim Siap Salin**:
```text
Bagi wali murid yang memiliki dua anak atau lebih di sekolah yang sama, mengecek jadwal, absensi, dan tagihan SPP masing-masing anak sering merepotkan jika harus berganti-ganti akun.

Di NeoSchola, satu akun wali murid sudah mendukung fitur ganti profil anak (switcher) dalam satu layar.

Cukup satu kali masuk lewat browser HP, orang tua bisa memantau kehadiran, edaran kelas, hingga kuitansi SPP untuk setiap anak dengan rapi.
```
- **Hashtag**: `#OrangTuaMurid #WaliMurid #KemudahanSekolah #PortalWaliMurid #NeoSchola`
- **CTA**: Coba akun `wali.budi@neoschola.demo` di `https://app.neoschola.floc.site`.

---

#### Post 13 (Hari 24 - Minggu 4)
- **Hari / Jam**: Hari 24 | 09:00 WIB
- **Pilar**: Pilar 2 (Demo Fitur Nyata)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/06-guru-dashboard.png`
- **Hook**: Pantau tren kehadiran sekolah dan antrean izin dalam satu dasbor.
- **Caption Verbatim Siap Salin**:
```text
Kepala sekolah dan staf TU tidak perlu menunggu laporan akhir bulan untuk mengetahui kondisi kehadiran harian siswa.

Dasbor Staf NeoSchola menampilkan grafik tren kehadiran sekolah secara real-time, daftar pengajuan izin yang menunggu persetujuan wali kelas, serta ringkasan status tagihan SPP.

Data yang tertata membantu sekolah mengambil keputusan lebih cepat setiap hari.
```
- **Hashtag**: `#DashboardSekolah #KepalaSekolah #ManajemenPendidikan #SekolahDigital #NeoSchola`
- **CTA**: DM `"DEMO"` untuk melihat tampilan dasbor staf.

---

#### Post 14 (Hari 27 - Minggu 4)
- **Hari / Jam**: Hari 27 | 12:30 WIB
- **Pilar**: Pilar 4 (Komunikasi Resmi & Build-in-Public)
- **Format**: Single Visual (Screenshot)
- **Aset / Sumber**: `apps/promo/out/v1.0.0/screenshots/03-wali-akademik.png`
- **Hook**: Cara mencoba demo NeoSchola dalam 2 menit tanpa perlu daftar akun baru.
- **Caption Verbatim Siap Salin**:
```text
Ingin melihat langsung bagaimana NeoSchola bekerja sebelum mengajak tim sekolah berdiskusi? Anda bisa mencoba portal demo publik kami kapan saja:

1. Buka https://app.neoschola.floc.site dari browser HP atau laptop.
2. Pilih peran yang ingin dicoba (sandi semua akun: neoschola123):
   - Wali Murid: wali.budi@neoschola.demo
   - Guru / Wali Kelas: guru.ani@neoschola.demo
   - Admin Tata Usaha: admin.tu@neoschola.demo
3. Jelajahi fitur presensi, izin, edaran, rapor PDF, hingga SPP.

Jika ingin didampingi sesi tanya jawab singkat 15 menit, silakan hubungi WhatsApp +62 857-9170-2218.
```
- **Hashtag**: `#DemoNeoSchola #CobaGratis #SistemSekolah #EdTechIndonesia #NeoSchola`
- **CTA**: Kunjungi `https://app.neoschola.floc.site` atau WA `+62 857-9170-2218`.

---

#### Post 15 (Hari 30 - Minggu 4)
- **Hari / Jam**: Hari 30 | 17:00 WIB
- **Pilar**: Pilar 3 (Penawaran, Transparansi Biaya & Privasi)
- **Format**: Single Visual (Cover CTA Post 1)
- **Aset / Sumber**: `apps/promo/out/ig-launch/post1-carousel-kenalan/slide-07.png`
- **Hook**: Evaluasi akhir bulan: masih buka kuota Pilot 1 Bulan Gratis (Rp 0).
- **Caption Verbatim Siap Salin**:
```text
Menutup bulan pertama peluncuran NeoSchola, kami masih membuka kesempatan Program Pilot 1 Bulan Gratis (Rp 0) untuk 1-3 sekolah perintis.

Sekolah cukup memilih 1-2 kelas percontohan untuk diuji pada alur kerja nyata:
- Bantuan impor Excel (.xlsx) data awal siswa dan jadwal
- Pelatihan daring singkat untuk guru dan staf TU
- Evaluasi mingguan 15 menit bersama tim kami
- Tanpa kewajiban kontrak panjang setelah masa uji coba

Jika sekolah Anda berencana merapikan administrasi presensi, edaran, dan SPP menjelang semester baru, mari jadwalkan obrolan singkat 15 menit.

DM "PILOT" atau hubungi WhatsApp +62 857-9170-2218.
```
- **Hashtag**: `#PilotSekolah #SekolahPerintis #DigitalisasiSekolah #TataUsaha #NeoSchola`
- **CTA**: DM `"PILOT"` atau WhatsApp `+62 857-9170-2218`.

---

### B. Rutinitas Story Mingguan (3-5 Hari/Minggu)
Selain feed utama, unggah Instagram Story 3-5 kali seminggu dengan pola ringan berikut:
- **Senin (Pain Point Poll)**: Stiker Polling sederhana, misalnya: *"Di sekolah Bapak/Ibu, rekap absen bulanan masih pakai kertas atau sudah sistem?"* (`Masih Kertas` / `Sudah Sistem`).
- **Rabu (Cuplikan Fitur / Share Post Terbaru)**: Bagikan ulang postingan feed terbaru ke Story dengan stiker tautan ke `https://neoschola.floc.site` bertuliskan `Coba Demo`.
- **Jumat (Pengingat Pilot Rp 0)**: 1 slide singkat mengingatkan kuota Pilot 1 Bulan Rp 0 untuk 1-2 kelas percontohan + stiker pertanyaan atau ajakan DM `"PILOT"`.

---

## 5. SOP Interaksi Aman, Template Balas DM, Sinergi & KPI 30 Hari

### A. SOP Interaksi Harian Aman untuk Akun Baru
Agar akun baru `@neo_schola` tumbuh sehat tanpa dianggap spam oleh sistem Instagram:
1. **Jangan melakukan aksi massal**: Hindari follow/unfollow massal atau mengirim DM dingin (*cold DM*) beruntun ke banyak akun sekaligus.
2. **Pacing Komentar Organik**: Maksimal **5-10 komentar relevan per hari** pada akun edukasi, guru, atau komunitas sekolah dengan jeda alami (minimal beberapa menit antar komentar).
3. **Kualitas Komentar**: Berikan komentar yang tulus dan nyambung dengan topik (minimal 5-8 kata), jangan menaruh link atau promosi jualan di kolom komentar orang lain.
4. **Balas Cepat Interaksi Masuk**: Prioritaskan membalas setiap komentar dan DM yang masuk ke `@neo_schola` dalam waktu kurang dari 2 jam pada jam kerja (08:00-17:00 WIB).

### B. 5 Template Balas DM Siap Salin

#### 1. Balasan Minta Akses `DEMO`
```text
Halo Bapak/Ibu, terima kasih sudah menghubungi NeoSchola.

Anda bisa langsung mencoba portal demo kami dari browser HP atau laptop (tanpa instal aplikasi) di:
https://app.neoschola.floc.site

Gunakan akun demo SDN Nusantara Harapan (sandi semua akun: neoschola123):
- Wali Murid: wali.budi@neoschola.demo
- Guru / Wali Kelas: guru.ani@neoschola.demo
- Admin TU: admin.tu@neoschola.demo

Jika ada bagian yang ingin ditanyakan atau butuh panduan singkat 15 menit, silakan kabari kami ya.
```

#### 2. Balasan Tanya Program `PILOT`
```text
Halo Bapak/Ibu, terima kasih atas ketertarikannya pada Program Pilot NeoSchola.

Program Pilot 1 Bulan Gratis (Rp 0) kami buka khusus untuk 1-3 sekolah perintis. Sekolah cukup mencoba di 1-2 kelas percontohan dulu.

Selama masa pilot, sekolah sudah mendapatkan:
- Bantuan impor data awal siswa dari Excel (.xlsx)
- Pelatihan daring singkat untuk guru dan staf TU
- Evaluasi mingguan 15 menit
- Tanpa kewajiban kontrak panjang

Boleh kami tahu nama sekolah dan jumlah kelas/siswa yang ingin dicoba?
```

#### 3. Balasan Tanya Rincian Harga & Jumlah Siswa
```text
Halo Bapak/Ibu, untuk biaya pasca-pilot NeoSchola menggunakan paket tier flat per sekolah (bukan per siswa), sehingga pasti di anggaran RAPBS:

- Starter (<= 100 siswa): Rp 499.000/bln
- Reguler (101-250 siswa): Rp 999.000/bln
- Growth (251-500 siswa): Rp 1.499.000/bln
- Scale (501-1.000 siswa): Rp 2.499.000/bln

Ada diskon 10% untuk pembayaran 6 bulan, atau gratis 2 bulan untuk pembayaran tahunan. Kira-kira saat ini sekolah Bapak/Ibu memiliki berapa siswa?
```

#### 4. Balasan Tanya Privasi Data / Instalasi
```text
Halo Bapak/Ibu, NeoSchola adalah portal web/PWA, jadi guru, TU, dan orang tua tidak perlu mengunduh atau instal aplikasi dari Play Store/App Store. Cukup buka lewat browser HP atau laptop.

Untuk keamanan data, sistem dirancang sesuai prinsip UU PDP No. 27 Tahun 2022 dengan pemisahan hak akses ketat (wali murid hanya melihat data anaknya sendiri) dan kami siap melampirkan dokumen MoU/DPA resmi bersama sekolah.
```

#### 5. Eskalasi Jadwal Demo 15 Menit (ke WhatsApp / Rads)
```text
Baik Bapak/Ibu, dengan senang hati kami siapkan sesi demo singkat 15 menit via Google Meet/Zoom bersama tim sekolah.

Agar lebih cepat koordinasi jadwalnya, boleh lanjut via WhatsApp resmi kami di +62 857-9170-2218 (https://wa.me/6285791702218), atau boleh infokan hari dan jam yang paling nyaman untuk Bapak/Ibu di sini?
```

### C. Sinergi dengan Outreach WhatsApp & Threads
- **Sinergi WhatsApp (`docs/OUTREACH_SALES_PLAYBOOK_V1.md`)**: Setelah mengirim pesan perkenalan WA ke Kepala Sekolah atau Staf TU, akun `@neo_schola` berfungsi sebagai bukti visual yang kredibel saat prospek mengecek profil NeoSchola. Pastikan 3 Pinned Post dan 5 Highlight sudah terisi sebelum gelombang outreach WA dimulai.
- **Sinergi Meta Threads (`docs/THREADS_PROMO_PLAN_MUSE.md`)**: Topik pain point yang mendapat banyak respons di Threads (seperti masalah grup WA atau rekap SPP) dapat dijadikan bahan polling Story di Instagram, dan sebaliknya audiens Instagram yang ingin membaca pembaruan ringan bisa diarahkan ke utas Threads.

### D. KPI 30 Hari Pertama (Realistis untuk Akun Baru)
- **Saves & Shares**: Minimal 3-5 Saves/Shares per postingan edukasi/pain point (Post 1, 2, 6, 9).
- **Profile Visits & Bio Link Clicks**: Pertumbuhan konsisten setiap minggu seiring berjalannya outreach WA dan 15 post utama.
- **DM Masuk (`DEMO` / `PILOT`)**: 5-15 percakapan DM berkualitas dari pihak sekolah, guru, atau wali murid.
- **Booking Demo 15 Menit / Pendaftar Pilot**: 1-3 sekolah perintis yang masuk tahap diskusi demo atau mulai uji coba 1-2 kelas.
