import { Platform, Share } from "react-native";
import type { SubjectReportRow } from "@neoschola/shared";

export interface ReportCardPdfData {
  schoolName?: string;
  studentName: string;
  nis: string;
  className: string;
  homeroomTeacher?: string | null;
  semester: number;
  academicYear: string;
  rows: SubjectReportRow[];
  overallAverage: number;
  attendanceSummary?: {
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    percentage?: number;
  } | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatWibPrintDate(): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatScoreCell(score: number | null): string {
  if (score === null) return "-";
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export function buildReportCardHtml(data: ReportCardPdfData): string {
  const schoolName = data.schoolName || "SDN Nusantara Harapan";
  const printDate = formatWibPrintDate();
  const homeroom = data.homeroomTeacher || "Wali Kelas";

  const rowsHtml = data.rows
    .map(
      (row, idx) => `
        <tr>
          <td class="num">${idx + 1}</td>
          <td class="subject">${escapeHtml(row.subject)}</td>
          <td class="num">${formatScoreCell(row.uhAvg)}</td>
          <td class="num">${formatScoreCell(row.utsScore)}</td>
          <td class="num">${formatScoreCell(row.uasScore)}</td>
          <td class="num bold">${row.finalScore}</td>
          <td class="num"><span class="pred">${row.predicate}</span></td>
          <td class="notes">${escapeHtml(row.latestNotes || "-")}</td>
        </tr>`
    )
    .join("");

  const att = data.attendanceSummary;
  const attendanceHtml = att
    ? `
      <div class="section-title">Rekap Kehadiran</div>
      <table class="att-table">
        <thead>
          <tr>
            <th>Hadir</th>
            <th>Sakit</th>
            <th>Izin</th>
            <th>Tanpa Keterangan (Alpa)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="num bold">${att.hadir} hari</td>
            <td class="num">${att.sakit} hari</td>
            <td class="num">${att.izin} hari</td>
            <td class="num">${att.alpa} hari</td>
          </tr>
        </tbody>
      </table>`
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Rapor Digital - ${escapeHtml(data.studentName)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 15mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #141416;
      font-size: 11px;
      line-height: 1.45;
      background: #ffffff;
    }
    .header {
      border-bottom: 2px solid #141416;
      padding-bottom: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .school {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.2px;
    }
    .doc-title {
      font-size: 12px;
      font-weight: 600;
      color: #52525b;
      margin-top: 2px;
    }
    .doc-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid #d4d4d8;
      color: #141416;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 20px;
      background: #f8fafc;
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 14px;
    }
    .meta-row {
      display: flex;
      gap: 8px;
    }
    .meta-label {
      width: 110px;
      color: #52525b;
      flex-shrink: 0;
    }
    .meta-value {
      font-weight: 600;
      color: #141416;
    }
    .section-title {
      font-size: 12px;
      font-weight: 700;
      margin: 14px 0 6px;
      color: #141416;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    th, td {
      border: 1px solid #d4d4d8;
      padding: 6px 8px;
      vertical-align: top;
    }
    th {
      background: #f4f4f5;
      font-weight: 700;
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    th.num, td.num {
      text-align: center;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    td.subject { font-weight: 600; }
    td.bold { font-weight: 700; }
    td.notes { font-size: 10px; color: #3f3f46; }
    .pred {
      display: inline-block;
      min-width: 22px;
      padding: 1px 6px;
      border-radius: 999px;
      background: #141416;
      color: #ffffff;
      font-weight: 700;
      font-size: 10px;
    }
    .summary-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      padding: 8px 12px;
      margin-top: 4px;
      font-size: 11px;
    }
    .weight-note {
      font-size: 10px;
      color: #52525b;
      margin-top: 4px;
    }
    .att-table th, .att-table td {
      width: 25%;
      text-align: center;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 28px;
      page-break-inside: avoid;
    }
    .sig-col {
      text-align: center;
    }
    .sig-space {
      height: 54px;
    }
    .sig-name {
      font-weight: 700;
      border-top: 1px solid #141416;
      display: inline-block;
      min-width: 170px;
      padding-top: 4px;
    }
    .disclaimer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px dashed #d4d4d8;
      font-size: 9.5px;
      color: #71717a;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="school">${escapeHtml(schoolName)}</div>
      <div class="doc-title">Rapor Digital / Ringkasan Hasil Belajar Ujian</div>
    </div>
    <div class="doc-badge">Semester ${data.semester} · TA ${escapeHtml(data.academicYear)}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-row"><span class="meta-label">Nama Siswa</span><span class="meta-value">: ${escapeHtml(data.studentName)}</span></div>
    <div class="meta-row"><span class="meta-label">Kelas</span><span class="meta-value">: ${escapeHtml(data.className)}</span></div>
    <div class="meta-row"><span class="meta-label">NIS</span><span class="meta-value">: ${escapeHtml(data.nis || "-")}</span></div>
    <div class="meta-row"><span class="meta-label">Tanggal Cetak</span><span class="meta-value">: ${escapeHtml(printDate)}</span></div>
  </div>

  <div class="section-title">Capaian Nilai Ujian (UH, UTS, UAS)</div>
  <table>
    <thead>
      <tr>
        <th class="num" style="width: 30px;">No</th>
        <th style="width: 22%;">Mata Pelajaran</th>
        <th class="num" style="width: 8%;">UH</th>
        <th class="num" style="width: 8%;">UTS</th>
        <th class="num" style="width: 8%;">UAS</th>
        <th class="num" style="width: 10%;">Akhir</th>
        <th class="num" style="width: 10%;">Predikat</th>
        <th>Catatan Guru</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="summary-bar">
    <span>Jumlah Mata Pelajaran: <strong>${data.rows.length}</strong></span>
    <span>Rata-rata Nilai Akhir: <strong>${data.overallAverage} / 100</strong></span>
  </div>
  <div class="weight-note">
    Keterangan bobot Nilai Akhir: 40% rata-rata Ujian Harian (UH) + 30% UTS + 30% UAS (dinormalisasi bila sebagian ujian belum terlaksana). Predikat: A (&ge;90), B (80-89), C (70-79), D (&lt;70).
  </div>

  ${attendanceHtml}

  <div class="signatures">
    <div class="sig-col">
      <div>Mengetahui,</div>
      <div>Orang Tua / Wali Murid</div>
      <div class="sig-space"></div>
      <div class="sig-name">( ...................................... )</div>
    </div>
    <div class="sig-col">
      <div>${escapeHtml(printDate)}</div>
      <div>Wali Kelas</div>
      <div class="sig-space"></div>
      <div class="sig-name">${escapeHtml(homeroom)}</div>
    </div>
  </div>

  <div class="disclaimer">
    Dokumen ini adalah Rapor Digital / Ringkasan Hasil Belajar dari sistem NeoSchola untuk pemantauan wali murid, bukan pengganti dokumen resmi e-Rapor Dapodik.
  </div>
</body>
</html>`;
}

export async function exportReportCardPdf(
  data: ReportCardPdfData
): Promise<{ ok: boolean; message?: string }> {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const html = buildReportCardHtml(data);
    const safeName = (data.studentName || "Siswa")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-|-$/g, "");

    const downloadHtmlFallback = (): boolean => {
      try {
        const blob = new Blob([html], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Rapor-Digital-${safeName || "Siswa"}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        return true;
      } catch {
        return false;
      }
    };

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.top = "0";
    iframe.style.width = "794px";
    iframe.style.height = "1123px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!doc || !win) {
      document.body.removeChild(iframe);
      if (downloadHtmlFallback()) {
        return { ok: true };
      }
      return { ok: false, message: "Gagal membuka dialog cetak PDF pada browser." };
    }

    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    try {
      if (typeof win.print !== "function") {
        cleanup();
        return downloadHtmlFallback()
          ? { ok: true }
          : { ok: false, message: "Browser tidak mendukung cetak PDF." };
      }
      win.addEventListener?.("afterprint", cleanup, { once: true });
      win.focus();
      win.print();
      setTimeout(cleanup, 60_000);
      return { ok: true };
    } catch {
      cleanup();
      if (downloadHtmlFallback()) {
        return { ok: true };
      }
      return { ok: false, message: "Gagal membuka dialog cetak PDF pada browser." };
    }
  }

  // Fallback native (iOS / Android) tanpa dependency native tambahan
  const lines = [
    `RAPOR DIGITAL - ${data.schoolName || "SDN Nusantara Harapan"}`,
    `Nama: ${data.studentName} (${data.className}) | NIS: ${data.nis || "-"}`,
    `Semester ${data.semester} | TA ${data.academicYear}`,
    "",
    ...data.rows.map(
      (r) =>
        `- ${r.subject}: UH ${formatScoreCell(r.uhAvg)}, UTS ${formatScoreCell(
          r.utsScore
        )}, UAS ${formatScoreCell(r.uasScore)} => Akhir ${r.finalScore} (${r.predicate})`
    ),
    "",
    `Rata-rata Nilai Akhir: ${data.overallAverage} / 100`,
  ];

  await Share.share({
    title: `Rapor Digital ${data.studentName}`,
    message: lines.join("\n"),
  });
  return { ok: true };
}
