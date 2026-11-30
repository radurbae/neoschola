import { Platform } from "react-native";

export const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MAX_XLSX_SIZE_BYTES = 5 * 1024 * 1024;

const BULAN_INDONESIA = [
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
] as const;

export interface PickedXlsxFile {
  filename: string;
  base64: string;
  sizeBytes: number;
}

export function downloadBinaryFile(
  bytes: Uint8Array,
  filename: string,
  mimeType: string = XLSX_MIME
): void {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    throw new Error(
      "Unduh file Excel saat ini tersedia melalui versi browser (Web/PWA)."
    );
  }

  const bufferSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([bufferSlice], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export function downloadUtf8Csv(content: string, filename: string): void {
  const withBom = `\uFEFF${content}`;
  let bytes: Uint8Array;
  if (typeof TextEncoder !== "undefined") {
    bytes = new TextEncoder().encode(withBom);
  } else {
    const encoded = unescape(encodeURIComponent(withBom));
    bytes = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) {
      bytes[i] = encoded.charCodeAt(i);
    }
  }
  downloadBinaryFile(bytes, filename, "text/csv;charset=utf-8");
}

export function pickXlsxFileAsBase64(): Promise<PickedXlsxFile | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return Promise.reject(
      new Error(
        "Unggah file Excel (.xlsx) saat ini tersedia melalui versi browser (Web/PWA)."
      )
    );
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = `.xlsx,${XLSX_MIME}`;
    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";
    document.body.appendChild(input);

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      input.removeEventListener("change", handleChange);
      input.removeEventListener("cancel", handleCancel);
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleWindowFocus);
      }
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finishResolve = (value: PickedXlsxFile | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const finishReject = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const handleCancel = () => {
      finishResolve(null);
    };

    const handleWindowFocus = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
      }
      focusTimer = setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finishResolve(null);
        }
      }, 450);
    };

    const handleChange = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      const file = input.files?.[0];
      if (!file) {
        finishResolve(null);
        return;
      }

      if (file.size > MAX_XLSX_SIZE_BYTES) {
        finishReject(
          new Error(
            "Ukuran file maksimal 5 MB. Perkecil file Excel Anda lalu coba kembali."
          )
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const rawResult = typeof reader.result === "string" ? reader.result : "";
        const commaIndex = rawResult.indexOf(",");
        const base64 = commaIndex >= 0 ? rawResult.slice(commaIndex + 1) : rawResult;
        if (!base64) {
          finishReject(new Error("Gagal membaca isi file Excel."));
          return;
        }
        finishResolve({
          filename: file.name,
          base64,
          sizeBytes: file.size,
        });
      };
      reader.onerror = () => {
        finishReject(new Error("File Excel gagal dibaca oleh browser."));
      };
      reader.readAsDataURL(file);
    };

    input.addEventListener("change", handleChange);
    input.addEventListener("cancel", handleCancel);
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleWindowFocus);
    }
    input.click();
  });
}

function parseYearMonthParts(ym: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const parts = parseYearMonthParts(ym);
  if (!parts) return ym;
  const totalMonths = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (((totalMonths % 12) + 12) % 12) + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatYearMonthId(ym: string): string {
  const parts = parseYearMonthParts(ym);
  if (!parts) return ym;
  const monthName = BULAN_INDONESIA[parts.month - 1] || String(parts.month);
  return `${monthName} ${parts.year}`;
}
