# Proposal Kemitraan & Uji Coba (Pilot) Portal Operasional Sekolah — NeoSchola

**Sistem**: NeoSchola (Portal Web & PWA Operasional Sekolah)  
**Diajukan Kepada**: Yth. Kepala Sekolah & Pengurus Yayasan (SD/MI, SMP/MTs, SMA/SMK/MA)  
**Disiapkan Oleh**: Raditya Adyatma Ogya (FLOC Creative)  
**Kontak WhatsApp**: +62-857-9170-2218  
**Email Resmi**: neoschola@floc.site  
**Tautan Informasi & Demo**: https://neoschola.floc.site · https://app.neoschola.floc.site  
**Tanggal**: 1 Desember 2026  

---

## Ringkasan Eksekutif

Operasional harian sekolah dasar dan menengah saat ini banyak bergantung pada grup obrolan pribadi dan pencatatan manual di buku fisik maupun berkas Excel terpisah. Akibatnya, surat izin siswa mudah tenggelam, guru menghabiskan waktu berulang untuk rekap presensi bulanan, staf Tata Usaha (TU) kewalahan mencocokkan ratusan tangkapan layar transfer SPP, dan kepala sekolah tidak memiliki kepastian apakah surat edaran resmi telah dibaca seluruh wali murid.

**NeoSchola** hadir sebagai portal web dan PWA ringan yang menyatukan tiga peran utama sekolah (**Wali Murid**, **Guru/Wali Kelas**, dan **Admin TU**) dalam satu sistem dengan hak akses tegas, keselarasan prinsip **UU PDP No. 27 Tahun 2022**, serta skema **tarif flat per sekolah** yang stabil di anggaran RAPBS. Untuk menghilangkan risiko adopsi, sekolah dapat memulai melalui **Program Pilot Gratis 1 Bulan (Rp 0)** pada 1–2 kelas percontohan tanpa kontrak paksa dan tanpa perpanjangan otomatis.

---

## 1. Analisis Masalah Administrasi Harian Sekolah

1. **Surat Izin & Edaran Tenggelam di Grup WA**: Permohonan izin sakit siswa, lampiran surat dokter, dan pengumuman penting bercampur dengan ratusan pesan obrolan harian di grup WhatsApp. Wali kelas berisiko melewatkan izin, dan sekolah tidak mengetahui wali murid mana yang benar-benar telah membaca edaran.
2. **Pencatatan & Rekap Presensi Berulang**: Presensi dicatat manual di buku fisik lalu direkap ulang ke komputer di akhir pekan atau akhir bulan, sementara orang tua tidak dapat memantau kehadiran anak per jam pelajaran secara tepat waktu.
3. **Rekonsiliasi SPP & Kuitansi Kertas Rawan Selisih**: Staf TU menerima ratusan tangkapan layar bukti transfer via pesan pribadi. Pencocokan mutasi bank berjalan lambat dan kuitansi kertas rawan hilang saat dibutuhkan kembali.
4. **Hambatan Adopsi Aplikasi Berat & Tarif Per Anak**: Banyak sistem sekolah gagal diadopsi karena mewajibkan wali murid mengunduh aplikasi besar di Play Store/App Store, sementara skema harga per siswa membuat tagihan bulanan membengkak dan sulit diprediksi di RAPBS.

### Perbandingan Alur Kerja: Sebelum vs Sesudah NeoSchola

| Alur Kerja Harian | Pola Manual & Grup Chat Saat Ini | Dengan Portal Terpadu NeoSchola |
| :--- | :--- | :--- |
| **Presensi per Jam** | Catat di buku fisik, rekap ulang manual tiap akhir bulan. | 1-tap **Semua Hadir** per jam pelajaran (WIB); rekap harian & ekspor Excel otomatis. |
| **Izin & Sakit Siswa** | Kirim pesan ke WA pribadi/grup; rawan terlewat saat input absen. | Formulir digital + surat dokter; begitu disetujui guru, otomatis terisi ke lembar presensi. |
| **Surat Edaran Resmi** | Kirim foto/PDF di grup; tidak tahu siapa yang sudah membaca. | Publikasi edaran resmi (bisa disematkan/darurat) lengkap dengan **Read Receipts** per wali murid. |
| **SPP & Kuitansi** | Bukti transfer tercecer di chat TU; tulis kuitansi kertas manual. | Verifikasi terpusat; **kuitansi digital bernomor unik** terbit otomatis & ekspor laporan `.xlsx`. |
| **Nilai & Rapor** | Format nilai tersebar; distribusi rapor lambat dan rawan salah ketik. | Input nilai (`UH`, `UTS`, `UAS`, `Tugas`) terstruktur + pratinjau & unduh **Rapor PDF** langsung. |
| **Akses Orang Tua** | Harus unduh aplikasi berat atau menanyakan satu per satu ke guru. | Buka langsung di browser HP (Web/PWA) + **switcher multi-anak** dalam satu akun. |

---

## 2. Arsitektur Solusi Terpadu Tiga Peran & Matriks Hak Akses (RBAC)

NeoSchola dapat langsung dibuka melalui browser ponsel, tablet, maupun komputer tanpa mewajibkan wali murid mengunduh aplikasi tambahan.

### A. Peran Wali Murid
- **Beranda Terpadu & Dukungan Multi-Anak**: Ringkasan kehadiran hari ini, grafik tren kehadiran, jadwal pelajaran, tugas aktif, pengumuman terbaru, dan tagihan SPP dalam satu layar, lengkap dengan pemilih profil anak (*switcher*).
- **Kalender Presensi Bulanan Interaktif (WIB)**: Navigasi bulanan, filter status cepat, serta detail harian per jam pelajaran lengkap dengan catatan guru dan tombol pengajuan izin langsung.
- **Pengajuan Izin & Sakit Digital**: Formulir terstruktur dengan rentang tanggal WIB, alasan, dan lampiran surat dokter, disertai pelacakan status (*Menunggu*, *Disetujui*, *Ditolak*) dan catatan guru.
- **Akademik, Nilai & Rapor PDF**: Jadwal mingguan, tugas aktif, rekap nilai (`UH`, `UTS`, `UAS`, `Tugas`), serta pratinjau dan unduh **Rapor Digital (PDF)**.
- **Edaran Resmi, SPP Digital & Pesan 1-on-1**: Konfirmasi baca otomatis, tagihan dan kuitansi SPP digital bernomor unik, serta saluran pesan resmi ke wali kelas.

### B. Peran Guru dan Wali Kelas
- **Presensi per Jam Pelajaran (WIB) & Roll-Up Otomatis**: Tombol 1-tap *Semua Hadir*, auto-pengisian siswa berizin yang telah disetujui, catatan per siswa, notifikasi otomatis ke wali murid, dan rekap harian otomatis ke TU.
- **Persetujuan Izin Murid Terpusat**: Tinjau pengajuan izin/sakit (`Setujui`/`Tolak` + catatan) yang langsung tersinkron ke lembar presensi kelas.
- **Manajemen Akademik, Nilai & Rapor PDF**: Kelola tugas/PR, input nilai per jenis penilaian (`UH`, `UTS`, `UAS`, `Tugas`), serta pratinjau dan cetak Rapor Digital (PDF).
- **Pengumuman Kelas dengan Status Terbaca (*Read Receipts*)**: Publikasikan edaran kelas dan pantau daftar wali murid yang sudah atau belum membaca.
- **Impor & Ekspor Excel (`.xlsx`)**: Impor massal data siswa dari template bawaan (dengan pratinjau validasi sebelum disimpan) serta ekspor rekap presensi bulanan kelas ke `.xlsx`.

### C. Peran Staf Tata Usaha (Admin TU)
- **Dashboard Sekolah & Rekap Presensi Terintegrasi**: Pantau tren kehadiran harian seluruh kelas secara *real-time* (mode hanya-baca untuk menjaga integritas catatan guru) dan ekspor rekap bulanan seluruh kelas ke `.xlsx`.
- **Verifikasi Pembayaran SPP & Kuitansi Digital**: Cek silang bukti transfer secara terstruktur; sekali disetujui, nomor kuitansi digital resmi diterbitkan otomatis di arsip sekolah dan akun orang tua.
- **Ekspor Rekap Keuangan & Impor Siswa Excel (`.xlsx`)**: Unduh laporan tagihan dan pembayaran SPP bulanan dalam format `.xlsx` siap pakai untuk laporan yayasan, serta impor massal data siswa baru.
- **Manajemen Pengumuman Resmi Sekolah**: Publikasikan edaran tingkat sekolah (penandaan *Darurat* & *Disematkan*) lengkap dengan rekap *Read Receipts*.

### Matriks Kontrol Akses Berbasis Peran (RBAC)

| Modul & Data Operasional | Wali Murid | Guru / Wali Kelas | Admin Tata Usaha (TU) |
| :--- | :--- | :--- | :--- |
| **Presensi per Jam Pelajaran** | Baca anak sendiri | Input & ekspor kelas binaan | Pantau & ekspor (hanya-baca) |
| **Pengajuan Izin & Surat Dokter** | Ajukan & lacak status | Setujui / tolak + catatan | Rekap administrasi |
| **Jadwal, Tugas, Nilai & Rapor PDF** | Baca & unduh rapor anak | Kelola nilai & cetak rapor | Supervisi akademik |
| **Surat Edaran & Read Receipts** | Baca (tercatat otomatis) | Terbit tingkat kelas + pantau | Terbit tingkat sekolah + pantau |
| **Tagihan SPP & Kuitansi Digital** | Cek tagihan & unduh kuitansi | Tidak ada akses keuangan | Verifikasi, kuitansi & ekspor |
| **Impor Data Siswa Massal (`.xlsx`)** | Tidak ada akses | Impor siswa kelas binaan | Impor massal seluruh sekolah |
| **Pesan Resmi 1-on-1** | Kirim ke wali kelas | Balas wali murid binaan | Terpisah dari obrolan kelas |

---

## 3. Keamanan Sistem, Kepatuhan UU PDP & Tata Kelola Data

NeoSchola menerapkan prinsip kepatuhan terhadap **Undang-Undang Pelindungan Data Pribadi (UU PDP No. 27 Tahun 2022)** dan menyediakan naskah resmi **MoU & Perjanjian Pemrosesan Data (DPA)** sebelum data siswa asli dimasukkan.

### Pengamanan Teknis Terverifikasi
1. **Isolasi Multi-Tenant & RBAC Ketat**: Basis data dan akses diisolasi secara logis per sekolah dan per peran.
2. **Enkripsi Transmisi HTTPS/TLS Modern**: Melindungi seluruh lalu lintas data di jaringan publik maupun Wi-Fi sekolah.
3. **Hashing PBKDF2 & Sesi JWT HMAC-SHA256**: Kata sandi di-hash berbasis salt (PBKDF2) dan token sesi ditandatangani secara kriptografis (HMAC-SHA256).
4. **Salinan Cadangan (Backup) Rutin Terenkripsi**: Melindungi arsip presensi, nilai, dan kuitansi SPP dari risiko kehilangan data.

### Komitmen Hukum dalam MoU & DPA
- **Kedudukan Hukum**: Sekolah/Yayasan adalah **Pengendali Data** (*Data Controller*); FLOC Creative / NeoSchola adalah **Prosesor Data** (*Data Processor*).
- **Larangan Komersialisasi**: Dilarang keras menjual, membagikan, atau memanfaatkan data sekolah untuk pihak ketiga, iklan, atau telemarketing.
- **Notifikasi Insiden Data (Pasal 46 UU PDP)**: Pemberitahuan tertulis maksimal **3 × 24 jam** sejak insiden keamanan terkonfirmasi beserta langkah remediasi.
- **Hak Ekspor Mandiri & Penghapusan Permanen**: Sekolah dapat mengekspor data (`.xlsx` / CSV) kapan saja, dan seluruh data pribadi dihapus permanen maksimal **14 hari kerja** setelah konfirmasi tertulis pengakhiran kerja sama.

### Batasan Jujur & Karakteristik Produk
- Akses berbasis **Web & PWA** langsung di browser (tidak memerlukan instalasi di Play Store/App Store).
- Kuota notifikasi **WhatsApp Business API resmi** (berbasis pemakaian/top-up) dan **custom domain sekolah** (`.sch.id`) tersedia sebagai layanan opsional terpisah.

---

## 4. Rencana Implementasi Program Pilot 4 Minggu & FAQ

Program Pilot ditujukan bagi **1–3 sekolah perintis (*Founding School*)** selama **30 hari kalender secara gratis (Rp 0)** pada 1–2 kelas percontohan, tanpa perpanjangan otomatis (*no auto-renewal trap*).

| Tahap | Fokus Utama | Aktivitas Kunci | Target Selesai |
| :--- | :--- | :--- | :--- |
| **Pra-Mulai (Hari ke-0)** | Persiapan & Identitas | Penyesuaian nama resmi, logo, dan kontak sekolah; penentuan 1–2 kelas percontohan; penyiapan daftar siswa Excel (`.xlsx`) setelah MoU/DPA disepakati. | Portal siap pakai dengan identitas sekolah. |
| **Minggu 1** | Impor Data & Pelatihan | Impor data siswa, akun guru, dan Admin TU via Excel tervalidasi; pelatihan daring 30–45 menit; uji login & edaran perdana; Evaluasi Mingguan 15 menit #1. | Akun aktif; Guru & TU siap operasional. |
| **Minggu 2** | Presensi, Izin & Edaran | Guru mengisi presensi per jam (WIB); wali murid mengajukan izin digital lewat browser HP; pemantauan *Read Receipts* edaran; Evaluasi 15 menit #2. | Izin & edaran berpindah rapi dari grup WA. |
| **Minggu 3** | SPP & Rapor Digital | Admin TU verifikasi bukti SPP & terbitkan kuitansi bernomor unik; guru input nilai & pratinjau Rapor PDF; Evaluasi 15 menit #3. | Kuitansi digital & pratinjau rapor teruji. |
| **Minggu 4** | Rekap & Keputusan | Ekspor rekap presensi & laporan SPP bulanan ke `.xlsx`; Evaluasi Penutup 15 menit #4; keputusan lanjut ke paket flat atau berhenti tanpa biaya/penalti. | Laporan bulanan utuh & keputusan tercatat. |

### Pertanyaan yang Sering Diajukan (FAQ)
1. **Apakah grup WhatsApp kelas/sekolah harus langsung dihapus?** Tidak harus. Grup WA tetap bisa dipakai untuk koordinasi ringan, sementara izin resmi, presensi, edaran penting, dan bukti SPP diarahkan ke NeoSchola.
2. **Apakah wali murid dan guru harus mengunduh aplikasi?** Tidak perlu. NeoSchola berbasis Web/PWA yang langsung dibuka lewat browser HP, tablet, atau komputer.
3. **Apakah sekolah harus input data siswa satu per satu?** Tidak. Cukup siapkan file Excel (`.xlsx`) sesuai template bawaan; tim kami mendampingi proses impor awal.
4. **Apakah ada tagihan otomatis setelah masa Pilot 1 Bulan berakhir?** Tidak ada. Jika sekolah memilih tidak lanjut, kerja sama berakhir tanpa biaya atau penalti apa pun.

---

## 5. Rincian Investasi & Analisis Efisiensi RAPBS

Skema **paket tier flat per ukuran sekolah** menjaga anggaran RAPBS tetap pasti tanpa berubah-ubah setiap ada mutasi siswa:

| Paket | Kapasitas Siswa | Cakupan Layanan | Investasi / Bulan | Setara / Anak / Bulan |
| :--- | :--- | :--- | :--- | :--- |
| **Pilot Uji Coba (1 Bulan)** | 1–2 kelas percontohan | Akses penuh fitur, bantuan impor Excel awal, pelatihan daring guru & TU, evaluasi mingguan 15 menit (khusus 1–3 sekolah perintis) | **Gratis (Rp 0)** | **Rp 0** |
| **Starter** | ≤ 100 siswa | Seluruh modul inti (Web/PWA multi-tenant), akun guru & TU tanpa batas, backup harian, dukungan WhatsApp | **Rp 499.000** | **Mulai Rp 4.990** *(di 100 siswa)* |
| **Reguler** | 101 – 250 siswa | Seluruh fasilitas paket Starter untuk sekolah skala menengah | **Rp 999.000** | **Rp 3.996 – Rp 9.891** *(Rp 3.996 di 250 siswa)* |
| **Growth** | 251 – 500 siswa | Seluruh fasilitas paket Starter + prioritas pendampingan operasional | **Rp 1.499.000** | **Rp 2.998 – Rp 5.972** *(Rp 2.998 di 500 siswa)* |
| **Scale** | 501 – 1.000 siswa | Seluruh fasilitas paket Growth + alokasi kapasitas server lebih besar | **Rp 2.499.000** | **Rp 2.499 – Rp 4.988** *(Rp 2.499 di 1.000 siswa)* |

*Untuk sekolah atau yayasan dengan > 1.000 siswa, tersedia skema khusus (**Custom Yayasan**, setara < Rp 2.499/anak/bulan).*

### Perbandingan Paket Flat NeoSchola vs Skema Tarif Per Anak di Pasaran (Rp 10.000/siswa/bulan)

| Ukuran Sekolah | Paket NeoSchola | Tarif Flat / Bulan | Setara / Anak / Bulan | Jika Tarif Per Anak (Rp 10.000/anak) | Penghematan Bulanan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **100 siswa** | Starter | **Rp 499.000** | **Rp 4.990** | Rp 1.000.000 | **Hemat Rp 501.000 (50,1%)** |
| **250 siswa** | Reguler | **Rp 999.000** | **Rp 3.996** | Rp 2.500.000 | **Hemat Rp 1.501.000 (60%)** |
| **500 siswa** | Growth | **Rp 1.499.000** | **Rp 2.998** | Rp 5.000.000 | **Hemat Rp 3.501.000 (70%)** |
| **1.000 siswa** | Scale | **Rp 2.499.000** | **Rp 2.499** | Rp 10.000.000 | **Hemat Rp 7.501.000 (75%)** |

**Ketentuan Pembayaran & Fleksibilitas:**
- **Diskon Pembayaran Berkala**: Pembayaran per semester (6 bulan) **diskon 10%**; pembayaran tahunan (12 bulan) **gratis 2 bulan** (bayar 10 bulan untuk 12 bulan layanan — setara mulai **Rp 2.083/anak/bulan**).
- **Toleransi Pertumbuhan**: Kenaikan jumlah siswa hingga **±5%** di atas batas paket tetap mengikuti paket berjalan hingga evaluasi semester berikutnya.
- **Layanan Opsional Terpisah**: Kuota **WhatsApp Business API resmi** (berbasis pemakaian/top-up) dan **custom domain sekolah** (`.sch.id`).

---

## 6. Langkah Selanjutnya & Jadwal Demonstrasi

1. **Uji Portal Demo Mandiri**: Kunjungi https://neoschola.floc.site atau langsung ke https://app.neoschola.floc.site untuk mencoba akun demo Wali Murid, Guru, dan Admin TU.
2. **Sesi Demo Daring 15 Menit**: Hubungi narahubung kami melalui WhatsApp **+62-857-9170-2218** atau email **neoschola@floc.site** untuk menjadwalkan pertemuan singkat (Google Meet / Zoom).
3. **Aktivasi Pilot 1 Bulan Gratis**: Sepakati draf MoU/DPA, serahkan daftar Excel 1–2 kelas percontohan, dan portal langsung aktif dengan pendampingan penuh tim kami.

Hormat kami,  
**Raditya Adyatma Ogya (FLOC Creative)**  
WhatsApp: +62-857-9170-2218 | Email: neoschola@floc.site | Web: https://neoschola.floc.site
