/**
 * Bahasa Indonesia — bagian pengumuman staf.
 *
 * Dipisah dari `id.ts` agar beberapa layar bisa dikerjakan terpisah tanpa
 * mengubah berkas kamus yang sama. Semua bagian digabung di `id.ts`.
 */
export const staffAnnouncementsId = {
  "staffAnn.title": "Pengumuman",
  "staffAnn.subtitle": "Publikasi maklumat resmi bagi warga sekolah",
  "staffAnn.create": "Buat Pengumuman",
  "staffAnn.createA11y": "Buat pengumuman baru",
  "staffAnn.feedbackClose": "Tutup pesan umpan balik",

  "staffAnn.summary.published": "Terbit",
  "staffAnn.summary.pinned": "Disematkan",
  "staffAnn.summary.urgent": "Darurat",

  "staffAnn.filter.all": "Semua",
  "staffAnn.filter.allA11y": "Semua pengumuman, {count} item",
  "staffAnn.filter.schoolA11y": "Filter pengumuman kategori sekolah",
  "staffAnn.filter.classA11y": "Filter pengumuman kategori kelas",
  "staffAnn.filter.activityA11y": "Filter pengumuman kategori kegiatan",
  "staffAnn.filter.urgentA11y": "Filter pengumuman kategori darurat",

  "staffAnn.category.school": "Sekolah",
  "staffAnn.category.class": "Kelas",
  "staffAnn.category.activity": "Kegiatan",
  "staffAnn.category.urgent": "Darurat",

  "staffAnn.loading": "Memuat daftar pengumuman...",
  "staffAnn.error.title": "Gagal Memuat Pengumuman",
  "staffAnn.error.load": "Gagal memuat pengumuman sekolah. Silakan coba kembali.",
  "staffAnn.retry": "Coba Lagi",
  "staffAnn.empty.title": "Belum Ada Pengumuman",
  "staffAnn.empty.body":
    "Belum ada pengumuman yang diterbitkan untuk kategori ini.",

  "staffAnn.card.readA11y": "Baca detail pengumuman {title}",
  "staffAnn.readCount": "Dibaca {read}/{target}",
  "staffAnn.pinned": "Disematkan",
  "staffAnn.authorFallback": "Staf Sekolah",

  "staffAnn.detail.title": "Rincian Pengumuman",
  "staffAnn.detail.author": "Diterbitkan oleh: {name}",
  "staffAnn.reads.title": "Konfirmasi Baca ({read}/{target})",
  "staffAnn.reads.error": "Gagal memuat daftar konfirmasi baca.",
  "staffAnn.reads.loading": "Memuat daftar pembaca...",
  "staffAnn.reads.empty": "Belum ada penerima yang mengonfirmasi baca.",
  "staffAnn.role.guardian": "Wali",
  "staffAnn.role.teacher": "Guru",
  "staffAnn.role.staff": "Staf",
  "staffAnn.share": "Bagikan ringkasan ke WhatsApp",
  "staffAnn.shareA11y": "Bagikan ringkasan pengumuman ke WhatsApp",
  "staffAnn.shareError": "Tidak dapat membuka WhatsApp. Coba lagi.",
  "staffAnn.close": "Tutup",
  "staffAnn.closeA11y": "Tutup dialog rincian pengumuman",

  "staffAnn.form.title": "Terbitkan Pengumuman Baru",
  "staffAnn.form.errorTitle": "Kendala Formulir",
  "staffAnn.form.titleLabel": "Judul Pengumuman",
  "staffAnn.form.titlePlaceholder":
    "Contoh: Pemberitahuan Libur Hari Nasional",
  "staffAnn.form.titleA11y": "Input judul pengumuman",
  "staffAnn.form.contentLabel": "Isi Pengumuman",
  "staffAnn.form.contentPlaceholder":
    "Tuliskan isi pengumuman lengkap secara jelas...",
  "staffAnn.form.contentA11y": "Input isi pengumuman",
  "staffAnn.form.categoryLabel": "Kategori Pengumuman",
  "staffAnn.form.categoryA11y": "Pilih kategori {category}",
  "staffAnn.form.targetLabel": "Target Audiens",
  "staffAnn.form.targetA11y": "Target audiens {label}",
  "staffAnn.form.classLabel": "Pilih Rombongan Belajar (Target Kelas)",
  "staffAnn.form.classA11y": "Target rombel {name}",
  "staffAnn.form.pinTitle": "Sematkan di Atas (Pin)",
  "staffAnn.form.pinDesc": "Tampilkan pengumuman ini di posisi paling atas",
  "staffAnn.form.pinA11y": "Opsi sematkan pengumuman",
  "staffAnn.form.submitting": "Menerbitkan...",
  "staffAnn.form.submit": "Terbitkan Pengumuman",
  "staffAnn.form.submitA11y": "Konfirmasi terbitkan pengumuman baru",
  "staffAnn.form.error.title": "Judul pengumuman minimal 3 karakter.",
  "staffAnn.form.error.content": "Isi pengumuman minimal 5 karakter.",
  "staffAnn.error.create":
    "Gagal membuat pengumuman. Mohon periksa kembali formulir.",
  "staffAnn.success.title": "Berhasil",
  "staffAnn.success.body": "Pengumuman berhasil diterbitkan.",

  "staffAnn.audience.all": "Semua Warga",
  "staffAnn.audience.guardian": "Wali Murid",
  "staffAnn.audience.teacher": "Guru & Staf",
  "staffAnn.audience.class": "Kelas {name}",
} as const;
