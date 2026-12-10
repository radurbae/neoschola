import type { Language } from "./types";

const SHORT_MONTHS: Record<Language, string[]> = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const LONG_MONTHS: Record<Language, string[]> = {
  id: [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
};

const WEEKDAYS: Record<Language, string[]> = {
  id: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

/**
 * Tanggal dari server bisa berbentuk "YYYY-MM-DD HH:mm:ss" (UTC) atau
 * "YYYY-MM-DD" (tanggal kalender lokal). Samakan dulu sebelum diparse.
 */
export function normalizeTimestamp(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return `${trimmed.replace(" ", "T")}Z`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00+07:00`;
  }
  return trimmed;
}

/** Tanggal singkat dalam zona WIB, misal "12 Des 2026" atau "12 Dec 2026". */
export function formatShortDateWib(
  language: Language,
  dateStr: string,
  opts?: { includeDay?: boolean }
): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;
  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const months = SHORT_MONTHS[language] ?? SHORT_MONTHS.id;
  const base = `${wib.getUTCDate()} ${months[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
  if (!opts?.includeDay) return base;
  const days = WEEKDAYS[language] ?? WEEKDAYS.id;
  return `${days[wib.getUTCDay()]}, ${base}`;
}

const SHORT_WEEKDAYS_MONDAY_FIRST: Record<Language, string[]> = {
  id: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};

/** Label hari singkat, dimulai dari Senin seperti kalender sekolah. */
export function getShortWeekdays(language: Language): string[] {
  return SHORT_WEEKDAYS_MONDAY_FIRST[language] ?? SHORT_WEEKDAYS_MONDAY_FIRST.id;
}

/** Nama bulan + tahun dalam WIB, misal "Desember 2026" dari "2026-12". */
export function formatMonthYearWib(
  language: Language,
  monthStr: string
): string {
  const year = Number(monthStr.slice(0, 4));
  const monthIdx = Number(monthStr.slice(5, 7)) - 1;
  const months = LONG_MONTHS[language] ?? LONG_MONTHS.id;
  const name = months[monthIdx];
  return name ? `${name} ${year}` : monthStr;
}

/** Tanggal panjang, dengan nama hari bila diminta. */
export function formatLongDateWib(
  language: Language,
  dateStr: string,
  opts?: { includeDay?: boolean }
): string {
  if (!dateStr) return "-";
  const parsed = new Date(normalizeTimestamp(dateStr));
  if (isNaN(parsed.getTime())) return dateStr;
  const wib = new Date(parsed.getTime() + 7 * 3600000);
  const months = LONG_MONTHS[language] ?? LONG_MONTHS.id;
  const base = `${wib.getUTCDate()} ${months[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
  if (!opts?.includeDay) return base;
  const days = WEEKDAYS[language] ?? WEEKDAYS.id;
  return `${days[wib.getUTCDay()]}, ${base}`;
}
