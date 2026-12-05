# NeoSchola: Panduan Desain & Sistem Token UI/UX

Panduan desain visual, interaksi, dan sistem token untuk aplikasi mobile dan web NeoSchola berbasis **NeoSchola Pastel Bento + Obsidian Frame** dengan mempertahankan disiplin komponen **ui.shadcn.com (Zinc Base / New York Style)**.

## Deklarasi antislop 4.0.0

```yaml
antislop: 4.0.0
dials:
  app:
    ENERGY: calm       # 1 - ketenangan kerja harian mobile/web portal
    RHYTHM: breathing  # 2 - konsisten dengan ruang napas
    MOTION: restrained-tactile # 1-2 - opacity + translateY <= 8px & mikro-interaksi taktil berbasis aksi (ui-moments), tanpa idle loop, tunduk useReducedMotion()
  landing:
    ENERGY: balanced   # 2 - portal simulasi interaktif di atas lipatan
    RHYTHM: varied     # 3 - variasi komposisi tiap seksi sesuai konten
    MOTION: balanced   # 2 - fisika pegas taktil berbasis aksi (ui-moments), tunduk prefers-reduced-motion
```

> **Keputusan Desain**: Breakpoint multi-state `640px`, `768px`, `820px`, `860px`, `920px`, & `1040px`, sistem permukaan 3-lapis Desktop (`warmCanvas #F7F7F5` -> `warmTray #EFEFEB` -> `surface #FFFFFF` dengan whisper shadow; mobile tetap `#FFFFFF`), magnetic scroll halus antar-seksi berbasis RAF quintic ease-out yang langsung berhenti pada input pengguna (tanpa CSS `scroll-snap-type` kaku & tanpa mencegat wheel aktif, nonaktif di `prefers-reduced-motion: reduce`), animasi masuk aplikasi opacity + translateY <= 8px tanpa zoom scale serentak, landing page memakai primitif mikro-interaksi taktil (`springValue`, `rubberBand`, `bindDrag` adaptasi MIT `guanmo-ai/ui-moments`) yang seluruhnya mendukung keyboard & nonaktif saat `prefers-reduced-motion: reduce`, rail tab terang memakai `#E8E8E3` di app dan `warmTray #EFEFEB` di landing, border kontrol interaktif `#76767E` (`3.91:1` pada `#EFEFEB`, `4.20:1` pada `#F7F7F5`, `4.50:1` pada `#FFFFFF`) terpisah dari hairline `#E4E4E7`, focus ring `#3B82F6` lintas permukaan terang & Obsidian.

## 1. Prinsip Desain

1. **NeoSchola Pastel Bento + Obsidian Frame**
   Antarmuka memadukan bingkai Obsidian gelap yang kokoh dan berwibawa dengan kartu pastel lembut tanpa garis batas (borderless) di atas kanvas putih murni. Pendekatan ini menghadirkan pengalaman visual yang hangat, modern, elegan, dan menyenangkan bagi orang tua murid serta staf sekolah.
2. **Shell Responsif Adaptif (Breakpoint 768px)**
   - Layar Lebar / Tablet (lebar >= 768px): Dark Obsidian Left Rail (#141416) dengan lebar 72px (dapat diperluas ke 232px) yang memuat logo badge krem (#FAF3DF), daftar ikon navigasi vertikal di tengah, dan tombol keluar di bagian bawah, dipadukan dengan sistem permukaan 3-lapis Desktop: `warmCanvas` (`#F7F7F5`) -> `warmTray` (`#EFEFEB`) -> kartu `surface` (`#FFFFFF`) dengan whisper shadow.
   - Layar Ponsel (lebar < 768px): Kanvas putih (#FFFFFF) penuh dengan Floating Dark Bottom Dock (#141416) melayang setinggi 64pt ber-radius 24pt yang memuat hingga 5 ikon navigasi utama dan indikator aktif Ice Blue.
3. **Kartu Bento Pastel Tanpa Garis Batas (Borderless Bento)**
   Menghindari garis batas yang kaku dan bayangan berat yang kotor. Kartu informasi menggunakan warna pastel lembut dengan radius 20 sampai 24pt (radius.xl dan radius.xxl) yang tersusun rapi dalam grid bento modular.
4. **Ruang Napas Lega dan Tata Letak Terstruktur**
   Setiap modul informasi memiliki jarak yang terukur sehingga informasi utama (seperti kehadiran, jadwal, pengumuman, dan tagihan) dapat dipindai secara intuitif tanpa menimbulkan kelelahan mata.
5. **Aksesibilitas dan Keterbacaan Utama**
   - Semua target sentuh (tap target) memiliki ukuran minimal 44pt x 44pt (minHeight: 44).
   - Seluruh pasangan warna teks dan latar belakang lulus uji rasio kontras WCAG 2.1 AA (minimal 4.5:1).
   - Angka keuangan, jam, dan persentase selalu menggunakan font angka bertabuler (tabular-nums).
6. **Bahasa Indonesia Alami dan Ramah**
   Seluruh salinan antarmuka menggunakan Bahasa Indonesia baku yang santun, hangat, komunikatif, dan bebas dari istilah teknis yang membingungkan.

---

## 2. Token Warna & Palet Pastel Bento

### A. Palet Obsidian Frame & Surface

| Token | Nilai Hex | Fungsi / Penggunaan | Rasio Kontras |
|---|---|---|---|
| `obsidian` | `#141416` | Bingkai rail navigasi samping dan floating bottom dock | Dasar Gelap |
| `obsidianHover` | `#27272A` | Highlight status aktif atau ditekan pada bilah navigasi gelap | Nyaman |
| `obsidianBorder` | `#2E2E32` | Garis aksen geometris pada kartu aksi gelap | Aksen Halus |
| `obsidianActiveBorder` | `#63636B` | Garis aksen status terpilih/aktif pada kontur permukaan gelap | 3.1:1 terhadap `#141416` |
| `obsidianMuted` | `#A1A1AA` | Ikon tidak aktif dan teks keterangan di atas bingkai obsidian | 7.2:1 terhadap `#141416` |
| `obsidianForeground` | `#FAFAFA` | Teks utama, judul, dan ikon aktif di atas bingkai obsidian | 17.6:1 terhadap `#141416` |
| `creamBadge` | `#FAF3DF` | Latar badge logo inisial sekolah pada rail samping | Kontras Tinggi |
| `surface` | `#FFFFFF` | Kanvas utama mobile serta permukaan kartu dalam putih | Dasar Putih |
| `warmCanvas` | `#F7F7F5` | Lapisan 1 Desktop: kanvas warm off-white di balik kartu dan tray | Hangat Tenang |
| `warmTray` | `#EFEFEB` | Lapisan 2 Desktop: kontainer tray lembut pengelompok kartu putih | Kontras Lapisan |
| `warmTrayBorder` | `#E5E5E0` | Garis batas halus kontainer `warmTray` | Hairline Hangat |
| `pillSurface` | `#F4F4F5` | Latar tombol bundar utilitas, switcher, dan badge netral | Netral Lembut |

### B. Palet Kartu Pastel Bento (Borderless, Radius 20-24pt)

| Token | Nilai Hex | Fungsi / Penggunaan | Rasio Kontras |
|---|---|---|---|
| `iceBlue` | `#EAF3FE` | Latar kartu ringkasan kehadiran dan kartu grafik tren | Pastel Sejuk |
| `iceBlueText` | `#1D4ED8` | Teks aksen dan persentase tren pada kartu Ice Blue | 6.3:1 terhadap `#EAF3FE` |
| `iceBlueCta` | `#D6E8FF` | Latar tombol aksi pill pada kartu obsidian | 15.8:1 dengan teks `#09090B` |
| `iceBlueBar` | `#3B82F6` | Batang grafik data pada sparkline MiniTrendChart (lulus kontras grafik >= 3:1) | 3.28:1 terhadap `#EAF3FE` |
| `iceBlueActive` | `#1D4ED8` | Batang data aktif dan titik fokus tren terakhir | 5.98:1 terhadap `#EAF3FE` |
| `lavender` | `#EDE7FA` | Latar kartu modul akademik, tugas, dan nilai | Pastel Lembut |
| `lavenderText` | `#5B21B6` | Teks keterangan dan sorotan tren pada kartu Lavender | 8.5:1 terhadap `#EDE7FA` |
| `mint` | `#E2F5E9` | Latar kartu status kehadiran prima dan pembayaran lunas | Pastel Segar |
| `mintText` | `#166534` | Teks status sukses dan persentase kehadiran tepat waktu | 5.9:1 terhadap `#E2F5E9` |
| `butter` | `#FCF4DC` | Latar kartu pengingat tagihan dan perizinan pending | Pastel Hangat |
| `butterText` | `#92400E` | Teks peringatan dan catatan penting pada kartu Butter | 6.6:1 terhadap `#FCF4DC` |
| `pastelMutedText` | `#3F3F46` | Teks label keterangan umum di atas semua kartu pastel | >= 8.5:1 di seluruh pastel |

### C. Token Semantik shadcn/ui (Zinc Base)

| Token | Nilai Hex | Fungsi / Penggunaan | Rasio Kontras |
|---|---|---|---|
| `background` | `#FFFFFF` | Latar belakang dasar permukaan kartu dan modal | Dasar |
| `canvas` | `#FFFFFF` | Latar kanvas layar aplikasi (diselaraskan ke putih murni) | Dasar |
| `foreground` | `#09090B` | Teks utama, judul, dan angka hero (Zinc-950) | 19.8:1 terhadap `#FFFFFF` |
| `card` | `#FFFFFF` | Permukaan kartu standar | Kontras Tinggi |
| `cardForeground` | `#09090B` | Teks utama kartu | 19.8:1 terhadap `#FFFFFF` |
| `primary` | `#18181B` | Tombol utama, tab aktif, seleksi penting (Zinc-900) | 17.7:1 terhadap `#FFFFFF` |
| `primaryPressed` | `#27272A` | Tombol utama saat ditekan (Zinc-800) | 15.3:1 terhadap `#FFFFFF` |
| `primaryForeground` | `#FAFAFA` | Teks di atas tombol utama (Zinc-50) | 17.1:1 terhadap `#18181B` |
| `secondary` | `#F4F4F5` | Tombol alternatif dan latar chip (Zinc-100) | Netral |
| `secondaryPressed` | `#E4E4E7` | Tombol sekunder saat ditekan (Zinc-200) | Terlihat Nyata |
| `secondaryForeground` | `#18181B` | Teks di atas tombol sekunder | 15.8:1 terhadap `#F4F4F5` |
| `muted` | `#F4F4F5` | Latar elemen nonaktif atau selingan | Netral |
| `mutedForeground` | `#52525B` | Teks pendukung, timestamp, placeholder (Zinc-600) | 7.1:1 terhadap `#FFFFFF` |
| `destructive` | `#DC2626` | Tombol hapus dan penanda bahaya fatal (Red-600) | 4.6:1 terhadap `#FFFFFF` |
| `destructiveForeground` | `#FAFAFA` | Teks di atas tombol bahaya | 4.5:1 terhadap `#DC2626` |
| `border` | `#E4E4E7` | Garis batas komponen hairline dan pemisah | Presisi 1px |
| `input` | `#76767E` | Garis batas kontrol interaktif dan input formulir (WCAG 1.4.11) | `3.91:1` pada `#EFEFEB`, `4.20:1` pada `#F7F7F5`, `4.50:1` pada `#FFFFFF` |
| `ring` | `#3B82F6` | Indikator fokus interaksi formulir & keyboard lintas latar | 3.68:1 (`#FFFFFF`), 5.00:1 (`#141416`) |

---

## 3. Geometri, Elevasi, Tipografi, dan Tata Letak

### Radius Sudut & Hierarki Bentuk Konsentris (`shapes` & `surfaces`)
Aturan konsentris (`Outer Radius = Inner Radius + Padding`) wajib dipakai di seluruh menu, kartu, dan pop-up card melalui token `shapes` & `surfaces` di `apps/mobile/src/theme/tokens.ts` (dilarang memakai angka `borderRadius` hardcoded di luar skala):

| Layer / Komponen | Token `shapes` | Nilai | Permukaan, Border & Elevasi |
|---|---|---|---|
| **Pop-up Card / ModalSheet / Drawer / Floating Dock** | `shapes.popup` | `24pt` (`radius.xxl`) | `#FFFFFF` (`surfaces.popupCard`), border `1px #E4E4E7`, `shadows.popup`, scrim `rgba(9,9,11,0.45)`, padding header/body `20pt`, tombol tutup bundar `44x44pt` (`pillSurface`) |
| **Bento Hero / Chart / Dark Action Card** | `shapes.bentoHero` | `24pt` (`radius.xxl`) | Borderless pastel / Obsidian `#141416`, padding `24pt` |
| **Kartu Konten & List Item Card** (`Card`, `PastelStatCard`, kartu izin/tagihan) | `shapes.card` | `20pt` (`radius.xl`) | `#FFFFFF` (`surfaces.contentCard`), border `1px #E4E4E7`, jarak antar kartu `layout.cardGap` (`16pt`), padding `20pt` |
| **Container Menu / Segmented Rail** (`Tabs`, tray menu, popover) | `shapes.menuContainer` | `12pt` (`radius.lg`) | `warmTray` / `#E8E8E3`, padding `4pt` |
| **Item Aktif di dalam Menu Rail** (konsentris `12 - 4`) | `shapes.menuItem` | `8pt` (`radius.md`) | `#FFFFFF` dengan `shadows.xs`, teks `#09090B` |
| **Elemen Dalam Kartu** (`Input`, `Alert`, sub-box, kotak ikon `40x40`) | `shapes.inset` / `shapes.input` | `12pt` (`radius.lg`) | Konsentris terhadap kartu `20pt` (`20 - 8`), border input `#76767E` |
| **Kontrol Aksi Pill** (`Button` pill, chip filter, `ChildSwitcher`, tombol tutup) | `shapes.control` | `9999pt` (`radius.full`) | Tap target `>= 44pt`, transisi `SpringPressable` |
| **Badge / Sparkline Bar** | `shapes.badge` | `6pt` (`radius.sm`) | Warna semantik kontras AA `>= 4.5:1` |
| **Indikator Mikro / Progress Bar** | `shapes.micro` | `4pt` (`radius.xs`) | Track & indikator tipis tanpa border |

### Elevasi Halus (Whisper Shadow)
- **None**: Tanpa bayangan untuk kartu pastel borderless dan bingkai obsidian datar.
- **XS (Whisper Shadow)**:
  - iOS: `shadowColor: "#09090B"`, `shadowOffset: { width: 0, height: 1 }`, `shadowOpacity: 0.04`, `shadowRadius: 2`
  - Android: `elevation: 1`
  - Web: `boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04)"`
- **SM (Card & Sheet Shadow)**:
  - iOS: `shadowColor: "#09090B"`, `shadowOffset: { width: 0, height: 1 }`, `shadowOpacity: 0.06`, `shadowRadius: 3`
  - Android: `elevation: 2`
  - Web: `boxShadow: "0 1px 3px rgba(9, 9, 11, 0.06)"`
- **Card (Desktop Whisper Shadow di atas `warmCanvas` / `warmTray`)**:
  - iOS: `shadowColor: "#14141E"`, `shadowOffset: { width: 0, height: 2 }`, `shadowOpacity: 0.05`, `shadowRadius: 8`
  - Android: `elevation: 2`
  - Web: `boxShadow: "0 1px 2px rgba(20, 20, 30, 0.05), 0 4px 12px rgba(20, 20, 30, 0.04)"`
  - Border halus kartu desktop: `rgba(20, 20, 30, 0.06)` (kartu tetap `#FFFFFF`).

### Tipografi Plus Jakarta Sans
Seluruh antarmuka menggunakan keluarga font resmi **Plus Jakarta Sans** untuk kenyamanan membaca:
- `typography.family.regular`: `PlusJakartaSans_400Regular` (bobot 400 untuk teks isi dan label sekunder).
- `typography.family.medium`: `PlusJakartaSans_500Medium` (bobot 500 untuk label tombol dan deskripsi).
- `typography.family.semibold`: `PlusJakartaSans_600SemiBold` (bobot 600 untuk judul kartu, tab aktif, dan teks sorotan).
- `typography.family.bold`: `PlusJakartaSans_700Bold` (bobot 700 untuk angka metrik, judul layar, dan headline aksi).

Tinggi baris (line height) disempurnakan agar lebih lega dan nyaman di mata:
- `xs: 18pt`, `sm: 21pt`, `base: 24pt`, `lg: 27pt`, `xl: 29pt`, `xxl: 33pt`, `xxxl: 40pt`.

Heading dan Angka Tabular:
- Nilai hero statistik bento: `fontSize: 28pt`, `fontFamily: typography.family.bold`, `fontVariant: ["tabular-nums"]`.
- Judul layar utilitas atas: `fontSize: 24pt`, `fontFamily: typography.family.bold`, `letterSpacing: -0.5`.
- Judul kartu aksi: `fontSize: 20pt`, `fontFamily: typography.family.bold`, `letterSpacing: -0.3`.
- Nilai kartu statistik: `fontSize: 18pt`, `fontFamily: typography.family.bold`, `fontVariant: ["tabular-nums"]`.
- Judul seksi dan kartu standar: `fontSize: 16pt` atau `18pt`, `fontFamily: typography.family.semibold`.
- Angka Finansial, Skor, dan Jam: Wajib menyertakan `fontVariant: ["tabular-nums"]` agar seluruh digit angka sejajar vertikal saat dibandingkan.

### Token Tata Letak dan Ruang Napas (Layout Tokens)
Untuk menjaga konsistensi jarak antar komponen di berbagai ukuran layar:
- `layout.mobilePaddingX`: `20pt` (jarak horizontal tepi layar ponsel).
- `layout.tabletPaddingX`: `32pt` (jarak horizontal tepi layar tablet).
- `layout.tabletPaddingY`: `24pt` (jarak vertikal tepi kanvas tablet).
- `layout.sectionGap`: `24pt` (jarak antar seksi konten).
- `layout.bentoGap`: `18pt` (jarak antar modul bento).
- `layout.cardPadding`: `20pt` (ruang dalam kartu standar).
- `layout.heroPadding`: `24pt` (ruang dalam kartu hero dan aksi utama).
- `layout.scrollBottomPad`: `48pt` (ruang napas bawah scroll agar tidak tertutup dock).

### Transisi dan Gerak Halus (Motion System)
- **SpringPressable**: Feedback sentuhan responsif dengan animasi pegas alami (`scale: 1 -> 0.975 -> 1`) dan opasitas `0.94` saat disentuh, tanpa jeda visual.
- **FadeSlideView**: Transisi perpindahan halaman dan modul dengan kombinasi fade (`opacity: 0.2 -> 1`) dan slide halus vertikal (`translateY: 8 -> 0`) berdurasi `220ms` menggunakan kurva `Easing.out(Easing.cubic)`.
- **Navigasi Layar**: Stack navigasi berpindah dengan animasi `fade` `220ms`, sementara layar detail seperti notifikasi, pengumuman, dan obrolan menggunakan transisi geser dari kanan (`slide_from_right`).
- **Primitif Interaksi Taktil (`apps/mobile/src/components/ui/interactions.tsx`, adaptasi MIT `guanmo-ai/ui-moments`)**:
  - `HoldToConfirmButton`: konfirmasi tahan `800ms` dengan progress fill untuk aksi massal berisiko (mis. *"Tandai Semua Hadir"*), lengkap dengan fallback keyboard `Enter`/`Space`.
  - `SwipeToConfirm`: geser horizontal dengan *rubber-band* `PanResponder` untuk pengesahan finansial SPP, lengkap dengan fallback keyboard & `reducedMotion`.
  - `MorphingCopyButton`: tombol salin yang bermorfosis ke ikon centang `"Tersalin"` lalu kembali otomatis.
  - `ShakeView`: getaran horizontal teredam saat validasi/login gagal.
  - `StepTrack`: pelacak status 3 tahap (`Diajukan -> Ditinjau -> Disetujui/Ditolak`) dengan spring fill.
  - `AckConfirmButton`: konfirmasi baca pengumuman resmi yang bermorfosis ke status `mint` terkonfirmasi.
  - Upgrade `MiniTrendChart` (pointer/touch scrub antar batang) & `TopUtilityBar` (ayunan lonceng 1-kali saat `unreadCount` bertambah). Seluruh gerak berhenti total saat `useReducedMotion()` aktif.

---

## 4. Katalog Komponen Bento Baru

1. **ResponsiveShell**
   - Rangka aplikasi adaptif yang berpindah mulus berdasarkan lebar layar (`useWindowDimensions()`).
   - Mode Tablet (lebar >= 768px): Dark Obsidian Left Rail (#141416) selebar 72px dengan padding vertikal 20pt, logo badge krem "NS" di atas, deretan ikon navigasi vertikal di tengah dengan pill sorotan saat aktif, serta tombol keluar akun di bagian bawah. Area konten desktop menggunakan sistem permukaan 3-lapis (`warmCanvas #F7F7F5` -> `warmTray #EFEFEB` -> `surface #FFFFFF` dengan whisper shadow) dilengkapi transisi halus `FadeSlideView` saat berpindah navigasi.
   - Mode Ponsel (lebar < 768px): Kanvas konten putih penuh (#FFFFFF) dengan Floating Dark Bottom Dock (#141416) setinggi 64pt ber-radius 24pt, margin horizontal 20pt, margin bawah 14pt (atau 22pt di iOS), serta padding horizontal 12pt yang menampilkan hingga 5 ikon navigasi dan indikator titik aktif Ice Blue.
2. **TopUtilityBar**
   - Bilah utilitas atas layar yang bersih dan ringkas.
   - Menggunakan padding responsif: padding horizontal 32pt di tablet dan 20pt di ponsel, padding atas 24pt di tablet dan 16pt di ponsel, padding bawah 14pt, dan gap 12pt.
   - Sisi kiri: Judul tebal 24pt dengan letter-spacing -0.5, subjudul opsional, serta slot aksi kiri (misalnya tombol kembali).
   - Sisi kanan: Tombol bundar 44x44pt warna Pill Surface dengan `SpringPressable` untuk notifikasi (dilengkapi dot merah penanda pesan baru) dan pengumuman, serta Profile Pill dengan avatar ringkas dan nama depan pengguna.
3. **PastelStatCard**
   - Kartu metrik bento borderless dengan radius 20pt, padding 20pt, minHeight 168pt, dan struktur fleksibel seimbang (`flex: 1`, `alignSelf: stretch`, `justifyContent: space-between`).
   - Pilihan nuansa pastel: `iceBlue`, `lavender`, `mint`, dan `butter`.
   - Menampilkan angka nilai besar 18pt tebal tabular, label keterangan abu-abu gelap (#3F3F46), kotak ikon putih 36x36pt di sudut kiri bawah, serta persentase atau teks tren dengan warna kontras AA di sisi kanan. Menggunakan `SpringPressable` saat dapat ditekan.
4. **MiniTrendChart**
   - Kartu tren interaktif bernuansa Soft Ice Blue (#EAF3FE) ber-radius 24pt dengan padding 24pt, minHeight 232pt, dan penataan seimbang (`justifyContent: space-between`).
   - Menampilkan angka metrik utama 28pt tebal tabular, keterangan subjudul, serta lencana callout obsidian di sudut kanan atas.
   - Grafik batang sparkline murni dibangun menggunakan React Native View setinggi 76pt dengan batang selebar 18pt dan radius 6pt warna Ice Blue Bar dan aksen khusus pada batang data terakhir.
   - Baris pengalih periode waktu (Period Switcher) di bagian bawah dengan target sentuh aman minimal 44pt menggunakan `SpringPressable`.
5. **DarkActionCard**
   - Kartu aksi utama bernuansa Obsidian gelap (#141416) dengan radius 24pt, padding 24pt, minHeight 220pt, dan `justifyContent: space-between`.
   - Dihiasi dua garis aksen geometris halus di sudut kanan bawah tanpa menghalangi interaksi sentuh.
   - Memuat tag label opsi di atas judul, judul tebal putih 20pt, paragraf deskripsi yang jelas, serta tombol pill Ice Blue CTA `SpringPressable` yang mudah ditekan.
6. **DarkIconRow**
   - Baris daftar informasi dan transaksi dengan tinggi minimal 64pt, padding vertikal 12pt, dan padding horizontal 4pt menggunakan `SpringPressable`.
   - Bagian kiri memuat kotak ikon gelap 40x40pt ber-radius 12pt dengan ikon putih.
   - Bagian tengah memuat judul dan subjudul yang fleksibel terpotong rapi.
   - Bagian kanan memuat teks angka utama tabular serta label status semantik dengan rasio kontras warna yang aman.

---

## 5. Primitif Komponen shadcn/ui yang Dipertahankan

1. **Button**: Varian `default`, `secondary`, `outline`, `ghost`, `destructive`, `link`. Tap target minimal 44pt.
2. **Card**: Pembungkus kartu berstruktur (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`).
3. **Badge**: Lencana status semantik (`default`, `secondary`, `outline`, `destructive`, `success`, `warning`, `info`, `neutral`).
4. **Input dan Label**: Formulir dengan border 1px, tap target 44pt, serta indikator fokus yang tegas.
5. **Tabs**: Pengalih segmen bergaya segmented pill rail (`#E8E8E3`, `radius.lg`, padding `4`) dengan thumb aktif `#FFFFFF` (`radius.md`) berbayang halus tanpa border keras; teks tidak aktif `#52525B` (>= 4.5:1 di `#E8E8E3`) dan teks aktif `#09090B`.
6. **Alert**: Kotak informasi peringatan dan pengumuman kontekstual.
7. **Avatar**: Inisial pengguna berlatar netral dengan ukuran `sm`, `md`, `lg`.
8. **Separator**: Garis pemisah hairline 1px untuk membatasi item tanpa menambah tumpukan kartu.
9. **Sheet (ModalSheet)**: Lembar dialog interaktif dari bawah dengan latar belakang redup.
10. **Skeleton**: Wadah animasi pemuatan data yang ringan dan halus.
11. **ChildSwitcher**: Pengalih anak asuh yang ramah sentuhan.
12. **StateView**: Tampilan status kosong (empty), sedang memuat (loading), atau gagal koneksi (error).

---

## 6. Aturan Aksesibilitas dan Anti-Clutter

1. **Larangan Penumpukan Kartu (No Card Nesting)**
   Tidak menempatkan kartu di dalam kartu pastel lainnya. Gunakan pembagian grid bento horizontal atau vertikal yang sejajar, atau manfaatkan `Separator` dan `DarkIconRow` untuk daftar item.
2. **Jaminan Target Sentuh Aman (Minimum 44pt)**
   Setiap elemen interaktif (tombol, tab, pemilih periode, deretan navigasi) wajib memiliki dimensi fisik atau area sentuh efektif minimal 44pt x 44pt (menggunakan `minHeight: 44`, `minWidth: 44`, atau `hitSlop`).
3. **Kepatuhan Kontras Warna WCAG 2.1 AA**
   Seluruh teks di atas kanvas putih, kartu pastel, maupun bingkai obsidian gelap wajib memiliki rasio kontras minimal 4.5:1. Tidak ada warna abu-abu pudar yang sulit dibaca.
4. **Bahasa Indonesia Baku dan Natural**
   - Salam personal: "Selamat pagi, Ibu Siti"
   - Tindakan spesifik: "Lihat Rincian", "Ajukan Izin", "Unduh Tagihan", "Konfirmasi Kehadiran"
   - Format mata uang: `Rp 250.000` dengan font angka tabular
   - Format tanggal Indonesia: `Senin, 24 November 2026`
