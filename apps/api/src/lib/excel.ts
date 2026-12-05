import ExcelJS from "exceljs";

export const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const MAX_STUDENT_IMPORT_ROWS = 500;

export interface ExcelColumnSpec {
  header: string;
  key: string;
  width?: number;
  numFmt?: string;
  alignment?: "left" | "center" | "right";
}

export interface BuildWorkbookOptions {
  sheetName: string;
  columns: ExcelColumnSpec[];
  rows: Record<string, string | number | boolean | null | undefined>[];
  summaryRow?: Record<string, string | number | null | undefined>;
}

export interface ParsedStudentImportRow {
  row: number;
  nis: string;
  nisn: string;
  full_name: string;
  nickname: string;
  class_name: string;
  gender: string;
  birth_date: string;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string;
  relationship: string;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

/**
 * Mencegah Excel formula injection dengan menambahkan prefix apostrof
 * jika string diawali karakter formula (=, +, -, @, tab, CR).
 */
export function sanitizeExcelCell(
  value: unknown
): string | number | boolean {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  const text = String(value);
  if (FORMULA_INJECTION_REGEX.test(text)) {
    return `'${text}`;
  }
  return text;
}

function applyCellStyle(
  cell: ExcelJS.Cell,
  col: ExcelColumnSpec,
  options?: { bold?: boolean; fillArgb?: string }
): void {
  cell.border = THIN_BORDER;
  cell.alignment = {
    vertical: "middle",
    horizontal: col.alignment ?? (typeof cell.value === "number" ? "right" : "left"),
  };
  if (col.numFmt && typeof cell.value === "number") {
    cell.numFmt = col.numFmt;
  }
  if (options?.bold) {
    cell.font = { bold: true };
  }
  if (options?.fillArgb) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: options.fillArgb },
    };
  }
}

export async function buildWorkbookBuffer(
  options: BuildWorkbookOptions
): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NeoSchola";
  workbook.created = new Date();

  const safeSheetName =
    options.sheetName
      .replace(/[*?:\\/[\]]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 31) || "Sheet1";
  const sheet = workbook.addWorksheet(safeSheetName);

  const maxLengths = options.columns.map((col) => col.header.length);

  sheet.columns = options.columns.map((col) => ({
    header: sanitizeExcelCell(col.header) as string,
    key: col.key,
    width: col.width ?? Math.max(col.header.length + 4, 14),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  options.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    applyCellStyle(cell, { ...col, alignment: "left" }, {
      bold: true,
      fillArgb: "FFF1F5F9",
    });
  });

  for (const rowData of options.rows) {
    const sanitizedRow: Record<string, string | number | boolean> = {};
    options.columns.forEach((col, idx) => {
      const val = sanitizeExcelCell(rowData[col.key]);
      sanitizedRow[col.key] = val;
      const len = String(val).length;
      if (len > maxLengths[idx]) maxLengths[idx] = len;
    });
    const addedRow = sheet.addRow(sanitizedRow);
    options.columns.forEach((col, idx) => {
      applyCellStyle(addedRow.getCell(idx + 1), col);
    });
  }

  if (options.summaryRow) {
    const sanitizedSummary: Record<string, string | number | boolean> = {};
    options.columns.forEach((col, idx) => {
      const raw = options.summaryRow?.[col.key];
      const val = raw === undefined ? "" : sanitizeExcelCell(raw);
      sanitizedSummary[col.key] = val;
      const len = String(val).length;
      if (len > maxLengths[idx]) maxLengths[idx] = len;
    });
    const summary = sheet.addRow(sanitizedSummary);
    options.columns.forEach((col, idx) => {
      applyCellStyle(summary.getCell(idx + 1), col, {
        bold: true,
        fillArgb: "FFF8FAFC",
      });
    });
  }

  options.columns.forEach((col, idx) => {
    const targetCol = sheet.getColumn(idx + 1);
    targetCol.width = col.width ?? Math.min(Math.max(maxLengths[idx] + 4, 12), 48);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

export async function buildStudentImportTemplateBuffer(): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NeoSchola";
  workbook.created = new Date();

  const dataSheet = workbook.addWorksheet("Data Siswa");
  const columns: ExcelColumnSpec[] = [
    { header: "nis", key: "nis", width: 14 },
    { header: "nisn", key: "nisn", width: 16 },
    { header: "full_name", key: "full_name", width: 26 },
    { header: "nickname", key: "nickname", width: 16 },
    { header: "class_name", key: "class_name", width: 14 },
    { header: "gender", key: "gender", width: 10, alignment: "center" },
    { header: "birth_date", key: "birth_date", width: 14, alignment: "center" },
    { header: "guardian_name", key: "guardian_name", width: 24 },
    { header: "guardian_email", key: "guardian_email", width: 30 },
    { header: "guardian_phone", key: "guardian_phone", width: 18 },
    { header: "relationship", key: "relationship", width: 14 },
  ];

  dataSheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  const headerRow = dataSheet.getRow(1);
  headerRow.height = 24;
  columns.forEach((col, idx) => {
    applyCellStyle(headerRow.getCell(idx + 1), col, {
      bold: true,
      fillArgb: "FFF1F5F9",
    });
  });

  const sampleRows = [
    {
      nis: "202604099",
      nisn: "0169990001",
      full_name: "Aisyah Zahra",
      nickname: "Aisyah",
      class_name: "Kelas 4A",
      gender: "P",
      birth_date: "2016-05-14",
      guardian_name: "Ahmad Fauzi",
      guardian_email: "ahmad.fauzi@contoh.sch.id",
      guardian_phone: "081234500001",
      relationship: "AYAH",
    },
    {
      nis: "202602099",
      nisn: "0189990002",
      full_name: "Bagas Prakoso",
      nickname: "Bagas",
      class_name: "Kelas 2B",
      gender: "L",
      birth_date: "2018-09-22",
      guardian_name: "Ratna Dewi",
      guardian_email: "ratna.dewi@contoh.sch.id",
      guardian_phone: "081345600002",
      relationship: "IBU",
    },
  ];

  for (const row of sampleRows) {
    const added = dataSheet.addRow(row);
    columns.forEach((col, idx) => {
      applyCellStyle(added.getCell(idx + 1), col);
    });
  }

  const guideSheet = workbook.addWorksheet("Panduan");
  const guideCols: ExcelColumnSpec[] = [
    { header: "Kolom", key: "kolom", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "Format / Contoh", key: "format", width: 32 },
    { header: "Keterangan", key: "keterangan", width: 52 },
  ];

  guideSheet.columns = guideCols.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  const guideHeader = guideSheet.getRow(1);
  guideHeader.height = 24;
  guideCols.forEach((col, idx) => {
    applyCellStyle(guideHeader.getCell(idx + 1), col, {
      bold: true,
      fillArgb: "FFF1F5F9",
    });
  });

  const guideRows = [
    {
      kolom: "nis",
      status: "Wajib",
      format: "202604099",
      keterangan: "Nomor Induk Siswa unik, tidak boleh duplikat.",
    },
    {
      kolom: "nisn",
      status: "Wajib",
      format: "0169990001",
      keterangan: "Nomor Induk Siswa Nasional unik, tidak boleh duplikat.",
    },
    {
      kolom: "full_name",
      status: "Wajib",
      format: "Aisyah Zahra",
      keterangan: "Nama lengkap siswa sesuai dokumen resmi.",
    },
    {
      kolom: "nickname",
      status: "Opsional",
      format: "Aisyah",
      keterangan: "Jika kosong, otomatis diisi kata pertama nama lengkap.",
    },
    {
      kolom: "class_name",
      status: "Wajib",
      format: "Kelas 4A / Kelas 2B",
      keterangan: "Harus sesuai nama kelas yang terdaftar di sistem.",
    },
    {
      kolom: "gender",
      status: "Wajib",
      format: "L atau P",
      keterangan: "L untuk Laki-laki, P untuk Perempuan.",
    },
    {
      kolom: "birth_date",
      status: "Wajib",
      format: "YYYY-MM-DD (2016-05-14)",
      keterangan: "Tanggal lahir siswa dengan format YYYY-MM-DD.",
    },
    {
      kolom: "guardian_name",
      status: "Wajib",
      format: "Ahmad Fauzi",
      keterangan: "Nama lengkap wali murid.",
    },
    {
      kolom: "guardian_email",
      status: "Wajib",
      format: "ahmad.fauzi@contoh.sch.id",
      keterangan: "Email aktif wali murid. Akun baru dibuat otomatis jika belum terdaftar.",
    },
    {
      kolom: "guardian_phone",
      status: "Opsional",
      format: "081234500001",
      keterangan: "Nomor HP/WhatsApp wali murid.",
    },
    {
      kolom: "relationship",
      status: "Opsional",
      format: "AYAH / IBU / WALI",
      keterangan: "Jika kosong, otomatis diisi 'Wali Murid'.",
    },
  ];

  for (const row of guideRows) {
    const added = guideSheet.addRow(row);
    guideCols.forEach((col, idx) => {
      applyCellStyle(added.getCell(idx + 1), col);
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

const HEADER_ALIASES: Record<string, keyof Omit<ParsedStudentImportRow, "row">> = {
  nis: "nis",
  no_induk: "nis",
  nomor_induk: "nis",
  nisn: "nisn",
  full_name: "full_name",
  nama_lengkap: "full_name",
  nama: "full_name",
  nama_siswa: "full_name",
  nickname: "nickname",
  nama_panggilan: "nickname",
  panggilan: "nickname",
  class_name: "class_name",
  kelas: "class_name",
  rombel: "class_name",
  nama_kelas: "class_name",
  gender: "gender",
  jk: "gender",
  jenis_kelamin: "gender",
  birth_date: "birth_date",
  tanggal_lahir: "birth_date",
  tgl_lahir: "birth_date",
  guardian_name: "guardian_name",
  nama_wali: "guardian_name",
  wali: "guardian_name",
  guardian_email: "guardian_email",
  email_wali: "guardian_email",
  email: "guardian_email",
  guardian_phone: "guardian_phone",
  no_hp_wali: "guardian_phone",
  hp_wali: "guardian_phone",
  telepon_wali: "guardian_phone",
  no_hp: "guardian_phone",
  relationship: "relationship",
  hubungan: "relationship",
};

function extractCellString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text ?? "").join("").trim();
    }
    if ("hyperlink" in value) {
      return String(value.text ?? value.hyperlink ?? "").trim();
    }
    if ("result" in value) {
      return extractCellString(value.result as ExcelJS.CellValue);
    }
    if ("text" in value) {
      return String((value as { text?: unknown }).text ?? "").trim();
    }
  }
  return String(value).trim();
}

export async function parseStudentImportXlsx(
  buffer: Uint8Array
): Promise<ParsedStudentImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
  } catch {
    throw new Error("File bukan dokumen Excel (.xlsx) yang valid atau file rusak.");
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) {
    throw new Error("File Excel tidak memiliki lembar kerja atau kosong.");
  }

  const headerRow = sheet.getRow(1);
  const colToField = new Map<number, keyof Omit<ParsedStudentImportRow, "row">>();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const rawHeader = extractCellString(cell.value)
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const mapped = HEADER_ALIASES[rawHeader];
    if (mapped && !Array.from(colToField.values()).includes(mapped)) {
      colToField.set(colNumber, mapped);
    }
  });

  if (
    !Array.from(colToField.values()).some((f) =>
      ["nis", "nisn", "full_name", "class_name"].includes(f)
    )
  ) {
    throw new Error(
      "Header kolom tidak dikenali. Gunakan template impor siswa NeoSchola."
    );
  }

  const rows: ParsedStudentImportRow[] = [];

  for (let r = 2; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const record: ParsedStudentImportRow = {
      row: r,
      nis: "",
      nisn: "",
      full_name: "",
      nickname: "",
      class_name: "",
      gender: "",
      birth_date: "",
      guardian_name: "",
      guardian_email: "",
      guardian_phone: "",
      relationship: "",
    };

    let hasAnyCellValue = false;
    excelRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = extractCellString(cell.value);
      if (text !== "") {
        hasAnyCellValue = true;
      }
      const field = colToField.get(colNumber);
      if (field) {
        record[field] = text;
      }
    });

    if (!hasAnyCellValue) {
      continue;
    }

    rows.push(record);
    if (rows.length > MAX_STUDENT_IMPORT_ROWS) {
      throw new Error(
        `Jumlah baris data melebihi batas maksimal ${MAX_STUDENT_IMPORT_ROWS} siswa per impor.`
      );
    }
  }

  return rows;
}
