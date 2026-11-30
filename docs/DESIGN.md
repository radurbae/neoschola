# NeoSchola: Panduan Desain & Sistem Token UI/UX

Panduan desain visual, interaksi, dan sistem token untuk aplikasi mobile (`apps/mobile`) dan situs web landing (`apps/landing`) NeoSchola berbasis **NeoSchola Classroom Paper + Sticker UI** (adaptasi referensi playful storybook white-paper dengan palet original Classroom Teal, Warm Tangerine, dan Deep Navy).

## Deklarasi antislop 4.0.0

```yaml
antislop: 4.0.0
dials:
  ENERGY: balanced
  RHYTHM: varied
  MOTION: restrained
```

> **Catatan Dial**:
> - `ENERGY: balanced` (Level 2: playful classroom storybook di atas kertas putih murni).
> - `RHYTHM: varied` (Level 3 variatif berirama pada situs landing, modular terstruktur di aplikasi mobile/web).
> - `MOTION: restrained` (Level 2: tactile sticker press dan pengungkapan halus <= 8px tanpa efek loop berlebihan).

---

## 1. Prinsip Desain

1. **Kanvas Paper White Murni Tanpa Gradien & Glassmorphism**
   Kanvas utama menggunakan Paper White (`#FFFFFF`). Tidak menggunakan latar gradien buram, tanpa drop shadow blur kotor, dan tanpa efek glassmorphism. Kejernihan visual menyerupai kertas putih lembar tugas sekolah yang bersih, lapang, dan menyenangkan.
2. **Permukaan Datar Gaya Stiker (Flat Sticker Aesthetic)**
   Komponen interaktif dan kartu mengusung estetika stiker fisik dengan border solid 2px (`borderWidth: 2`) serta bibir tebal bawah taktil (`border-bottom-width: 4px`) pada kontrol interaktif. Sentuhan ini memberikan umpan balik fisik (tactile feedback) yang nyata saat ditekan.
3. **Shell Responsif Adaptif (Breakpoint 768px & 1040px)**
   - **Layar Lebar & Tablet (lebar >= 768px, desktop >= 1040px)**: White Paper Left Rail (lebar 72px ringkas, dapat diperluas ke 232px) dengan badge "NS" Classroom Teal ber-border solid, active pill berlatar Mist Teal (`#D8F5EE`) dengan border Classroom Teal (`#0B7864`), serta pemisah bersih dari area kerja.
   - **Layar Ponsel (lebar < 768px)**: Kanvas Paper White penuh dengan Mobile Floating White Paper Sticker Dock ber-border solid (`borderWidth: 2`), bibir taktil bawah (`borderBottomWidth: 4`), serta indikator aktif Classroom Teal.
4. **Visual Otentik & Ilustrasi Bergaris Tebal**
   Menggunakan pratinjau antarmuka asli NeoSchola dipadukan dengan ikon pendidikan ber-outline tegas (`stroke-width: 2.4`). Tidak menggunakan maskot karakter fiktif (slot ilustrasi disiapkan opsional secara netral untuk masa depan).
5. **Aksesibilitas dan Keterbacaan Standar WCAG 2.1 AA**
   - Target sentuh minimal 44pt x 44pt (`minHeight: 44`, `minWidth: 44`) pada setiap kontrol interaktif.
   - Semua pasangan warna teks dan elemen grafis memenuhi standar kontras WCAG 2.1 AA.
   - Angka keuangan, jam, dan persentase wajib menggunakan angka bertabuler (`tabular-nums`).
6. **Bahasa Indonesia Alami dan Baku**
   Seluruh salinan antarmuka menggunakan Bahasa Indonesia baku yang santun, komunikatif, bersahabat, dan bebas dari jargon teknis asing maupun karakter tipografi em dash.

---

## 2. Token Warna Original & Rasio Kontras WCAG 2.1 AA

Seluruh token warna telah diverifikasi memenuhi standar aksesibilitas WCAG 2.1 AA (minimal 4.5:1 untuk teks normal, minimal 3.0:1 untuk teks besar >= 18pt/14pt bold dan komponen antarmuka grafis WCAG 1.4.11).

### A. Palet Classroom Paper + Sticker Utama

| Token | Nilai Hex | Fungsi / Penggunaan | Rasio Kontras Terverifikasi |
|---|---|---|---|
| `primary` (Classroom Teal) | `#0B7864` | Tombol CTA utama, status aktif nav, pill seleksi, indikator kehadiran | `5.41:1` pada `#FFFFFF` (Lulus AA) |
| `classroomTealDisplay` | `#0F8B74` | Judul heading display besar (32px sampai 64px) di atas kanvas putih | `4.23:1` pada `#FFFFFF` (Lulus Large Text AA >= 3.0:1) |
| `tealDeep` | `#096857` | Status tombol ditekan, bottom lip border kontrol, footer band gelap | `6.71:1` pada `#FFFFFF`, `5.82:1` pada `#D8F5EE` |
| `mistTeal` | `#D8F5EE` | Latar soft wash kartu ringkasan, pill aktif nav rail, link footer terang | Latar Lembut Sejuk |
| `chartBarInactive` | `#2B9A84` | Batang grafik data tren tidak aktif pada sparkline | `3.47:1` pada `#FFFFFF` (Lulus Komponen Grafis >= 3.0:1) |
| `tangerineInk` | `#B94812` | Tombol sekunder outlined CTA, link interaktif pendamping, badge catatan | `5.25:1` pada `#FFFFFF`, `4.72:1` pada `#FFF0E8` (Lulus AA) |
| `tangerineBright` | `#D95D24` | Garis border aksen stiker pendamping, highlight visual, icon accent | `3.79:1` pada `#FFFFFF` (Lulus Komponen Grafis >= 3.0:1) |
| `tangerineSoft` | `#FFF0E8` | Latar soft wash modul tugas, tagihan, dan pengumuman hangat | Latar Lembut Hangat |
| `deepNavy` | `#12263A` | Permukaan Level 3 kartu aksi hero, teks judul hero kontras tinggi | `15.40:1` pada `#FFFFFF`, `13.35:1` pada `#D8F5EE` |
| `academicSoft` | `#EBF2FA` | Latar soft wash modul akademik, kalender sekolah, dan kartu nilai | `13.65:1` terhadap `#12263A` |

### B. Palet Netral Kertas & Batas Stiker

| Token | Nilai Hex | Fungsi / Penggunaan | Rasio Kontras Terverifikasi |
|---|---|---|---|
| `paperWhite` | `#FFFFFF` | Kanvas dasar utama aplikasi, permukaan kartu stiker, dock latar | Dasar Putih Murni |
| `paperSoft` | `#F6F9F8` | Latar area selingan halus, kanvas tray pengelompok modular | Netral Bersih |
| `charcoal` | `#4B4B4B` | Teks isi reguler (body text), deskripsi modul, subtitle kartu | `8.72:1` pada `#FFFFFF` (Lulus AAA >= 7.0:1) |
| `deepCharcoal` | `#2B2E34` | Judul seksi utama, label kartu tebal, teks navigasi utama | `13.50:1` pada `#FFFFFF` (Lulus AAA) |
| `pencilGray` | `#6F6F6F` | Keterangan sekunder, metadata waktu, petunjuk pembantu (helper text) | `5.02:1` pada `#FFFFFF` (Lulus AA >= 4.5:1) |
| `stickerBorder` | `#858E8B` | Garis tepi kontrol interaktif, input formulir, dan tombol stiker netral | `3.37:1` pada `#FFFFFF` (Lulus WCAG 1.4.11 >= 3.0:1) |
| `cardBorder` | `#D6DFDC` | Garis batas struktural kartu stiker dan pembatas seksi noninteraktif | Hairline Struktural Lembut |
| `danger` | `#C82828` | Tombol pembatalan, peringatan ketidakhadiran, status fatal | `5.54:1` pada `#FFFFFF` (Lulus AA) |
| `dangerSoft` | `#FEECEC` | Latar soft wash pesan kesalahan dan peringatan darurat | Latar Lembut Bahaya |
| `dangerInk` | `#A31D1D` | Teks pesan bahaya di atas latar `dangerSoft` | `6.70:1` pada `#FEECEC` (Lulus AA) |
| `ring` | `#0B7864` | Indikator cincin fokus aksesibilitas keyboard formulir | `5.41:1` pada `#FFFFFF` |

---

## 3. Tipografi

Sistem tipografi memadukan kehangatan ramah dari keluarga font sans geometris yang terbaca jernih di layar kecil hingga monitor desktop.

### A. Keluarga Font Resmi
- **Display & Judul Hero**: Menggunakan font web `Nunito` (bobot 700 Bold, 800 ExtraBold, 900 Black). Fallback native mobile: `PlusJakartaSans_700Bold`. Karakteristik: sudut melengkung ramah, `letter-spacing: -0.02em`, `line-height: 1.18-1.2`.
- **Body & Teks Antarmuka (UI)**: Menggunakan font web `Nunito Sans` (bobot 500 Medium, 600 SemiBold, 700 Bold, 800 ExtraBold). Fallback native mobile: `PlusJakartaSans_500Medium` dan `PlusJakartaSans_600SemiBold`.
- **Label Navigasi & Tombol CTA**: Teks huruf kapital (uppercase) ukuran `14px-15px` berbobot tebal (Bold/ExtraBold) dengan `letter-spacing: 0.053em` untuk ketegasan keterbacaan stiker.
- **Angka Finansial, Skor, dan Jam**: Wajib menyertakan properti `fontVariant: ["tabular-nums"]` (CSS `font-variant-numeric: tabular-nums`) agar seluruh deretan digit sejajar sempurna saat ditumpuk atau dibandingkan.

### B. Skala Teks & Baris (Text Scale)
- `displayHero`: `36px-48px` (desktop hingga `56px-64px`), bobot 800/900, `line-height: 1.18`.
- `titleLg`: `24px-28px`, bobot 700/800, `line-height: 1.2`.
- `titleMd`: `20px-22px`, bobot 700, `line-height: 1.25`.
- `titleSm`: `16px-18px`, bobot 600/700, `line-height: 1.3`.
- `body`: `15px-16px`, bobot 500/600, `line-height: 1.5`.
- `caption`: `13px-14px`, bobot 500/600, `line-height: 1.4`.
- `badgeLabel`: `12px-13px`, bobot 700, huruf kapital, `letter-spacing: 0.05em`.

---

## 4. Geometri, Elevasi, dan Sistem Gerak

### A. Radius Sudut (Border Radius)
- `sm: 8px`: Lencana status (Badge), tag metadata kecil, batang sparkline mini.
- `md/lg: 12px`: Tombol kontrol, kolom input formulir, segmented pill switcher, item baris navigasi rail.
- `xl: 16px`: Kartu konten standar (Flat Sticker Cards), kartu ringkasan metrik.
- `xxl: 20px`: Modul bento besar, kartu aksi utama (Deep Navy Action Card), modal dialog, floating bottom dock.
- `full: 9999px`: Pill tag status, avatar profil, tombol bulat utilitas.

### B. Garis Tepi & Taktil Bibir Bawah (Solid Border & Bottom Lip)
- **Tanpa Drop Shadow Buram**: Seluruh bayangan kabur (diffuse blur) dihilangkan demi estetika kertas bersih.
- **Border Solid Stiker Kontrol**: Border solid 2px (`borderWidth: 2`, warna `#858E8B` untuk netral atau `#096857` untuk teal).
- **Tactile Bottom Lip**: Kontrol interaktif utama (tombol CTA, floating dock, kartu klikable) dilengkapi bibir bawah setebal 4px (`borderBottomWidth: 4`).
- **Efek Tekan (Pressed State)**: Saat ditekan, tombol bergeser turun vertikal 2px (`transform: [{ translateY: 2 }]`) dengan pengurangan ketebalan bibir bawah menjadi 2px (`borderBottomWidth: 2`), menciptakan sensasi fisik menekan tombol stiker mainan.

### C. Sistem Gerak Terkendali (Restrained Motion)
- **Umpan Balik Taktil**: Penekanan tombol menggunakan transisi instan tanpa jeda visual (`scale: 0.98`, `translateY: 2`).
- **Pengungkapan Halus (Subtle Reveal)**: Perpindahan modul atau tampilan baru masuk dengan transisi opasitas dan pergeseran vertikal maksimal 8px (`opacity: 0 -> 1`, `translateY: 8px -> 0px`) berdurasi 180-220ms.
- **Bebas Animasi Loop**: Menghindari elemen berputar atau memantul terus-menerus yang mengalihkan konsentrasi pengguna.

---

## 5. Komponen Kunci Classroom Paper + Sticker

1. **Primary CTA (Classroom Teal Button)**
   - Latar Classroom Teal (`#0B7864`), border solid 2px dan bottom lip 4px Teal Deep (`#096857`).
   - Teks warna Paper White (`#FFFFFF`) huruf kapital tebal berjarak huruf lega.
   - Status ditekan: bergeser turun 2px dengan warna Teal Deep.
2. **Outlined Secondary CTA (Warm Tangerine Button)**
   - Latar Paper White (`#FFFFFF`) atau Tangerine Soft (`#FFF0E8`), border solid 2px dan bottom lip 4px Tangerine Ink (`#B94812`).
   - Teks warna Tangerine Ink (`#B94812`) huruf kapital tebal.
3. **White Paper Left Rail (Desktop & Tablet)**
   - Latar Paper White (`#FFFFFF`), border samping solid 2px Card Structural Border (`#D6DFDC`).
   - Lebar 72px (mode ringkas) atau 232px (mode luas).
   - Bagian atas memuat badge inisial "NS" berlatar Classroom Teal dengan teks putih.
   - Item menu aktif menggunakan latar Mist Teal (`#D8F5EE`), border Classroom Teal (`#0B7864`), dan ikon Classroom Teal.
4. **Mobile Floating White Paper Sticker Dock**
   - Latar Paper White (`#FFFFFF`), border solid 2px (`#858E8B`), bottom lip 4px (`#858E8B`), radius sudut 20px.
   - Mengambang di atas batas bawah layar dengan jarak aman area sentuh.
   - Menampilkan ikon bergaris tebal dengan penanda aktif titik atau pill Mist Teal.
5. **Flat Sticker Cards**
   - Kartu datar berlatar Paper White (`#FFFFFF`) atau palet soft wash (`#D8F5EE`, `#FFF0E8`, `#EBF2FA`).
   - Border solid 2px Card Structural Border (`#D6DFDC`) dengan radius 16px.
   - Menampilkan metrik tebal tabular, label arang gelap, dan kotak ikon bergaris tebal (`stroke-width: 2.4`).
6. **Deep Navy Action Card**
   - Modul aksi kontras tinggi berlatar Deep Navy (`#12263A`) dengan border solid 2px Deep Navy dan radius 20px.
   - Teks judul putih tajam (`15.4:1`), deskripsi sejuk, serta tombol aksi pill berlatar Mist Teal (`#D8F5EE`) dengan teks Classroom Teal tebal.
7. **Full-Bleed Teal Footer Band**
   - Bagian penutup bawah situs landing atau lembar panduan berlatar penuh Teal Deep (`#096857`).
   - Teks keterangan putih bersih dipadukan dengan tautan navigasi berlatar Mist Teal (`#D8F5EE`) kontras tinggi (`5.82:1`).

---

## 6. Guardrail Teknis React Native Web

Untuk memastikan rendering responsif yang mulus pada peramban web desktop, tablet, dan ponsel native:

1. **PastelStatCard pada React Native Web**
   - Wajib menghilangkan properti `flexShrink: 0` pada elemen pembungkus (wrapper).
   - Wajib menyertakan properti `minWidth: 0` dan `overflow: "hidden"` pada kontainer kartu agar teks panjang tidak meluap keluar atau mematahkan grid flexbox pada Safari dan Chromium.
2. **StaffDashboardScreen pada Tablet & Desktop**
   - Area kontainer utama wajib meregang penuh (`alignSelf: "stretch"`, `flex: 1`).
   - Dilarang menyematkan tinggi statis (fixed height seperti `height: 800`) yang menyebabkan bilah gulir ganda (double scrollbar) atau pemotongan konten pada layar vertikal pendek.
3. **Target Sentuh & Aksesibilitas Formulir**
   - Seluruh input dan tombol mempertahankan area interaktif minimal 44pt x 44pt (`minHeight: 44`, `minWidth: 44`).
   - Garis batas input formulir menggunakan `stickerBorder` (`#858E8B`) dengan rasio kontras `3.37:1` pada kanvas putih, memenuhi regulasi WCAG 1.4.11 untuk kontrol interaktif.
   - Cincin fokus keyboard menggunakan Classroom Teal (`#0B7864`) dengan ketebalan 2px dan jarak offset 2px.

---

## 7. Format Penulisan & Bahasa Indonesia

1. **Bebas Karakter Em Dash**
   Seluruh dokumentasi dan teks antarmuka dilarang menggunakan karakter em dash. Gunakan tanda titik dua, koma, tanda kurung, atau struktur kalimat langsung Bahasa Indonesia yang lugas.
2. **Pola Salinan Antarmuka Baku**
   - Sapaan hangat personal: "Selamat pagi, Ibu Siti"
   - Tindakan spesifik lugas: "Konfirmasi Kehadiran", "Unduh Laporan", "Kirim Pengumuman", "Buka Kalender"
   - Format mata uang: `Rp 250.000` dengan font angka tabular.
   - Format penanggalan Indonesia: `Senin, 30 November 2026`.
