/**
 * Bahasa Indonesia — bagian presensi staf.
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffAttendanceId = {
  "attStaff.title": "Presensi Pelajaran",
  "attStaff.subtitle.admin":
    "Rekap kehadiran peserta didik per jam pelajaran (hanya baca)",
  "attStaff.subtitle.teacher":
    "Diisi guru pengampu sesuai jam pelajaran berlangsung",
  "attStaff.export.a11y": "Ekspor rekap presensi bulanan ke Excel",

  "attStaff.classPicker.choose": "Pilih kelas",
  "attStaff.classPicker.none": "belum dipilih",
  "attStaff.classPicker.a11y":
    "Pilih rombel atau kelas, sekarang {name}",
  "attStaff.classFallback": "Presensi Kelas",
  "attStaff.noTodayHint":
    "Tidak ada jam pelajaran hari ini. Presensi hanya bisa diisi sesuai hari jadwal masing-masing sesi.",
  "attStaff.session.a11y":
    "Pilih jam pelajaran {subject}, {day} {start} sampai {end}, pengampu {teacher}",
  "attStaff.filter.today": "Hari Ini",
  "attStaff.filter.all": "Semua",
  "attStaff.filter.todayA11y": "Tampilkan jadwal hari ini saja",
  "attStaff.filter.allA11y": "Tampilkan semua jadwal pelajaran",
  "attStaff.search.placeholder": "Cari nama atau NIS…",
  "attStaff.search.a11y": "Cari siswa berdasarkan nama atau NIS",
  "attStaff.search.clear": "Hapus pencarian",

  "attStaff.error.schedules":
    "Gagal memuat jadwal mengajar. Silakan coba kembali.",
  "attStaff.error.attendance":
    "Gagal memuat daftar presensi kelas. Silakan coba kembali.",
  "attStaff.error.save":
    "Gagal menyimpan presensi kelas. Mohon coba beberapa saat lagi.",
  "attStaff.error.loadTitle": "Gagal Memuat Data",
  "attStaff.retry": "Coba Lagi",
  "attStaff.loading": "Memuat daftar siswa kelas...",
  "attStaff.success.title": "Presensi Berhasil Disimpan",
  "attStaff.error.saveTitle": "Kendala Menyimpan Presensi",

  "attStaff.empty.noSchedule.title": "Belum Ada Jadwal Mengajar",
  "attStaff.empty.noSchedule.body":
    "Presensi hanya dapat diisi oleh guru pengampu mata pelajaran sesuai jadwal yang terdaftar pada akun Anda.",
  "attStaff.empty.noStudents.title": "Tidak Ada Siswa",
  "attStaff.empty.noStudents.body":
    "Belum ada data siswa terdaftar di rombongan belajar ini.",
  "attStaff.empty.noMatch.title": "Tidak Ada Siswa Cocok",
  "attStaff.empty.noMatch.body":
    "Tidak ada nama atau NIS yang cocok dengan \"{query}\".",
  "attStaff.empty.noMatch.action": "Hapus Pencarian",

  "attStaff.count.filtered": "{filtered} dari {total} siswa",
  "attStaff.count.summary": "{count} siswa",
  "attStaff.count.unsaved": "{count} belum disimpan",
  "attStaff.count.saved": "tersimpan",
  "attStaff.markAll": "Semua Hadir",
  "attStaff.markAllA11y": "Tandai semua siswa hadir",

  "attStaff.saveSummary":
    "Hadir {hadir} · Sakit {sakit} · Izin {izin} · Alpa {alpa}",
  "attStaff.save.saving": "Menyimpan...",
  "attStaff.save.saved": "Tersimpan",
  "attStaff.save.pickSession": "Pilih Jam Pelajaran",
  "attStaff.save.notOpen": "Presensi Belum Dibuka",
  "attStaff.save.closed": "Presensi Ditutup",
  "attStaff.save.action": "Simpan Presensi Kelas",
  "attStaff.save.a11y": "Simpan seluruh data presensi rombel",

  "attStaff.classPicker.title": "Pilih Kelas",
  "attStaff.classPicker.groupA11y": "Pilih rombel atau kelas",
  "attStaff.classPicker.optionA11y": "Pilih rombel {name}",

  "attStaff.confirm.title": "Konfirmasi Presensi",
  "attStaff.confirm.sessionMeta":
    "{day} · {start} - {end} WIB · {teacher}",
  "attStaff.confirm.intro":
    "{count} siswa tercatat belum hadir pada {date}{session}. Pastikan status sudah sesuai sebelum disimpan.",
  "attStaff.confirm.introSession":
    " untuk pelajaran {subject} ({start} - {end} WIB)",
  "attStaff.confirm.notePrefix": "Catatan: {notes}",
  "attStaff.confirm.notifyTitle":
    "Kirim notifikasi sistem otomatis ke orang tua",
  "attStaff.confirm.notifyDesc":
    "Wali murid langsung menerima pemberitahuan di NeoSchola",
  "attStaff.confirm.notifyA11y":
    "Kirim notifikasi sistem otomatis ke orang tua",
  "attStaff.confirm.previewTitle": "Pratinjau Notifikasi Sistem",
  "attStaff.confirm.previewBody":
    "Pesan sistem otomatis akan langsung dikirim ke masing-masing wali murid untuk {count} siswa di atas tanpa perlu mengetik.",
  "attStaff.confirm.errorTitle": "Gagal Menyimpan Presensi",
  "attStaff.confirm.review": "Periksa Lagi",
  "attStaff.confirm.reviewA11y": "Periksa lagi daftar presensi",
  "attStaff.confirm.saveNotify": "Simpan & Kabari Wali",
  "attStaff.confirm.saveNoNotify": "Simpan Tanpa Notif",
  "attStaff.confirm.saveNotifyA11y":
    "Simpan presensi dan kabari wali murid",
  "attStaff.confirm.saveNoNotifyA11y": "Simpan presensi tanpa notifikasi",

  "attStaff.export.title": "Ekspor Rekap Presensi (.xlsx)",
  "attStaff.export.monthLabel": "Periode Bulan",
  "attStaff.export.prevMonth": "Bulan sebelumnya",
  "attStaff.export.nextMonth": "Bulan berikutnya",
  "attStaff.export.scopeLabel": "Cakupan Kelas",
  "attStaff.export.chipA11y": "Ekspor {name}",
  "attStaff.export.selectedChip": "Kelas Terpilih",
  "attStaff.export.allSchool": "Semua Kelas Sekolah",
  "attStaff.export.allHomeroom": "Semua Kelas Binaan",
  "attStaff.export.allSchoolA11y": "Ekspor semua kelas sekolah",
  "attStaff.export.allHomeroomA11y": "Ekspor semua kelas binaan",
  "attStaff.export.infoSchool": "Semua kelas sekolah akan diekspor.",
  "attStaff.export.infoHomeroom":
    "Semua kelas binaan wali kelas Anda akan diekspor.",
  "attStaff.export.downloadError": "Gagal Mengunduh",
  "attStaff.export.success": "Berhasil",
  "attStaff.export.preparing": "Menyiapkan File...",
  "attStaff.export.download": "Unduh .xlsx",
  "attStaff.export.webOnly":
    "Unduh file Excel saat ini tersedia di versi Web.",
  "attStaff.export.done": "File {filename} berhasil diunduh.",
  "attStaff.export.error":
    "Gagal mengunduh rekap presensi. Silakan coba kembali.",

  "attStaff.success.saved":
    "Presensi{session} berhasil disimpan ({count} siswa hadir).",
  "attStaff.success.notified":
    "Presensi{session} {count} siswa tersimpan · Notifikasi sistem terkirim ke {notified} wali murid.",
  "attStaff.success.noGuardian":
    "Presensi{session} {count} siswa tersimpan · Tidak ada akun wali tertaut untuk menerima notifikasi.",
  "attStaff.success.silent":
    "Presensi{session} {count} siswa tersimpan tanpa mengirim notifikasi.",

  // Jendela waktu sesi
  "attStaff.window.wrongDay":
    "Presensi {subject} hanya terbuka pada hari {day} pukul {start} - {end} WIB.",
  "attStaff.window.notStarted":
    "Jam pelajaran {subject} belum dimulai. Presensi dibuka pukul {start} - {end} WIB.",
  "attStaff.window.closed":
    "Jam pelajaran {subject} telah selesai ({end} WIB). Pengisian presensi sudah ditutup.",
  "attStaff.window.open":
    "Pengisian presensi sedang dibuka hingga pukul {end} WIB.",
  "attStaff.status.open": "Dibuka",
  "attStaff.status.notStarted": "Belum Mulai",
  "attStaff.status.closed": "Ditutup",
  "attStaff.window.openPill": "Dibuka s/d {end}",
  "attStaff.window.notStartedPill": "Belum dibuka",
  "attStaff.pill.admin": "Rekap TU",

  // Nama hari
  "attStaff.day.senin": "Senin",
  "attStaff.day.selasa": "Selasa",
  "attStaff.day.rabu": "Rabu",
  "attStaff.day.kamis": "Kamis",
  "attStaff.day.jumat": "Jumat",
  "attStaff.day.sabtu": "Sabtu",
  "attStaff.day.minggu": "Minggu",
} as const;
