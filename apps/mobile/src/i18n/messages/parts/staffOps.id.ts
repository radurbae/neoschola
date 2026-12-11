/**
 * Bahasa Indonesia — bagian operasional staf (presensi, izin, dasbor).
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffOpsId = {
  // Pengajuan izin
  "leave.title": "Pengajuan Izin",
  "leave.subtitle": "Keputusan cepat izin sakit dan dispensasi siswa",
  "leave.queuePending": "{count} perlu putusan",
  "leave.queueClear": "Antrean bersih",
  "leave.closeFeedback": "Tutup pesan umpan balik",
  "leave.loading": "Memuat daftar pengajuan izin...",
  "leave.error.title": "Gagal Memuat Izin",
  "leave.error.load":
    "Gagal memuat pengajuan izin siswa. Silakan coba kembali.",
  "leave.retry": "Coba Lagi",
  "leave.empty.processed": "Semua Izin Sudah Diproses",
  "leave.empty.none": "Tidak Ada Pengajuan",
  "leave.empty.processedBody":
    "Tidak ada permohonan izin baru yang menunggu tinjauan Anda saat ini.",
  "leave.empty.statusBody": "Tidak ada pengajuan izin dengan status {status}.",
  "leave.summary.pending": "Menunggu",
  "leave.summary.approved": "Disetujui",
  "leave.summary.rejected": "Ditolak",
  "leave.summary.pendingA11y": "Antrean menunggu {count}",
  "leave.summary.approvedA11y": "Izin disetujui {count}",
  "leave.summary.rejectedA11y": "Izin ditolak {count}",
  "leave.filter.pendingA11y":
    "Filter pengajuan izin menunggu, {count} berkas",
  "leave.filter.approvedA11y":
    "Filter pengajuan izin disetujui, {count} berkas",
  "leave.filter.rejectedA11y":
    "Filter pengajuan izin ditolak, {count} berkas",
  "leave.filter.all": "Semua",
  "leave.filter.allA11y":
    "Filter semua pengajuan izin, total {count} berkas",
  "leave.status.approved": "Disetujui",
  "leave.status.rejected": "Ditolak",
  "leave.type.sick": "Sakit",
  "leave.type.leave": "Izin",
  "leave.period.range": "{start} s.d. {end}",
  "leave.step.submitted": "Diajukan",
  "leave.step.reviewed": "Ditinjau",
  "leave.studentFallback": "Siswa",
  "leave.learnerFallback": "Peserta Didik",
  "leave.class": "Kelas {className}",
  "leave.guardian": "· Wali: {name}",
  "leave.attachmentA11y": "Buka lampiran surat izin {name}",
  "leave.attachment": "Lihat Lampiran Pendukung",
  "leave.reject": "Tolak",
  "leave.approve": "Setujui",
  "leave.approving": "Menyetujui...",
  "leave.rejectA11y": "Tolak pengajuan izin {name}",
  "leave.approveA11y": "Setujui langsung pengajuan izin {name}",
  "leave.feedback.approvedTitle": "Disetujui",
  "leave.feedback.approvedDesc": "Pengajuan izin {name} telah disetujui.",
  "leave.feedback.rejectedTitle": "Ditolak",
  "leave.feedback.rejectedDesc": "Pengajuan izin {name} telah ditolak.",
  "leave.feedback.problem": "Kendala",
  "leave.error.approve":
    "Gagal menyetujui pengajuan izin. Silakan coba lagi.",
  "leave.error.reject": "Gagal menolak pengajuan izin. Silakan coba lagi.",
  "leave.defaultApproveNote": "Pengajuan izin telah disetujui pihak sekolah.",
  "leave.defaultRejectNote":
    "Mohon maaf, pengajuan izin belum dapat disetujui.",
  "leave.attachmentSection": "Lampiran",
  "leave.attachmentInvalid":
    "Lampiran tidak valid atau tidak dapat dibuka.",
  "leave.sheet.title": "Tolak Pengajuan Izin",
  "leave.sheet.noteLabel": "Catatan Penolakan untuk Wali Murid",
  "leave.sheet.notePlaceholder":
    "Tuliskan alasan singkat atau arahan tindak lanjut...",
  "leave.sheet.noteA11y": "Catatan penolakan izin",
  "leave.sheet.cancel": "Batal",
  "leave.sheet.confirm": "Konfirmasi Tolak",
  "leave.sheet.processing": "Memproses...",
  "leave.sheet.confirmA11y": "Konfirmasi tolak pengajuan izin",
  "leave.attachmentTitle": "Lampiran Izin Siswa",
} as const;
