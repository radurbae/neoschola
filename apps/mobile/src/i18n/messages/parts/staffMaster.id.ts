/**
 * Bahasa Indonesia — bagian master data kelas, guru & jadwal.
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffMasterId = {
  // Kerangka layar
  "master.title": "Master Data Kelas, Guru & Jadwal",
  "master.tab.classes": "Kelas",
  "master.tab.teachers": "Guru",
  "master.tab.schedules": "Jadwal",
  "master.alert.problem": "Kendala",
  "master.alert.info": "Info",
  "master.loading": "Memuat master data sekolah...",
  "master.error.load": "Gagal memuat master data sekolah.",
  "master.file.downloaded": "File {filename} berhasil diunduh.",
  "master.error.downloadXlsx": "Gagal mengunduh file kredensial Excel.",
  "master.error.webExcel": "Unduh Excel tersedia di versi browser Web.",

  // Konfirmasi
  "master.confirm.resetTitle": "Atur ulang kata sandi?",
  "master.confirm.deleteTitle": "Hapus jadwal?",
  "master.confirm.resetBody":
    "Atur ulang kata sandi {name}? Kata sandi lama tidak dapat digunakan setelah diatur ulang.",
  "master.confirm.deleteBody":
    "Hapus jadwal {class} · {subject} · {day} · {start}-{end} WIB?",
  "master.confirm.reset": "Atur ulang kata sandi",
  "master.confirm.delete": "Hapus jadwal",

  // Aksi umum
  "master.action.edit": "Edit",
  "master.action.activate": "Aktifkan",
  "master.action.archive": "Arsipkan",
  "master.action.delete": "Hapus",
  "master.action.disable": "Nonaktifkan",
  "master.action.reset": "Atur ulang kata sandi",

  // Status
  "master.badge.archived": "Arsip",
  "master.badge.active": "Aktif",
  "master.badge.inactive": "Nonaktif",

  // Kelas
  "master.class.editTitle": "Edit Kelas",
  "master.class.newTitle": "Tambah Kelas Baru",
  "master.class.nameLabel": "Nama Kelas",
  "master.class.namePlaceholder": "Contoh: Kelas 5A",
  "master.class.nameA11y": "Input nama kelas",
  "master.class.gradeLabel": "Tingkat (1-12)",
  "master.class.gradeA11y": "Input tingkat kelas",
  "master.class.yearLabel": "Tahun Ajaran",
  "master.class.yearA11y": "Input tahun ajaran",
  "master.class.homeroomLabel": "Wali Kelas (Opsional)",
  "master.class.none": "Belum Ditentukan",
  "master.class.cancelEdit": "Batal Edit",
  "master.class.save": "Simpan Perubahan",
  "master.class.create": "Tambah Kelas",
  "master.class.meta": "Tingkat {grade} · {year} · {count} siswa",
  "master.class.homeroom": "Wali Kelas: {name}",
  "master.class.editA11y": "Edit kelas {name}",
  "master.class.activateA11y": "Aktifkan {name}",
  "master.class.archiveA11y": "Arsipkan {name}",
  "master.class.error.name": "Nama kelas minimal 2 karakter.",
  "master.class.error.grade": "Tingkat kelas harus antara 1 sampai 12.",
  "master.class.error.year": "Tahun ajaran wajib diisi.",
  "master.class.updated": "Kelas {name} berhasil diperbarui.",
  "master.class.created": "Kelas {name} berhasil ditambahkan.",
  "master.class.error.save": "Gagal menyimpan data kelas.",
  "master.class.activated": "Kelas {name} diaktifkan kembali.",
  "master.class.archived": "Kelas {name} diarsipkan (riwayat tetap aman).",
  "master.class.error.archive": "Gagal mengubah status arsip kelas.",

  // Guru
  "master.teacher.newTitle": "Tambah Akun Guru Baru",
  "master.teacher.nameLabel": "Nama Lengkap",
  "master.teacher.namePlaceholder": "Contoh: Ibu Rina Kusuma",
  "master.teacher.nameA11y": "Input nama lengkap guru",
  "master.teacher.emailLabel": "Email Login",
  "master.teacher.emailA11y": "Input email login guru",
  "master.teacher.phoneLabel": "No HP (Opsional)",
  "master.teacher.phoneA11y": "Input nomor hp guru",
  "master.teacher.create": "Buat Akun & Kata Sandi Sementara",
  "master.teacher.meta": "Wali: {classes} · {count} sesi jadwal",
  "master.teacher.resetA11y": "Atur ulang kata sandi {name}",
  "master.teacher.enableA11y": "Aktifkan {name}",
  "master.teacher.disableA11y": "Nonaktifkan {name}",
  "master.teacher.error.name": "Nama guru minimal 2 karakter.",
  "master.teacher.error.email": "Format email guru tidak valid.",
  "master.teacher.created":
    "Akun guru {name} dibuat. Kata sandi sementara siap diunduh.",
  "master.teacher.error.create": "Gagal membuat akun guru.",
  "master.teacher.resetReady":
    "Kata sandi sementara siap diunduh untuk {name} di daftar kredensial.",
  "master.teacher.error.reset": "Gagal mengatur ulang kata sandi guru.",
  "master.teacher.disabled": "Akun {name} dinonaktifkan.",
  "master.teacher.enabled": "Akun {name} diaktifkan kembali.",
  "master.teacher.error.status": "Gagal memperbarui status guru.",
  "master.teacher.role": "Guru",
  "master.teacher.contextNew": "Akun Guru Baru",
  "master.teacher.contextReset": "Atur ulang kata sandi",

  // Kredensial guru
  "master.cred.title": "Kredensial Guru",
  "master.cred.heading": "Kredensial Baru ({count})",
  "master.cred.download": "Unduh .xlsx",
  "master.cred.line": "{name} ({email}) → Kata sandi: {password}",

  // Jadwal
  "master.schedule.newTitle": "Tambah Jadwal Pelajaran",
  "master.schedule.classLabel": "Kelas",
  "master.schedule.dayLabel": "Hari",
  "master.schedule.startLabel": "Jam Mulai (HH:MM)",
  "master.schedule.startA11y": "Input jam mulai jadwal",
  "master.schedule.endLabel": "Jam Selesai (HH:MM)",
  "master.schedule.endA11y": "Input jam selesai jadwal",
  "master.schedule.subjectLabel": "Mata Pelajaran",
  "master.schedule.subjectPlaceholder": "Contoh: Matematika",
  "master.schedule.subjectA11y": "Input mata pelajaran",
  "master.schedule.teacherLabel": "Guru Pengajar",
  "master.schedule.roomLabel": "Ruangan",
  "master.schedule.roomA11y": "Input ruangan kelas",
  "master.schedule.create": "Tambah Jadwal",
  "master.schedule.meta": "{day} · {start}-{end} WIB · {room}",
  "master.schedule.teacher": "Guru: {name}",
  "master.schedule.deleteA11y": "Hapus jadwal {subject}",
  "master.schedule.created": "Jadwal pelajaran berhasil ditambahkan.",
  "master.schedule.error.create": "Gagal menambah jadwal pelajaran.",
  "master.schedule.deleted": "Jadwal {subject} berhasil dihapus.",
  "master.schedule.error.delete": "Gagal menghapus jadwal pelajaran.",
  "master.schedule.error.class": "Pilih kelas untuk jadwal pelajaran.",
  "master.schedule.error.subject": "Mata pelajaran minimal 2 karakter.",
  "master.schedule.error.room": "Ruangan wajib diisi.",

  // Nama hari
  "master.day.senin": "Senin",
  "master.day.selasa": "Selasa",
  "master.day.rabu": "Rabu",
  "master.day.kamis": "Kamis",
  "master.day.jumat": "Jumat",
  "master.day.sabtu": "Sabtu",
} as const;
