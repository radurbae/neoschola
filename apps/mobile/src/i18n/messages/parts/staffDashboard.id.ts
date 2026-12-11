/**
 * Bahasa Indonesia — bagian dasbor staf.
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffDashboardId = {
  "dash.nameFallback": "Staf",
  "dash.studentFallback": "Siswa",
  "dash.guardianFallback": "Wali Murid",
  "dash.room.prefix": "Ruang {name}",
  "dash.room.fallback": "Ruang Kelas",

  "dash.error.load":
    "Gagal memuat ringkasan data staf. Silakan coba kembali.",
  "dash.error.title": "Kendala Memuat Metrik",
  "dash.loading": "Memuat ringkasan metrik sekolah...",
  "dash.retry": "Coba Lagi",

  // Header
  "dash.import": "Impor Siswa",
  "dash.importA11y": "Impor master siswa dari file Excel",
  "dash.create": "Buat",
  "dash.quickA11y": "Buka menu aksi cepat buat",

  // Kartu fokus (admin)
  "dash.verify.title": "Verifikasi SPP",
  "dash.verify.action": "Verifikasi",
  "dash.verify.pendingBody": "Tagihan menunggu verifikasi bukti bayar",
  "dash.verify.clearBody": "Semua bukti bayar sudah terverifikasi",
  "dash.verify.ctaA11y": "Verifikasi SPP sekarang",

  // Kartu fokus (guru)
  "dash.focus.next": "Berikutnya",
  "dash.focus.nextMonday": "Senin Terdekat",
  "dash.focus.nextSession": "Sesi Berikutnya",
  "dash.focus.noSchedule": "Belum Ada Jadwal",
  "dash.focus.readyBody": "Siap mencatat kehadiran harian rombel.",
  "dash.focus.meta": "{room} · {start} - {end} WIB",
  "dash.focus.start": "Mulai Presensi",
  "dash.focus.startA11y": "Mulai presensi kelas",

  // Ringkasan kehadiran
  "dash.att.today": "Kehadiran Hari Ini",
  "dash.att.week": "Kehadiran 1 Minggu",
  "dash.att.month": "Kehadiran 1 Bulan",
  "dash.att.noData": "Belum ada data",
  "dash.att.present": "{count} hadir",
  "dash.period.week": "1 Minggu",
  "dash.period.month": "1 Bulan",
  "dash.att.hadir": "Hadir {count}",
  "dash.att.sakit": "Sakit {count}",
  "dash.att.izinAlpa": "Izin/Alpa {count}",
  "dash.att.notInput": "Hari ini belum diinput · {count} siswa terpantau",

  // Antrean kerja
  "dash.queue.title": "Antrean Kerja",
  "dash.queue.leave": "Izin Menunggu",
  "dash.queue.leaveA11y": "Antrean izin: {count}",
  "dash.queue.message": "Pesan Wali",
  "dash.queue.messageA11y": "Pesan wali: {count}",
  "dash.queue.verifyA11y": "Verifikasi SPP: {count}",

  // Tagihan
  "dash.invoices.title": "Antrean Verifikasi SPP",
  "dash.invoices.openA11y": "Buka semua tagihan",
  "dash.seeAll": "Lihat Semua",
  "dash.invoices.empty": "Tidak ada tagihan menunggu verifikasi saat ini.",
  "dash.invoices.itemA11y": "Verifikasi tagihan {title}",

  // Jadwal pekan ini
  "dash.week.title": "Pekan Ini",
  "dash.week.range": "Senin - Jumat",
  "dash.week.empty": "Belum ada jadwal mengajar tercatat.",
  "dash.week.slotEmpty": "Kosong",
  "dash.week.noSession": "Tidak ada sesi",
  "dash.week.slotA11y": "{day} {start} {subject} {room}",
  "dash.week.slotA11yShort": "{day} {start} {subject}",

  // Perlu perhatian
  "dash.attention.title": "Perlu Perhatian",
  "dash.attention.empty":
    "Semua pengajuan izin dan pesan wali sudah tertangani.",
  "dash.attention.itemA11y": "{name}: {badge}",
  "dash.attention.leaveDetail": "Pengajuan izin menunggu tinjauan",
  "dash.badge.waiting": "Menunggu",
  "dash.badge.newMessage": "Pesan Baru",

  // Checklist
  "dash.checklist.title": "Checklist Hari Ini",
  "dash.checklist.progress": "{done} dari {total} selesai",
  "dash.checklist.attendance": "Input presensi hari ini",
  "dash.checklist.leaves": "Tinjau pengajuan izin",
  "dash.checklist.leavesCount": "Tinjau {count} pengajuan izin",
  "dash.checklist.invoices": "Verifikasi pembayaran SPP",
  "dash.checklist.invoicesCount": "Verifikasi {count} SPP",
  "dash.checklist.messages": "Balas pesan wali",
  "dash.checklist.messagesCount": "Balas {count} pesan wali",

  // Sheet aksi cepat
  "dash.quick.title": "Aksi Cepat",
  "dash.quick.attendance": "Input Presensi",
  "dash.quick.attendanceA11y": "Input presensi kelas",
  "dash.quick.attendanceBody": "Catat kehadiran harian siswa di rombel",
  "dash.quick.announce": "Buat Pengumuman",
  "dash.quick.announceA11y": "Buat pengumuman sekolah",
  "dash.quick.announceBody": "Siarkan informasi resmi untuk wali murid",
  "dash.quick.finance": "Buat / Verifikasi Tagihan",
  "dash.quick.financeA11y": "Kelola tagihan SPP",
  "dash.quick.financeBody": "Terbitkan tagihan atau cek bukti bayar",
  "dash.quick.academic": "Buat Tugas / Nilai",
  "dash.quick.academicA11y": "Kelola tugas dan nilai",
  "dash.quick.academicBody": "Tambah PR atau catatan asesmen siswa",
  "dash.quick.import": "Impor Siswa (.xlsx)",
  "dash.quick.importA11y": "Impor siswa dari Excel",
  "dash.quick.importBody":
    "Tambah siswa dan akun wali secara massal via template Excel",
  "dash.quick.master": "Master Data (Kelas, Guru & Jadwal)",
  "dash.quick.masterA11y": "Kelola master data kelas, guru, dan jadwal",
  "dash.quick.masterBody":
    "Atur rombel, akun guru, jadwal pelajaran, dan unduh kredensial",

  // Nama hari
  "dash.day.senin": "Senin",
  "dash.day.seninShort": "SEN",
  "dash.day.selasa": "Selasa",
  "dash.day.selasaShort": "SEL",
  "dash.day.rabu": "Rabu",
  "dash.day.rabuShort": "RAB",
  "dash.day.kamis": "Kamis",
  "dash.day.kamisShort": "KAM",
  "dash.day.jumat": "Jumat",
  "dash.day.jumatShort": "JUM",
} as const;
