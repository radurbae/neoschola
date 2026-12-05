# Plan Eksekusi Otomatis Promosi Meta Threads: NeoSchola (Untuk Muse)

Dokumen ini adalah panduan operasional siap eksekusi bagi **Muse** untuk menjalankan kampanye promosi **NeoSchola** di Meta Threads selama siklus 14 hari (`H1` sampai `H14`). Seluruh copy, jadwal, jalur media, aturan interaksi, dan batas eskalasi sudah terstandardisasi.

---

## 1. Identitas Produk & Single Source of Truth

- **Produk**: `NeoSchola` (portal web presensi, pengajuan izin siswa, pengumuman berkonfirmasi baca, dan verifikasi SPP + kuitansi digital bernomor resmi).
- **URL Utama**: `https://neoschola.floc.site`
- **URL Demo App**: `https://app.neoschola.floc.site`
- **Kontak Eskalasi / Demo**:
  - WhatsApp: `+62 857-9170-2218` (`https://wa.me/6285791702218`)
  - Email: `neoschola@floc.site`
- **Penawaran Resmi** (mengacu `docs/PROPOSAL_SEKOLAH.md`):
  - **Program Pilot 1 Bulan**: **Gratis (`Rp 0`)** khusus 1-3 sekolah perintis (Founding School), sudah termasuk bantuan input data awal 1-2 kelas percontohan, pendampingan guru/TU, dan evaluasi mingguan 15 menit. Tanpa kewajiban kontrak panjang.
  - **Skema Pasca-Pilot** (paket tier flat per ukuran sekolah, pasti di anggaran RAPBS): **Starter** (`<= 100` siswa) **Rp 499.000/bln**, **Reguler** (`101–250` siswa) **Rp 999.000/bln**, **Growth** (`251–500` siswa) **Rp 1.499.000/bln**, **Scale** (`501–1.000` siswa) **Rp 2.499.000/bln** (diskon 10% bayar 6 bulan / gratis 2 bulan untuk pembayaran tahunan).
- **Akun Demo Publik** (studi kasus sintetis `SDN Nusantara Harapan`, kata sandi semua akun: `neoschola123`):
  - Wali Murid (2 anak): `wali.budi@neoschola.demo`
  - Wali Kelas 4A: `guru.ani@neoschola.demo`
  - Admin Tata Usaha: `admin.tu@neoschola.demo`
- **Zona Waktu & Mulai Siklus**: `Asia/Jakarta` (`WIB`, UTC+7). Mulai `H1` pada hari kerja berikutnya pukul `07:00 WIB` setelah aktivasi (atau tanggal mulai yang ditetapkan operator).

---

## 2. Guardrails Otomatisasi (Wajib Dipatuhi Muse)

### A. Keamanan Akun & Anti-Spam
1. Maksimal **1 post/utas terjadwal per hari** dan maksimal **1 self-reply** per post terjadwal (kecuali membalas komentar audiens yang masuk).
2. Maksimal **8 komentar organik per hari** pada utas/post akun lain, dengan jeda acak **3-8 menit** antar aksi interaksi.
3. **DILARANG** menaruh URL (`neoschola.floc.site` atau `wa.me`) pada Post 1 utama maupun pada komentar organik di post orang lain (kecuali penanya secara eksplisit meminta link). Seluruh tautan ditaruh pada self-reply (+2 menit setelah publish) atau Post terakhir utas.
4. **DILARANG** memakai deretan `#hashtag`. Gunakan maksimal **1 Topic Tag** sesuai kolom jadwal.
5. Batas panjang setiap post atau reply adalah **maksimal 480 karakter** (margin aman di bawah limit 500 karakter Threads).

### B. Integritas Konten & Anti-Slop
1. **DILARANG** memakai karakter em dash (tanda pisah panjang Unicode `U+2014`) di mana pun. Gunakan titik, koma, titik dua, tanda hubung biasa (`-`), atau baris baru.
2. **DILARANG** mengarang jumlah sekolah pengguna, testimoni fiktif, atau klaim sertifikasi eksternal (seperti ISO/SOC 2) yang tidak ada di `docs/PROPOSAL_SEKOLAH.md`. Hanya sebutkan "sesuai prinsip UU PDP" dan kesiapan "MoU/DPA".
3. **DILARANG** mengunggah data siswa asli. Seluruh visual menampilkan data demo sintetis `SDN Nusantara Harapan`.

### C. Batas Otonomi & Eskalasi ke Rads
- **Ditangani otomatis oleh Muse**: pertanyaan harga/pilot, cara akses demo, pertanyaan instalasi/privasi data, serta balasan ramah untuk apresiasi atau diskusi pengalaman.
- **WAJIB ESKALASI (hentikan negosiasi, kirim notifikasi ke Rads berisi tautan thread + isi pesan)**:
  1. Pihak sekolah (Kepala Sekolah, Yayasan, Staf TU, Guru, Komite) meminta jadwal demo 15 menit atau ingin mendaftar program Pilot.
  2. Ada permintaan khusus: negosiasi diskon di luar tarif baku, permintaan fitur custom, atau permintaan draf kontrak/MoU.
  3. Ada kritik tajam, komentar negatif, atau isu sensitif/privasi data anak.

---

## 3. Setup Profil Awal (`H0`, Sekali Sebelum `H1`)

Jalankan konfigurasi profil sebelum jadwal `H1`:
- **Bio Threads** (148 karakter):
```text
Bangun NeoSchola: portal web presensi, izin, edaran & kuitansi SPP sekolah tanpa instal aplikasi. Buka Pilot 1 Bulan Rp 0 untuk 1-3 sekolah perintis.
```
- **Website Link**: `https://neoschola.floc.site`
- **Aksi setelah `H1` terbit**: Jalankan **Pin to Profile** pada Post 1 dari utas `H1`.

---

## 4. Manifest Aset Media (Path Absolut Terverifikasi)

Gunakan path absolut berikut saat mengunggah media ke Threads:
- `VIDEO_PROMO`: `/Users/rads/neoschola/apps/promo/out/neoschola-promo-9x16.mp4`
- `IMG_ACT1`: `/Users/rads/neoschola/apps/promo/out/frames/act1.png`
- `IMG_ACT2`: `/Users/rads/neoschola/apps/promo/out/frames/act2.png`
- `IMG_ACT3`: `/Users/rads/neoschola/apps/promo/out/frames/act3.png`
- `IMG_ACT4`: `/Users/rads/neoschola/apps/promo/out/frames/act4.png`
- `IMG_ACT5`: `/Users/rads/neoschola/apps/promo/out/frames/act5.png`
- `IMG_ACT6`: `/Users/rads/neoschola/apps/promo/out/frames/act6.png`

---

## 5. Jadwal Eksekusi 14 Hari (`H1` sampai `H14`, Verbatim Siap Publish)

### H1 (07:00 WIB)
- **Tipe**: `thread_5` | **Topic Tag**: `Pendidikan` | **Media**: `VIDEO_PROMO` di Post 1 | **Pin**: `true` (Pin Post 1 setelah terbit)

**Post 1 (lampirkan `VIDEO_PROMO`)**:
```text
Jujur aja, berapa kali izin sakit anak di sekolah tenggelam di grup WA kelas?

Baru kirim jam 06.30, jam 06.35 sudah ketimpa chat "Siap Bu", "PR halaman berapa?", sampai foto bukti transfer SPP.

Akhirnya guru bingung rekap absen, orang tua khawatir pesannya belum dibaca, dan staf TU pusing mencocokkan bukti bayar di HP pribadi.

Kami bikin NeoSchola buat merapikan alur ini dalam satu portal web.
```

**Post 2 (reply berantai ke Post 1)**:
```text
1/ Soal absensi dan izin siswa:

Wali kelas cukup klik "Tandai Semua Hadir", ubah yang sakit atau izin, lalu simpan. Satu kelas beres dalam hitungan detik.

Status kehadiran langsung terbaca di HP orang tua masing-masing.

Kalau anak sakit, orang tua kirim lewat formulir izin resmi. Masuk langsung ke daftar tinjau wali kelas, bukan tenggelam di obrolan grup.
```

**Post 3 (reply berantai ke Post 2)**:
```text
2/ Soal surat edaran dan chat guru:

Setiap pengumuman resmi sekolah punya tombol "Konfirmasi Baca". Sekolah langsung tahu siapa yang sudah baca dan siapa yang terlewat.

Ada juga ruang pesan orang tua ke wali kelas dengan jam layanan yang jelas (misal 07.00 - 15.00), biar waktu istirahat guru di rumah tetap terjaga.
```

**Post 4 (reply berantai ke Post 3)**:
```text
3/ Soal pembayaran SPP di Tata Usaha:

Orang tua kirim referensi transfer lewat portal, staf TU verifikasi dari satu antrean rapi.

Begitu diklik "Verifikasi Lunas", kuitansi digital bernomor seri resmi langsung terbit dan tersimpan permanen.

Tidak ada lagi drama kuitansi kertas hilang atau orang tua menanyakan bukti bayar 3 bulan lalu.
```

**Post 5 (reply berantai ke Post 4)**:
```text
Semua diakses lewat browser HP atau laptop, tanpa perlu suruh orang tua instal aplikasi baru.

Saat ini kami membuka Program Pilot 1 Bulan GRATIS (Rp 0) untuk 1-3 sekolah perintis, termasuk bantuan input data awal dan pendampingan guru/TU. Tanpa kontrak panjang.

Mau coba langsung akun demonya?
Demo: https://neoschola.floc.site
WA: +62 857-9170-2218
```

---

### H2 (20:00 WIB)
- **Tipe**: `single_text` | **Topic Tag**: `Guru` | **Media**: `none` | **Pin**: `false`

**Post Utama**:
```text
Yang paling melelahkan jadi wali kelas sering kali bukan mengajarnya, tapi administrasi yang bocor sampai malam.

Pagi rekap absen manual, siang cari chat izin yang tenggelam di grup WA, malam masih balas pertanyaan tugas di nomor pribadi.

Di NeoSchola, absen 1 kelas bisa massal, izin masuk daftar tinjau resmi, dan chat orang tua mengikuti jam dinas sekolah.
```

**Self-Reply (+2 menit)**:
```text
Bapak/Ibu guru di sini, paling sering keteteran di bagian mana? Rekap absensi harian, izin yang tercecer, atau pertanyaan di luar jam sekolah?
```

---

### H3 (07:15 WIB)
- **Tipe**: `single_image` | **Topic Tag**: `Parenting` | **Media**: `IMG_ACT1` | **Pin**: `false`

**Post Utama**:
```text
Kejadian mana yang paling sering terjadi di grup WA kelas anak Bapak/Ibu?

1. Pesan izin sakit ketimpa obrolan pagi
2. Tanya ulang PR atau jadwal pelajaran
3. Foto bukti transfer SPP menumpuk di chat
4. Surat edaran tidak ketahuan sudah dibaca atau belum

Semua berawal dari satu grup yang dipakai untuk terlalu banyak urusan sekaligus.
```

**Self-Reply (+2 menit)**:
```text
Kalau penasaran lihat tampilan alur sekolah yang terpisah dari grup chat, akun demo interaktifnya bisa dicoba langsung lewat browser di: https://neoschola.floc.site
```

---

### H4 (12:30 WIB)
- **Tipe**: `single_image` | **Topic Tag**: `Sekolah` | **Media**: `IMG_ACT5` | **Pin**: `false`

**Post Utama**:
```text
Staf TU atau bendahara sekolah pasti hafal rasanya:

Galeri HP penuh tangkapan layar bukti transfer SPP. Nama pengirim di bank kadang beda dengan nama siswa. Akhir bulan harus membongkar chat satu per satu.

Di NeoSchola, orang tua kirim referensi bayar per siswa. TU tinggal klik "Verifikasi Lunas", kuitansi digital bernomor sah langsung terbit dan tersimpan permanen.
```

**Self-Reply (+2 menit)**:
```text
Bisa langsung tes tampilan modul Keuangan TU pakai akun demo `admin.tu@neoschola.demo` (sandi `neoschola123`) di portal https://neoschola.floc.site
```

---

### H5 (20:00 WIB)
- **Tipe**: `single_text` | **Topic Tag**: `Teknologi` | **Media**: `none` | **Pin**: `false`

**Post Utama**:
```text
Baru selesai menyiapkan NeoSchola, portal web ringan untuk merapikan presensi, izin sakit, edaran berkonfirmasi baca, dan kuitansi SPP sekolah.

Sengaja kami bangun berbasis web supaya orang tua tidak perlu instal aplikasi baru yang memenuhi memori HP.

Saat ini kami membuka Program Pilot 1 Bulan GRATIS (Rp 0) untuk 1-3 sekolah perintis, sekalian dibantu input data awalnya.
```

**Self-Reply (+2 menit)**:
```text
Jika ada kenalan kepala sekolah, wali kelas, atau staf TU yang butuh solusi ini, boleh bantu teruskan tautan demonya: https://neoschola.floc.site
```

---

### H6 (07:30 WIB)
- **Tipe**: `poll` | **Topic Tag**: `Guru` | **Media**: `none` | **Pin**: `false`

**Post Utama (Teks Pertanyaan Poll)**:
```text
Kalau boleh memilih satu urusan administrasi sekolah yang paling ingin dirapikan lebih dulu, mana yang paling menyita waktu Bapak/Ibu saat ini?
```
- **Opsi Poll Threads (4 opsi, maks 25 karakter)**:
  1. `Rekap absen harian`
  2. `Cari izin di grup WA`
  3. `Cek bukti transfer SPP`
  4. `Cek edaran sudah dibaca`

**Self-Reply (+2 menit)**:
```text
Kalau ada kendala operasional sekolah lain di luar 4 opsi di atas, silakan tulis di kolom komentar ya. Semua masukan jadi bahan perbaikan kami.
```

---

### H7 (19:45 WIB)
- **Tipe**: `quote_repost` | **Topic Tag**: `Pendidikan` | **Media**: `none` | **Pin**: `false`

**Aturan Eksekusi Otomatis**:
1. Cari komentar atau jawaban audiens paling relevan dari post `H1` sampai `H6` (prioritaskan komentar guru, wali murid, atau staf TU). Lakukan `Quote-Repost` dengan tanggapan empatik 2-3 kalimat tanpa bahasa jualan kaku, lalu arahkan ke Pinned Post di self-reply.
2. **Fallback Copy** (gunakan teks ini sebagai `single_text` jika hingga `19:30 WIB` belum ada komentar relevan untuk di-quote):
```text
Selama seminggu ini ngobrol soal administrasi harian sekolah, 3 keluhan paling sering muncul ternyata seragam:

1. Izin sakit siswa tenggelam di grup WA
2. Guru harus rekap ulang absensi di buku atau sheet
3. Staf TU repot mencocokkan tangkapan layar transfer SPP

Itu alasan kami merancang NeoSchola agar ketiganya selesai dalam satu alur web rapi.
```

**Self-Reply (+2 menit)**:
```text
Bagi sekolah yang ingin menguji alurnya tanpa risiko biaya awal, simulasi demo dan info Program Pilot 1 Bulan Rp 0 bisa dilihat di Pinned Post profil ini atau https://neoschola.floc.site
```

---

### H8 (07:00 WIB)
- **Tipe**: `single_image` | **Topic Tag**: `Sekolah` | **Media**: `IMG_ACT3` | **Pin**: `false`

**Post Utama**:
```text
Jam 06.48 pagi, wali kelas tidak perlu memanggil atau mencatat absen satu per satu di buku fisik.

Di NeoSchola, wali kelas tinggal klik "Tandai Semua Hadir", ubah status satu siswa yang berhalangan (misal Izin/Sakit), lalu simpan.

Detik itu juga, status "Hadir Tepat Waktu" muncul rapi di portal HP orang tua masing-masing.
```

**Self-Reply (+2 menit)**:
```text
Simulasi dua sisi antara Wali Kelas (`guru.ani@neoschola.demo`) dan Wali Murid (`wali.budi@neoschola.demo`) bisa dicoba langsung di https://neoschola.floc.site
```

---

### H9 (12:30 WIB)
- **Tipe**: `single_image` | **Topic Tag**: `Pendidikan` | **Media**: `IMG_ACT4` | **Pin**: `false`

**Post Utama**:
```text
Mengirim surat edaran dalam bentuk gambar atau PDF ke grup WA sering menyisakan satu masalah: sekolah tidak tahu siapa yang benar-benar sudah membaca.

Di NeoSchola, setiap pengumuman resmi memiliki tombol "Konfirmasi Baca" dengan hitungan otomatis (misal 27/28 wali murid).

Ditambah saluran pesan ke wali kelas berbatas jam dinas 07.00 - 15.00 agar privasi dan waktu istirahat guru terjaga.
```

**Self-Reply (+2 menit)**:
```text
Di sekolah tempat Bapak/Ibu mengajar atau menyekolahkan anak, saat ini pakai cara apa untuk memastikan surat edaran penting sudah dibaca seluruh orang tua?
```

---

### H10 (20:00 WIB)
- **Tipe**: `single_text` | **Topic Tag**: `Teknologi` | **Media**: `none` | **Pin**: `false`

**Post Utama**:
```text
Satu hal yang tidak boleh ditawar saat membangun portal sekolah adalah privasi data anak didik.

Di NeoSchola kami menerapkan isolasi akses berbasis peran: akun wali murid hanya dapat melihat data anak kandungnya sendiri, tidak bisa melihat daftar maupun kontak siswa lain.

Untuk sekolah mitra, kami juga menyiapkan dokumen tertulis MoU/DPA sesuai prinsip UU PDP.
```

**Self-Reply (+2 menit)**:
```text
Ringkasan kebijakan privasi dan batasan pemrosesan data siswa kami tulis terbuka di halaman resmi: https://neoschola.floc.site/privasi.html
```

---

### H11 (12:15 WIB)
- **Tipe**: `carousel_images` | **Topic Tag**: `Sekolah` | **Media**: `IMG_ACT3`, `IMG_ACT4`, `IMG_ACT5` | **Pin**: `false`

**Post Utama**:
```text
Satu portal web NeoSchola dirancang khusus untuk 3 peran utama sekolah tanpa tumpang tindih hak akses:

1. Wali Kelas: presensi massal 1 kelas & persetujuan izin siswa
2. Wali Murid: pantau kehadiran anak, ajukan izin, & unduh kuitansi SPP
3. Admin TU: verifikasi transfer SPP, terbit kuitansi bernomor, & siaran edaran

Semua langsung jalan dari browser HP maupun laptop sekolah.
```

**Self-Reply (+2 menit)**:
```text
Silakan coba ketiga akun demo tanpa registrasi di https://neoschola.floc.site atau jadwalkan demo singkat 15 menit via WhatsApp: +62 857-9170-2218
```

---

### H12 (20:00 WIB)
- **Tipe**: `single_image` | **Topic Tag**: `Pendidikan` | **Media**: `IMG_ACT6` | **Pin**: `false`

**Post Utama**:
```text
Banyak pengelola sekolah ragu mencoba sistem baru karena takut biaya awal tinggi dan kontrak mengikat.

Untuk 1-3 sekolah perintis pertama, kami buat transparan:
- Pilot 1 bulan penuh: GRATIS (Rp 0)
- Input data awal 1-2 kelas & pelatihan guru/TU: sudah termasuk
- Tanpa kewajiban kontrak panjang
- Jika lanjut pasca-pilot: paket flat per ukuran sekolah — Starter (<=100 siswa) Rp 499rb/bln, Reguler (101–250) Rp 999rb/bln, Growth (251–500) Rp 1,499jt/bln, Scale (501–1.000) Rp 2,499jt/bln (diskon 10% per 6 bulan / gratis 2 bln tahunan)
```

**Self-Reply (+2 menit)**:
```text
Sekolah cukup uji coba 1-2 kelas dulu selama 1 bulan. Bila dirasa tidak membantu, tidak ada biaya apa pun. Info lanjut: https://neoschola.floc.site atau WA +62 857-9170-2218
```

---

### H13 (07:30 WIB)
- **Tipe**: `single_text` | **Topic Tag**: `Guru` | **Media**: `none` | **Pin**: `false`

**Post Utama**:
```text
Pertanyaan singkat untuk Bapak/Ibu Kepala Sekolah, Guru, dan Staf TU:

Seandainya sekolah Anda mendapat uji coba gratis 1 bulan untuk 1 kelas percontohan (data siswa dan akun guru tim kami yang bantu inputkan dari nol), fitur apa yang paling wajib ada di hari pertama?

A. Presensi harian terhubung ke ortu
B. Formulir izin sakit rapi
C. Kuitansi SPP digital TU
D. Lainnya
```

**Self-Reply (+2 menit)**:
```text
Boleh pilih hurufnya atau tambahkan catatan kebutuhan sekolah Anda di kolom komentar. Jawaban Bapak/Ibu membantu kami menyiapkan skema onboarding yang paling ringan.
```

---

### H14 (19:45 WIB)
- **Tipe**: `single_video` | **Topic Tag**: `Sekolah` | **Media**: `VIDEO_PROMO` | **Pin**: `false`

**Post Utama (lampirkan `VIDEO_PROMO`)**:
```text
Untuk Pimpinan Sekolah, Yayasan, dan Staf Tata Usaha yang ingin merapikan administrasi harian sebelum semester berjalan makin padat:

Satu portal untuk presensi 1 kelas, pengajuan izin berbukti, pengumuman berkonfirmasi baca, dan verifikasi SPP berkuitansi resmi.

Tanpa suruh wali murid instal aplikasi baru. Kuota Program Pilot 1 Bulan Rp 0 masih dibuka untuk sekolah perintis.
```

**Self-Reply (+2 menit)**:
```text
Uji coba akun demo interaktif: https://neoschola.floc.site
Atau jadwalkan sesi demo daring 15 menit bersama tim kami via WhatsApp: +62 857-9170-2218
```

---

## 6. Rutinitas Engagement Harian Otomatis

### A. Jadwal Komentar Organik di Akun Lain
- **Slot Waktu**: `10:00 WIB` (`3-4` komentar) dan `16:30 WIB` (`3-4` komentar). Total maksimal **8 komentar/hari**, jeda acak `3-8 menit` antar komentar.
- **Keyword Pencarian Target**:
  - `"grup WA sekolah"`
  - `"wali kelas"`
  - `"tata usaha sekolah"`
  - `"SPP sekolah"`
  - `"izin sakit anak"`
  - `"guru SD"`
  - `"edaran sekolah"`
- **Filter Wajib Sebelum Membalas**:
  1. Post berbahasa Indonesia dan diterbitkan `< 24 jam` terakhir.
  2. Konteks relevan dengan operasional sekolah, pengajaran, tata usaha, atau komunikasi orang tua dan sekolah.
  3. **Lewati** akun bot, topik politik panas, sarkasme ekstrem, atau promosi kompetitor langsung.
- **Format Balasan Organik**:
  - 1-2 kalimat empatik, nyambung dengan isi post target, atau berbagi insight praktis alur kerja sekolah.
  - **DILARANG** menyisipkan link, menyebut harga, atau mempromosikan diri secara agresif (tujuan: memancing klik ke profil yang sudah memajang Pinned Post `H1`).

### B. Pemantauan Inbox Komentar & DM
- Cek komentar masuk dan DM setiap **2-3 jam** pada rentang `07:00 - 21:30 WIB`.
- Target waktu balas maksimal `< 60 menit` untuk setiap pertanyaan relevan.

---

## 7. Playbook Auto-Reply & Eskalasi Lead

| Intent ID | Pemicu / Kata Kunci Audiens | Aksi Muse | Eskalasi ke Rads? |
| :--- | :--- | :--- | :--- |
| `INTENT_DEMO` | "Cara cobanya gimana?", "Minta link", "Bisa lihat tampilannya?" | Balas dengan template `INTENT_DEMO` | Tidak |
| `INTENT_HARGA` | "Berapa biayanya?", "Bayar berapa per bulan?", "Gratis beneran?" | Balas dengan template `INTENT_HARGA` | Tidak |
| `INTENT_PRIVASI_INSTAL` | "Harus download aplikasi?", "Data siswa aman?", "Bisa dibuka di HP?" | Balas dengan template `INTENT_PRIVASI_INSTAL` | Tidak |
| `INTENT_MINAT_PILOT` | Kepsek/Yayasan/TU/Guru minta jadwal demo, minta penawaran sekolah, atau mau daftar Pilot | Balas dengan template `INTENT_MINAT_PILOT` + kirim ping segera | **YA (SEGERA)** |
| `INTENT_NEGATIF_CUSTOM` | Komplain, komentar sinis, isu hukum/kebijakan, minta fitur custom atau diskon khusus | Jangan balas defensif; tandai dan teruskan ke Rads | **YA (SEGERA)** |

### Template Balasan Siap Pakai (Maksimal 450 Karakter)

**Template `INTENT_DEMO`**:
```text
Bisa langsung dicoba tanpa registrasi lewat browser HP atau laptop di https://neoschola.floc.site ya. Di sana sudah tersedia akun demo siap pakai untuk Wali Murid, Wali Kelas, dan Admin TU (kata sandi: neoschola123). Jika ingin kami pandu tur singkatnya 15 menit, bisa hubungi WA +62 857-9170-2218.
```

**Template `INTENT_HARGA`**:
```text
Program Pilot 1 bulan pertama Rp 0 (gratis, tanpa kontrak panjang) untuk 1-3 sekolah perintis, sudah termasuk bantuan input data awal. Jika sekolah cocok dan lanjut setelah pilot, tarifnya pakai paket flat per ukuran sekolah: Starter (<=100 siswa) Rp 499rb/bln, Reguler (101–250) Rp 999rb/bln, Growth (251–500) Rp 1,499jt/bln, dan Scale (501–1.000) Rp 2,499jt/bln (diskon 10% bayar 6 bulan / gratis 2 bulan tahunan). Info detail ada di https://neoschola.floc.site ya.
```

**Template `INTENT_PRIVASI_INSTAL`**:
```text
Cukup dibuka lewat browser HP atau laptop, jadi orang tua tidak perlu instal aplikasi baru dari Play Store/App Store. Untuk keamanan, akses tiap peran dipisah ketat: wali murid hanya melihat data anaknya sendiri, dan kami siapkan MoU/DPA tertulis sesuai prinsip UU PDP. Detailnya ada di https://neoschola.floc.site/privasi.html
```

**Template `INTENT_MINAT_PILOT`** (ikuti dengan eskalasi ke Rads):
```text
Terima kasih banyak Bapak/Ibu. Dengan senang hati kami jadwalkan sesi demo 15 menit atau penyiapan Pilot 1 Bulan Rp 0 untuk sekolah Anda. Silakan kirim pesan singkat ke WhatsApp +62 857-9170-2218 atau balas DM di sini dengan nama sekolah dan jam luangnya agar tim kami segera tindak lanjuti.
```

---

## 8. Format Logging, KPI & Checkpoint Evaluasi (`H7` & `H14`)

### A. Format Log Eksekusi (JSON Lines per Aksi)
Catat setiap publikasi dan interaksi ke file log lokal Muse (satu baris JSON per aksi):
```json
{"timestamp_wib":"2026-11-27T07:00:12+07:00","day_id":"H1","action":"publish_thread","post_url":"https://www.threads.net/...","topic_tag":"Pendidikan","media_used":"VIDEO_PROMO","status":"success","notes":"Pinned post 1"}
```

### B. Target KPI Siklus 14 Hari
- **Output Terkendali**: `14` jadwal terbit tepat waktu (`100%`), `70-100` komentar organik relevan, `100%` komentar masuk dibalas `< 60 menit`.
- **Target Hasil Awal**: `>= 25` klik ke `neoschola.floc.site`, `>= 5` percakapan DM atau WA masuk, `>= 2` jadwal sesi demo 15 menit.

### C. Checkpoint Evaluasi & Koreksi (`H7` & `H14`)
Pada pukul `21:00 WIB` di hari **H7** dan **H14**, kirim ringkasan laporan ke Rads berisi: total post, total views, total komentar, klik tautan (jika tersedia), daftar eskalasi lead, dan rekomendasi aksi:
- **Jika rata-rata views per post `< 100` di H7**: naikkan porsi komentar organik di akun guru/parenting menjadi `8/hari` dan perpendek kalimat baris pertama post `H8-H14` menjadi 1 kalimat pertanyaan tajam.
- **Jika komentar ramai tetapi klik/DM sepi di H7**: evaluasi hook self-reply dan pastikan ajakan coba demo di Pinned Post `H1` mudah terbaca di baris pertama reply.
