/**
 * Bahasa Indonesia — bagian komponen bersama (bento, lampiran, rapor,
 * interaksi) dan modul non-React (api, push, excel).
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const sharedId = {
  // Status layar bersama
  "state.loading": "Menyiapkan ringkasan...",
  "state.emptyTitle": "Belum ada catatan untuk ditampilkan",
  "state.emptyBody":
    "Tarik ke bawah untuk memuat ulang atau periksa filter aktif.",
  "state.errorTitle": "Terjadi Kendala",
  "state.errorBody":
    "Gagal memuat data. Periksa koneksi internet Anda dan coba lagi.",
  "state.retry": "Coba Lagi",

  // API client
  "api.sessionExpired": "Sesi Anda telah berakhir. Silakan masuk kembali.",
  "api.network": "Gagal terhubung ke server sekolah. Periksa koneksi internet Anda.",
  "api.upload": "Gagal mengunggah berkas ke server. Periksa koneksi internet Anda.",
  "api.invalidData": "Data yang dikirim tidak valid. Mohon periksa kembali formulir Anda.",
  "api.forbidden": "Anda tidak memiliki hak akses untuk melakukan tindakan ini.",
  "api.notFound": "Data yang diminta tidak ditemukan di sistem sekolah.",
  "api.generic": "Terjadi kesalahan pada sistem. Silakan coba lagi.",
  "api.loadAttachment": "Gagal memuat lampiran dari server sekolah.",
  "api.serverBusy":
    "Server sekolah sedang mengalami kendala. Silakan coba beberapa saat lagi.",
  "api.invalidAttachmentPath": "Path lampiran internal tidak valid.",

  // Notifikasi push
  "push.unsupported":
    "Browser ini belum mendukung notifikasi push. Di iPhone, tambahkan NeoSchola ke Layar Utama terlebih dahulu.",
  "push.noServer": "Notifikasi push belum tersedia di server.",
  "push.notGranted": "Izin notifikasi belum diberikan.",
  "push.disableFailed": "Tidak dapat menonaktifkan notifikasi pada perangkat ini.",

  // Berkas Excel
  "excel.webOnlyDownload":
    "Unduh file Excel saat ini tersedia melalui versi browser (Web/PWA).",
  "excel.webOnlyUpload":
    "Unggah file Excel (.xlsx) saat ini tersedia melalui versi browser (Web/PWA).",
  "excel.tooLarge":
    "Ukuran file maksimal 5 MB. Perkecil file Excel Anda lalu coba kembali.",
  "excel.readFailed": "Gagal membaca isi file Excel.",
  "excel.browserReadFailed": "File Excel gagal dibaca oleh browser.",

  // Berkas lampiran
  "attach.webOnly":
    "Unggah berkas foto atau PDF langsung saat ini tersedia melalui versi browser (Web/PWA). Anda tetap dapat memasukkan tautan URL http(s)://.",
  "attach.tooLarge":
    "Ukuran berkas melebihi 5 MB. Perkecil atau kompres berkas sebelum mengunggah.",
  "attach.badFormat":
    "Format berkas tidak didukung. Gunakan foto JPG, PNG, WebP, atau PDF.",

  // Pratinjau lampiran
  "viewer.title": "Pratinjau Lampiran",
  "viewer.webOnly":
    "Pratinjau berkas terautentikasi tersedia di versi browser (Web/PWA).",
  "viewer.loadFailed": "Gagal memuat berkas lampiran.",
  "viewer.openFailed": "Tautan lampiran tidak dapat dibuka pada perangkat ini.",
  "viewer.loading": "Memuat berkas lampiran aman...",
  "viewer.errorTitle": "Gagal Membuka Lampiran",
  "viewer.external": "Tautan Eksternal",
  "viewer.openLink": "Buka Tautan Lampiran",
  "viewer.openLinkA11y": "Buka tautan lampiran eksternal",
  "viewer.fullSize": "Buka Ukuran Penuh",
  "viewer.pdfDoc": "Dokumen PDF terautentikasi",
  "viewer.openPdf": "Buka Dokumen PDF",
  "viewer.download": "Unduh Lampiran",
  "viewer.close": "Tutup",
  "viewer.closeA11y": "Tutup pratinjau lampiran",

  // Pemilih lampiran
  "picker.studentMissing": "Siswa belum dipilih.",
  "picker.uploadFailed": "Unggahan terputus atau gagal. Ketuk Coba Lagi.",
  "picker.uploading": "Mengunggah...",
  "picker.choose": "Pilih Foto / PDF",
  "picker.chooseA11y": "Pilih foto atau dokumen PDF untuk diunggah",
  "picker.camera": "Kamera",
  "picker.cameraA11y": "Ambil foto langsung dari kamera",
  "picker.uploadedSafe": "Berkas terunggah aman",
  "picker.encrypted": "Terenkripsi",
  "picker.savedOnServer": "Lampiran tersimpan di server sekolah",
  "picker.previewA11y": "Pratinjau berkas terunggah",
  "picker.view": "Lihat",
  "picker.removeA11y": "Hapus lampiran",
  "picker.retryUpload": "Coba Lagi Unggah",
  "picker.retryUploadA11y": "Coba ulang unggah berkas",
  "picker.urlToggleA11y": "Gunakan tautan URL eksternal sebagai alternatif",
  "picker.hideUrl": "Sembunyikan input tautan manual",
  "picker.showUrl": "Atau tempel tautan URL eksternal (opsional)",
  "picker.urlA11y": "Input tautan lampiran opsional",

  // Pratinjau rapor
  "report.sheetTitle": "Rapor Digital (PDF)",
  "report.schoolUnset": "[Nama sekolah belum diatur]",
  "report.semesterLabel": "Sem {semester} · {year}",
  "report.studentMeta": "{className} · NIS {nis}",
  "report.emptyTitle": "Nilai Rapor Belum Tersedia",
  "report.emptyBody":
    "Nilai mata pelajaran untuk periode ini belum tersedia. Silakan periksa kembali setelah nilai diinput oleh guru.",
  "report.colSubject": "Mapel",
  "report.colFinal": "Akhir",
  "report.predicate": "Predikat {predicate} ({label})",
  "report.average": "Rata-rata Akhir",
  "report.attendance": "Kehadiran",
  "report.attendanceShort": "H {present} · S {sick} · I {leave} · A {absent}",
  "report.weightNote":
    "Bobot Nilai Akhir: 40% rata-rata UH + 30% UTS + 30% UAS. Dokumen ini adalah Ringkasan Hasil Belajar Digital NeoSchola, bukan pengganti e-Rapor Dapodik resmi.",
  "report.preparing": "Menyiapkan...",
  "report.savePdf": "Cetak / Simpan PDF",
  "report.close": "Tutup",
  "report.exportFailed": "Gagal mengekspor rapor PDF.",
  "report.prepareFailed": "Gagal menyiapkan dokumen PDF.",

  // PDF rapor
  "pdf.docTitle": "Rapor Digital / Ringkasan Hasil Belajar Ujian",
  "pdf.badge": "Semester {semester} · TA {year}",
  "pdf.student": "Nama Siswa",
  "pdf.class": "Kelas",
  "pdf.nis": "NIS",
  "pdf.printDate": "Tanggal Cetak",
  "pdf.section": "Capaian Nilai Ujian (UH, UTS, UAS)",
  "pdf.colNo": "No",
  "pdf.colSubject": "Mata Pelajaran",
  "pdf.colFinal": "Akhir",
  "pdf.colPredicate": "Predikat",
  "pdf.colNotes": "Catatan Guru",
  "pdf.subjectCount": "Jumlah Mata Pelajaran: {count}",
  "pdf.average": "Rata-rata Nilai Akhir: {score} / 100",
  "pdf.weight":
    "Keterangan bobot Nilai Akhir: 40% rata-rata Ujian Harian (UH) + 30% UTS + 30% UAS (dinormalisasi bila sebagian ujian belum terlaksana). Predikat: A (≥90), B (80-89), C (70-79), D (<70).",
  "pdf.attendanceTitle": "Rekap Kehadiran",
  "pdf.present": "Hadir",
  "pdf.sick": "Sakit",
  "pdf.leave": "Izin",
  "pdf.absent": "Tanpa Keterangan (Alpa)",
  "pdf.days": "{count} hari",
  "pdf.know": "Mengetahui,",
  "pdf.parent": "Orang Tua / Wali Murid",
  "pdf.homeroom": "Wali Kelas",
  "pdf.disclaimer":
    "Dokumen ini adalah Rapor Digital / Ringkasan Hasil Belajar dari sistem NeoSchola untuk pemantauan wali murid, bukan pengganti dokumen resmi e-Rapor Dapodik.",
  "pdf.printOpenFailed": "Gagal membuka dialog cetak PDF pada browser.",
  "pdf.printUnsupported": "Browser tidak mendukung cetak PDF.",
  "pdf.fallbackTitle": "RAPOR DIGITAL - {school}",
  "pdf.fallbackName": "Nama: {name} ({className}) | NIS: {nis}",
  "pdf.fallbackSemester": "Semester {semester} | TA {year}",
  "pdf.fallbackRow":
    "- {subject}: UH {uh}, UTS {uts}, UAS {uas} => Akhir {final} ({predicate})",
  "pdf.shareTitle": "Rapor Digital {name}",
  "pdf.studentFallback": "Siswa",
  "pdf.filePrefix": "Rapor-Digital",

  // Tanggal tagihan massal
  "bulk.invalidMonth":
    "Periode bulan tidak valid. Gunakan BB/TTTT, contoh 12/2026.",
  "bulk.invalidDueDate":
    "Tanggal jatuh tempo tidak valid. Gunakan HH/BB/TTTT, contoh 10/01/2027.",
  "bulk.invalidCalendarDate":
    "Tanggal jatuh tempo tidak ada dalam kalender.",

  // Komponen UI bersama (ui.tsx)
  "childSwitcher.studentFallback": "Peserta Didik",
  "childSwitcher.shortFallback": "Siswa",
  "childSwitcher.nisMeta": "{className} - NIS {nis}",
  "childSwitcher.selectPrompt": "Pilih Anak Asuh:",
  "childSwitcher.selectA11y": "Pilih {name}, {className}",
  "modal.closeA11y": "Tutup modal",
  "modal.dialogFallback": "Dialog",
  "modal.closeFormA11y": "Tutup formulir",

  // Shell, bilah atas, grafik tren & banner pengumuman (bento.tsx)
  "shell.skipToMain": "Lewati ke konten utama",
  "shell.mainNavA11y": "Navigasi utama",
  "shell.groupMain": "Menu Utama",
  "shell.groupMore": "Lainnya",
  "shell.collapseNavA11y": "Ringkas navigasi",
  "shell.expandNavA11y": "Perluas navigasi",
  "shell.collapse": "Ringkas",
  "shell.logoutA11y": "Keluar akun",
  "shell.logout": "Keluar",
  "topBar.profileFallback": "Profil",
  "topBar.userFallback": "Pengguna",
  "topBar.announcementsA11y": "Pengumuman sekolah",
  "topBar.notificationsA11y": "Notifikasi",
  "topBar.notificationsUnreadA11y": "Notifikasi, {count} belum dibaca",
  "topBar.profileA11y": "Profil pengguna",
  "trend.empty": "Belum ada data presensi pada periode ini.",
  "banner.urgent": "DARURAT",
  "banner.recent": "Terbaru",
  "banner.openA11y": "Buka pengumuman: {title}",
  "banner.readMore": "Baca selengkapnya",
  "banner.dismissA11y": "Tutup pengumuman",

  // Interaksi sentuh (interactions.tsx)
  "interact.holding": "Tahan terus...",
  "interact.confirmed": "Terkonfirmasi",
  "interact.holdHint":
    "Tekan dan tahan untuk mengonfirmasi aksi massal, atau tekan Enter pada keyboard",
  "interact.verified": "Terverifikasi",
  "interact.swipeHint":
    "Geser ke kanan untuk mengonfirmasi, atau tekan Enter pada keyboard",
  "interact.processing": "Memproses...",
  "interact.copy": "Salin",
  "interact.copied": "Tersalin",
  "interact.ackIdle": "Konfirmasi Sudah Dibaca",
  "interact.ackDone": "Sudah Dikonfirmasi",

  // Baris presensi siswa (StudentAttendanceRow.tsx)
  "attRow.nis": "NIS: {nis}",
  "attRow.closeNotesA11y": "Tutup catatan untuk {name}",
  "attRow.openNotesA11y": "Buka catatan untuk {name}",
  "attRow.approvedSick": "Sakit disetujui",
  "attRow.approvedLeave": "Izin disetujui",
  "attRow.statusGroupA11y": "Status presensi {name}",
  "attRow.statusOptionA11y": "{status} untuk {name}",
  "attRow.notesPlaceholder": "Catatan kendala / keterangan...",
  "attRow.notesLockedPlaceholder": "Catatan presensi terkunci",
  "attRow.notesInputA11y": "Catatan presensi untuk {name}",
  "attRow.notesPreview": "Catatan: {notes}",

  // Bagikan pengumuman (announcementShare.ts)
  "share.announcement":
    "Pengumuman {category} diterbitkan {publishedAt}. Buka NeoSchola untuk membaca selengkapnya.",
} as const;
