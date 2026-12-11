/**
 * Bahasa Indonesia — pesan validasi yang dikirim API sebagai kode galat.
 *
 * Kunci di sini sama dengan nilai `ValidationCode` di `@neoschola/shared`,
 * sehingga kode dari server bisa langsung diterjemahkan di klien.
 */
export const validationId = {
  "validation.email.invalid": "Format email tidak valid.",
  "validation.password.min6": "Kata sandi minimal 6 karakter.",
  "validation.password.currentRequired": "Kata sandi saat ini wajib diisi.",
  "validation.password.newMin8": "Kata sandi baru minimal 8 karakter.",
  "validation.password.newMax128": "Kata sandi baru maksimal 128 karakter.",
  "validation.password.min8": "Kata sandi minimal 8 karakter.",
  "validation.school.nameMin": "Nama sekolah minimal 2 karakter.",
  "validation.school.bankNameMin": "Nama bank minimal 2 karakter.",
  "validation.school.bankAccountMin": "Nomor rekening minimal 4 karakter.",
  "validation.school.bankHolderMin":
    "Nama pemilik rekening minimal 2 karakter.",
  "validation.school.receiptNoteMin": "Catatan kuitansi minimal 5 karakter.",
  "validation.account.resetTargetRequired":
    "Isi user_id atau email akun target.",
  "validation.date.startInvalid":
    "Tanggal mulai harus format YYYY-MM-DD yang valid.",
  "validation.date.endInvalid":
    "Tanggal selesai harus format YYYY-MM-DD yang valid.",
  "validation.date.dueInvalid":
    "Tanggal jatuh tempo harus format YYYY-MM-DD yang valid.",
  "validation.leave.reasonMin": "Alasan izin minimal 3 karakter.",
  "validation.leave.reasonMax": "Alasan izin maksimal 2000 karakter.",
  "validation.attachment.internalRequired":
    "Lampiran harus berupa berkas yang diunggah lewat /api/attachments/:id.",
  "validation.assignment.titleMin": "Judul tugas minimal 3 karakter.",
  "validation.announcement.titleMin": "Judul minimal 3 karakter.",
  "validation.announcement.contentMin": "Isi pengumuman minimal 5 karakter.",
  "validation.thread.subjectMin": "Subjek pesan minimal 3 karakter.",
  "validation.thread.messageRequired": "Pesan tidak boleh kosong.",
  "validation.message.required": "Isi pesan tidak boleh kosong.",
  "validation.invoice.titleMin": "Judul tagihan minimal 3 karakter.",
  "validation.invoice.monthFormat":
    "Format periode bulan wajib YYYY-MM (contoh: 2026-12).",
  "validation.invoice.amountPositive": "Nominal harus lebih besar dari 0.",
  "validation.invoice.amountInteger":
    "Nominal harus berupa bilangan bulat Rupiah.",
  "validation.invoice.amountOverrideInteger":
    "Nominal penyesuaian harus bilangan bulat Rupiah.",
  "validation.invoice.amountOverridePositive":
    "Nominal penyesuaian harus lebih besar dari 0.",
  "validation.bulk.classIdsRequired":
    "Pilih minimal 1 kelas saat cakupan tagihan per kelas.",
  "validation.payment.methodMax": "Metode pembayaran maksimal 200 karakter.",
  "validation.payment.refMax": "Nomor referensi maksimal 200 karakter.",
  "validation.payment.noteMax": "Catatan bukti maksimal 1000 karakter.",
  "validation.payment.proofInternalRequired":
    "Bukti pembayaran harus berupa berkas yang diunggah lewat /api/attachments/:id.",
  "validation.payment.proofRequired":
    "Bukti atau referensi pembayaran wajib diisi.",
  "validation.class.nameMin": "Nama kelas minimal 2 karakter.",
  "validation.class.gradeMin": "Tingkat kelas minimal 1.",
  "validation.class.gradeMax": "Tingkat kelas maksimal 12.",
  "validation.class.academicYearRequired": "Tahun ajaran wajib diisi.",
  "validation.teacher.nameMin": "Nama guru minimal 2 karakter.",
  "validation.teacher.emailInvalid": "Format email guru tidak valid.",
  "validation.schedule.classRequired": "Kelas wajib dipilih.",
  "validation.schedule.startFormatExample":
    "Jam mulai wajib format HH:MM (contoh: 07:30).",
  "validation.schedule.endFormatExample":
    "Jam selesai wajib format HH:MM (contoh: 09:00).",
  "validation.schedule.startFormat": "Jam mulai wajib format HH:MM.",
  "validation.schedule.endFormat": "Jam selesai wajib format HH:MM.",
  "validation.schedule.subjectMin": "Mata pelajaran minimal 2 karakter.",
  "validation.schedule.roomRequired": "Ruangan wajib diisi.",
  "validation.schedule.timeOrder":
    "Jam selesai harus lebih lambat dari jam mulai.",
  "validation.credentials.min": "Minimal 1 kredensial untuk diekspor.",
  "validation.credentials.max": "Maksimal 500 kredensial per ekspor.",
  "validation.import.fileRequired": "File Excel wajib diunggah.",
  "validation.import.fileTooLarge":
    "Ukuran data file Excel melebihi batas maksimal 5 MB.",
} as const;
