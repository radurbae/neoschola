/**
 * Bahasa Indonesia — bagian pesan & pengumuman staf.
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffCommsId = {
  // Daftar percakapan
  "thr.title": "Pesan Wali",
  "thr.subtitle.admin":
    "Pantau percakapan wali murid dan guru (hanya baca)",
  "thr.subtitle.unread": "{count} pesan belum dibaca",
  "thr.subtitle.default": "Komunikasi dan konsultasi dengan wali siswa",
  "thr.newMessage": "Pesan Baru",
  "thr.newMessageA11y": "Mulai percakapan baru dengan wali",
  "thr.searchLabel": "Cari pesan wali",
  "thr.searchPlaceholder": "Cari nama wali, siswa, kelas, atau subjek...",
  "thr.clearSearch": "Hapus pencarian",
  "thr.filter.all": "Semua",
  "thr.filter.allA11y": "Semua percakapan, {count}",
  "thr.filter.unread": "Belum Dibaca",
  "thr.filter.unreadA11y": "Percakapan belum dibaca, {count}",
  "thr.serviceHours.default":
    "Jam Layanan: Senin - Jumat, 07:00 - 15:00 WIB",
  "thr.loading": "Memuat percakapan wali murid...",
  "thr.error.title": "Gagal Memuat Percakapan",
  "thr.error.load": "Gagal memuat pesan wali murid. Silakan coba kembali.",
  "thr.retry": "Coba Lagi",
  "thr.empty.readTitle": "Semua Pesan Sudah Dibaca",
  "thr.empty.notFound": "Percakapan Tidak Ditemukan",
  "thr.empty.none": "Belum Ada Pesan",
  "thr.empty.readBody": "Tidak ada pesan yang belum dibaca saat ini.",
  "thr.empty.notFoundBody": "Coba ubah kata kunci pencarian Anda.",
  "thr.empty.noneBody":
    "Saat ini belum ada percakapan aktif dari wali murid binaan.",
  "thr.fallback.guardian": "Wali Murid",
  "thr.fallback.student": "Siswa",
  "thr.context": "{student} · Kelas {className}",
  "thr.contextTeacher": "{context} · {teacher}",
  "thr.unreadA11y": "{count} pesan baru",
  "thr.readA11y": "sudah dibaca",
  "thr.rowA11y":
    "Buka percakapan dengan {guardian}, wali dari {context}, {status}",
  "thr.noMessage": "Belum ada pesan.",
  "thr.yesterday": "Kemarin",
  "thr.timeWib": "{time} WIB",

  // Sheet pesan baru
  "thr.compose.title": "Mulai Pesan ke Wali",
  "thr.compose.studentLabel": "Pilih Siswa / Wali Murid",
  "thr.compose.studentA11y": "Pilih siswa {name}",
  "thr.compose.studentChip": "{name} ({className})",
  "thr.compose.subjectLabel": "Subjek Percakapan",
  "thr.compose.subjectPlaceholder": "Contoh: Perkembangan belajar minggu ini",
  "thr.compose.subjectA11y": "Subjek percakapan",
  "thr.compose.messageLabel": "Pesan Awal",
  "thr.compose.messagePlaceholder":
    "Tuliskan pesan singkat untuk wali murid...",
  "thr.compose.messageA11y": "Pesan awal untuk wali",
  "thr.compose.send": "Kirim Pesan",
  "thr.compose.sending": "Mengirim...",
  "thr.error.student": "Pilih siswa terkait terlebih dahulu.",
  "thr.error.homeroom": "Wali kelas untuk siswa ini belum ditetapkan.",
  "thr.error.subject": "Subjek pesan minimal 3 karakter.",
  "thr.error.message": "Pesan awal tidak boleh kosong.",
  "thr.error.create": "Gagal memulai percakapan dengan wali murid.",
} as const;
