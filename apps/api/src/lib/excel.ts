import ExcelJS from "exceljs";
import JSZip from "jszip";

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

export interface ParsedScheduleImportRow {
  row: number;
  class_name: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  subject: string;
  teacher_identifier: string;
  room: string;
}

export interface ParsedTeacherImportRow {
  row: number;
  full_name: string;
  email: string;
  phone: string;
  homeroom_class_name: string;
}

export interface ParsedGuardianImportRow {
  row: number;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string;
  student_nis: string;
  relationship: string;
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

const FORMULA_INJECTION_REGEX = /^([\t\r\n]|\s*[=+\-@])/;
const MAX_XLSX_ZIP_ENTRIES = 64;
const MAX_XLSX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_XLSX_COMPRESSION_RATIO = 100;

async function assertSafeXlsxZip(buffer: Uint8Array): Promise<void> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error("api.import.excelInvalid");
  }

  const entries = Object.values(zip.files);
  if (entries.length === 0 || entries.length > MAX_XLSX_ZIP_ENTRIES) {
    throw new Error("api.import.excelStructureInvalid");
  }

  let totalUncompressed = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    const internal = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    const declaredSize = internal?.uncompressedSize;
    if (typeof declaredSize === "number" && declaredSize > 0) {
      totalUncompressed += declaredSize;
      if (totalUncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
        throw new Error("api.import.excelTooLarge");
      }
    }
  }

  if (
    buffer.byteLength > 0 &&
    totalUncompressed / buffer.byteLength > MAX_XLSX_COMPRESSION_RATIO
  ) {
    throw new Error("api.import.excelSuspicious");
  }
}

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
  await assertSafeXlsxZip(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
  } catch {
    throw new Error("api.import.excelInvalid");
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) {
    throw new Error("api.import.excelNoSheet");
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
      "api.import.studentHeaderInvalid"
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
        "api.import.tooManyRows"
      );
    }
  }

  return rows;
}

async function buildImportTemplateWithGuide(
  sheetName: string,
  columns: ExcelColumnSpec[],
  sampleRows: Record<string, string>[],
  guideRows: Array<{ kolom: string; status: string; format: string; keterangan: string }>
): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NeoSchola";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width ?? 22,
  }));
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  columns.forEach((col, idx) => {
    applyCellStyle(headerRow.getCell(idx + 1), col, {
      bold: true,
      fillArgb: "FFE2E8F0",
    });
  });

  for (const sample of sampleRows) {
    const added = sheet.addRow(sample);
    columns.forEach((col, idx) => {
      applyCellStyle(added.getCell(idx + 1), col);
    });
  }

  const guideSheet = workbook.addWorksheet("Petunjuk");
  const guideCols: ExcelColumnSpec[] = [
    { header: "kolom", key: "kolom", width: 22 },
    { header: "status", key: "status", width: 12 },
    { header: "contoh_format", key: "format", width: 28 },
    { header: "keterangan", key: "keterangan", width: 52 },
  ];
  guideSheet.columns = guideCols.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
  }));
  const guideHeader = guideSheet.getRow(1);
  guideCols.forEach((col, idx) => {
    applyCellStyle(guideHeader.getCell(idx + 1), col, {
      bold: true,
      fillArgb: "FFF1F5F9",
    });
  });
  for (const row of guideRows) {
    const added = guideSheet.addRow(row);
    guideCols.forEach((col, idx) => {
      applyCellStyle(added.getCell(idx + 1), col);
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

async function parseImportSheet<T extends { row: number }>(
  buffer: Uint8Array,
  aliases: Record<string, keyof Omit<T, "row">>,
  requiredAny: Array<keyof Omit<T, "row">>,
  createEmptyRow: (rowNumber: number) => T,
  notRecognizedMessage: string
): Promise<T[]> {
  await assertSafeXlsxZip(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
  } catch {
    throw new Error("api.import.excelInvalid");
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) {
    throw new Error("api.import.excelNoSheet");
  }

  const headerRow = sheet.getRow(1);
  const colToField = new Map<number, keyof Omit<T, "row">>();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const rawHeader = extractCellString(cell.value)
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const mapped = aliases[rawHeader];
    if (mapped && !Array.from(colToField.values()).includes(mapped)) {
      colToField.set(colNumber, mapped);
    }
  });

  if (!Array.from(colToField.values()).some((f) => requiredAny.includes(f))) {
    throw new Error(notRecognizedMessage);
  }

  const rows: T[] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const record = createEmptyRow(r);
    let hasAnyCellValue = false;

    excelRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = extractCellString(cell.value);
      if (text !== "") hasAnyCellValue = true;
      const field = colToField.get(colNumber);
      if (field) {
        (record as Record<string, unknown>)[String(field)] = text;
      }
    });

    if (!hasAnyCellValue) continue;
    rows.push(record);
    if (rows.length > MAX_STUDENT_IMPORT_ROWS) {
      throw new Error(
        "api.import.tooManyRows"
      );
    }
  }

  return rows;
}

export async function buildTeacherImportTemplateBuffer(): Promise<
  Uint8Array<ArrayBuffer>
> {
  return buildImportTemplateWithGuide(
    "Template Impor Guru",
    [
      { header: "full_name", key: "full_name", width: 28 },
      { header: "email", key: "email", width: 30 },
      { header: "phone", key: "phone", width: 18 },
      { header: "homeroom_class_name", key: "homeroom_class_name", width: 22 },
    ],
    [
      {
        full_name: "Budi Santoso, S.Pd.",
        email: "budi.santoso@contoh.sch.id",
        phone: "081234500111",
        homeroom_class_name: "Kelas 4A",
      },
    ],
    [
      { kolom: "full_name", status: "Wajib", format: "Budi Santoso, S.Pd.", keterangan: "Nama lengkap guru beserta gelar." },
      { kolom: "email", status: "Wajib", format: "budi.santoso@contoh.sch.id", keterangan: "Email unik untuk login akun guru." },
      { kolom: "phone", status: "Opsional", format: "081234500111", keterangan: "Nomor HP/WhatsApp guru." },
      { kolom: "homeroom_class_name", status: "Opsional", format: "Kelas 4A", keterangan: "Nama kelas jika sekaligus ditugaskan sebagai wali kelas." },
    ]
  );
}

const TEACHER_HEADER_ALIASES: Record<
  string,
  keyof Omit<ParsedTeacherImportRow, "row">
> = {
  full_name: "full_name",
  nama_lengkap: "full_name",
  nama_guru: "full_name",
  nama: "full_name",
  email: "email",
  email_guru: "email",
  phone: "phone",
  no_hp: "phone",
  telepon: "phone",
  hp: "phone",
  homeroom_class_name: "homeroom_class_name",
  wali_kelas: "homeroom_class_name",
  kelas_wali: "homeroom_class_name",
  kelas: "homeroom_class_name",
};

export async function parseTeacherImportXlsx(
  buffer: Uint8Array
): Promise<ParsedTeacherImportRow[]> {
  return parseImportSheet<ParsedTeacherImportRow>(
    buffer,
    TEACHER_HEADER_ALIASES,
    ["full_name", "email"],
    (row) => ({ row, full_name: "", email: "", phone: "", homeroom_class_name: "" }),
    "api.import.teacherHeaderInvalid"
  );
}

export async function buildGuardianImportTemplateBuffer(): Promise<
  Uint8Array<ArrayBuffer>
> {
  return buildImportTemplateWithGuide(
    "Template Impor Orang Tua",
    [
      { header: "guardian_name", key: "guardian_name", width: 26 },
      { header: "guardian_email", key: "guardian_email", width: 30 },
      { header: "guardian_phone", key: "guardian_phone", width: 18 },
      { header: "student_nis", key: "student_nis", width: 18 },
      { header: "relationship", key: "relationship", width: 16 },
    ],
    [
      {
        guardian_name: "Siti Aminah",
        guardian_email: "siti.aminah@contoh.sch.id",
        guardian_phone: "081234500222",
        student_nis: "202404002",
        relationship: "Ibu",
      },
    ],
    [
      { kolom: "guardian_name", status: "Wajib", format: "Siti Aminah", keterangan: "Nama lengkap orang tua / wali murid." },
      { kolom: "guardian_email", status: "Wajib", format: "siti.aminah@contoh.sch.id", keterangan: "Email aktif wali. Jika belum terdaftar, akun baru dibuat otomatis." },
      { kolom: "guardian_phone", status: "Opsional", format: "081234500222", keterangan: "Nomor HP/WhatsApp wali murid." },
      { kolom: "student_nis", status: "Wajib", format: "202404002", keterangan: "NIS siswa aktif yang akan ditautkan ke wali murid ini." },
      { kolom: "relationship", status: "Opsional", format: "Ayah / Ibu / Wali", keterangan: "Hubungan dengan siswa. Default: Wali Murid." },
    ]
  );
}

const GUARDIAN_HEADER_ALIASES: Record<
  string,
  keyof Omit<ParsedGuardianImportRow, "row">
> = {
  guardian_name: "guardian_name",
  nama_wali: "guardian_name",
  nama_orang_tua: "guardian_name",
  nama_ortu: "guardian_name",
  nama: "guardian_name",
  guardian_email: "guardian_email",
  email_wali: "guardian_email",
  email_orang_tua: "guardian_email",
  email: "guardian_email",
  guardian_phone: "guardian_phone",
  no_hp: "guardian_phone",
  no_hp_wali: "guardian_phone",
  phone: "guardian_phone",
  student_nis: "student_nis",
  nis_siswa: "student_nis",
  nis: "student_nis",
  relationship: "relationship",
  hubungan: "relationship",
};

export async function parseGuardianImportXlsx(
  buffer: Uint8Array
): Promise<ParsedGuardianImportRow[]> {
  return parseImportSheet<ParsedGuardianImportRow>(
    buffer,
    GUARDIAN_HEADER_ALIASES,
    ["guardian_email", "student_nis"],
    (row) => ({
      row,
      guardian_name: "",
      guardian_email: "",
      guardian_phone: "",
      student_nis: "",
      relationship: "",
    }),
    "api.import.guardianHeaderInvalid"
  );
}

export async function buildScheduleImportTemplateBuffer(): Promise<
  Uint8Array<ArrayBuffer>
> {
  return buildImportTemplateWithGuide(
    "Template Impor Jadwal",
    [
      { header: "class_name", key: "class_name", width: 18 },
      { header: "day_of_week", key: "day_of_week", width: 14 },
      { header: "start_time", key: "start_time", width: 14 },
      { header: "end_time", key: "end_time", width: 14 },
      { header: "subject", key: "subject", width: 26 },
      { header: "teacher_identifier", key: "teacher_identifier", width: 28 },
      { header: "room", key: "room", width: 18 },
    ],
    [
      {
        class_name: "Kelas 4A",
        day_of_week: "SENIN",
        start_time: "07:30",
        end_time: "09:00",
        subject: "Matematika",
        teacher_identifier: "guru.ani@neoschola.demo",
        room: "Ruang 4A",
      },
    ],
    [
      { kolom: "class_name", status: "Wajib", format: "Kelas 4A", keterangan: "Nama kelas aktif yang terdaftar di sistem." },
      { kolom: "day_of_week", status: "Wajib", format: "SENIN / SELASA / ... / SABTU", keterangan: "Hari pelajaran dalam huruf kapital (SENIN-SABTU)." },
      { kolom: "start_time", status: "Wajib", format: "07:30", keterangan: "Jam mulai pelajaran format HH:MM (WIB)." },
      { kolom: "end_time", status: "Wajib", format: "09:00", keterangan: "Jam selesai pelajaran format HH:MM (WIB), harus setelah start_time." },
      { kolom: "subject", status: "Wajib", format: "Matematika", keterangan: "Nama mata pelajaran." },
      { kolom: "teacher_identifier", status: "Wajib", format: "guru.ani@neoschola.demo", keterangan: "Email atau nama lengkap guru pengampu yang terdaftar." },
      { kolom: "room", status: "Opsional", format: "Ruang 4A", keterangan: "Nama ruang kelas." },
    ]
  );
}

const SCHEDULE_HEADER_ALIASES: Record<
  string,
  keyof Omit<ParsedScheduleImportRow, "row">
> = {
  class_name: "class_name",
  kelas: "class_name",
  rombel: "class_name",
  day_of_week: "day_of_week",
  hari: "day_of_week",
  start_time: "start_time",
  jam_mulai: "start_time",
  mulai: "start_time",
  end_time: "end_time",
  jam_selesai: "end_time",
  selesai: "end_time",
  subject: "subject",
  mata_pelajaran: "subject",
  mapel: "subject",
  teacher_identifier: "teacher_identifier",
  email_guru: "teacher_identifier",
  nama_guru: "teacher_identifier",
  guru: "teacher_identifier",
  room: "room",
  ruang: "room",
  ruangan: "room",
};

export async function parseScheduleImportXlsx(
  buffer: Uint8Array
): Promise<ParsedScheduleImportRow[]> {
  return parseImportSheet<ParsedScheduleImportRow>(
    buffer,
    SCHEDULE_HEADER_ALIASES,
    ["class_name", "day_of_week", "subject"],
    (row) => ({
      row,
      class_name: "",
      day_of_week: "",
      start_time: "",
      end_time: "",
      subject: "",
      teacher_identifier: "",
      room: "",
    }),
    "api.import.scheduleHeaderInvalid"
  );
}
