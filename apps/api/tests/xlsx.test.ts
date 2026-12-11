import { describe, test, expect, beforeEach } from "bun:test";
import { Database } from "bun:sqlite";
import ExcelJS from "exceljs";
import { createApp } from "../src/app";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import {
  sanitizeExcelCell,
  parseStudentImportXlsx,
  XLSX_CONTENT_TYPE,
} from "../src/lib/excel";

function setupTestApp(getNow?: () => Date) {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  ensureSchema(db);
  const app = createApp(db, {
    now: getNow ?? (() => new Date("2026-11-25T02:00:00Z")),
    writeRateLimit: { windowMs: 60_000, max: 500 },
  });
  return { app, db };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password = "neoschola123"
): Promise<string> {
  const res = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function buildXlsxBase64(
  headers: string[],
  rows: unknown[][]
): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(headers);
  for (const row of rows) {
    ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer).toString("base64");
}

describe("Excel Import & Export (.xlsx)", () => {
  let app: ReturnType<typeof createApp>;
  let db: Database;
  let adminToken: string;
  let aniToken: string;
  let budiToken: string;

  beforeEach(async () => {
    const setup = setupTestApp();
    app = setup.app;
    db = setup.db;
    await seedDatabase(db, { force: true });
    adminToken = await loginAs(app, "admin.tu@neoschola.demo");
    aniToken = await loginAs(app, "guru.ani@neoschola.demo");
    budiToken = await loginAs(app, "wali.budi@neoschola.demo");
  });

  describe("Excel Helper Unit Tests", () => {
    test("sanitizeExcelCell neutralizes formula injection prefixes", () => {
      expect(sanitizeExcelCell("=SUM(A1)")).toBe("'=SUM(A1)");
      expect(sanitizeExcelCell("+1+1")).toBe("'+1+1");
      expect(sanitizeExcelCell("-A1")).toBe("'-A1");
      expect(sanitizeExcelCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
      expect(sanitizeExcelCell("\tcmd")).toBe("'\tcmd");
      expect(sanitizeExcelCell("\rcmd")).toBe("'\rcmd");
      expect(sanitizeExcelCell("Raka Pratama")).toBe("Raka Pratama");
      expect(sanitizeExcelCell(750000)).toBe(750000);
      expect(sanitizeExcelCell(null)).toBe("");
    });

    test("parseStudentImportXlsx supports Indonesian headers, Date, richText, hyperlink, and skips empty rows", async () => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Data");
      ws.addRow([
        "NIS",
        "NISN",
        "Nama Lengkap",
        "Nama Panggilan",
        "Rombel",
        "JK",
        "Tgl Lahir",
        "Nama Wali",
        "Email Wali",
        "No HP Wali",
        "Hubungan",
      ]);
      ws.addRow([
        202604050,
        "0161112233",
        { richText: [{ text: "Zaki " }, { text: "Ramadhan" }] },
        "",
        "Kelas 4A",
        "l",
        new Date(Date.UTC(2016, 4, 10)),
        "Pak Anton",
        { text: "anton.wali@contoh.id", hyperlink: "mailto:anton.wali@contoh.id" },
        "081299988877",
        "AYAH",
      ]);
      ws.addRow([null, null, null]); // Empty row

      const raw = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
      const parsed = await parseStudentImportXlsx(raw);
      expect(parsed).toHaveLength(1);
      expect(parsed[0]).toMatchObject({
        row: 2,
        nis: "202604050",
        nisn: "0161112233",
        full_name: "Zaki Ramadhan",
        class_name: "Kelas 4A",
        gender: "l",
        birth_date: "2016-05-10",
        guardian_name: "Pak Anton",
        guardian_email: "anton.wali@contoh.id",
        guardian_phone: "081299988877",
        relationship: "AYAH",
      });
    });

    test("parseStudentImportXlsx rejects >500 rows and corrupt files", async () => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Data");
      ws.addRow(["nis", "nisn", "full_name", "class_name"]);
      for (let i = 1; i <= 501; i++) {
        ws.addRow([`N${i}`, `SN${i}`, `Siswa ${i}`, "Kelas 4A"]);
      }
      const tooMany = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
      await expect(parseStudentImportXlsx(tooMany)).rejects.toThrow(
        "api.import.tooManyRows"
      );

      await expect(
        parseStudentImportXlsx(new Uint8Array([1, 2, 3, 4, 5]))
      ).rejects.toThrow();
    });
  });

  describe("Student Import Template & Import Endpoint", () => {
    test("RBAC forbids GUARDIAN and TEACHER from template and import", async () => {
      for (const token of [budiToken, aniToken]) {
        const resTpl = await app.request("/api/students/import/template", {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(resTpl.status).toBe(403);

        const resImp = await app.request("/api/students/import", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ file_base64: "QQ==", dry_run: true }),
        });
        expect(resImp.status).toBe(403);
      }
    });

    test("GET /api/students/import/template returns valid 2-sheet xlsx", async () => {
      const res = await app.request("/api/students/import/template", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(XLSX_CONTENT_TYPE);
      expect(res.headers.get("content-disposition")).toContain(
        "template-impor-siswa-neoschola.xlsx"
      );

      const ab = await res.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(ab);

      expect(wb.worksheets.map((w) => w.name)).toEqual(["Data Siswa", "Panduan"]);
      const dataSheet = wb.getWorksheet("Data Siswa")!;
      expect(dataSheet.rowCount).toBe(3); // 1 header + 2 sample rows
      const headerValues = dataSheet.getRow(1).values as unknown[];
      expect(headerValues.slice(1)).toEqual([
        "nis",
        "nisn",
        "full_name",
        "nickname",
        "class_name",
        "gender",
        "birth_date",
        "guardian_name",
        "guardian_email",
        "guardian_phone",
        "relationship",
      ]);
    });

    test("POST /api/students/import dry_run=true validates without modifying DB", async () => {
      const tplRes = await app.request("/api/students/import/template", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const tplBase64 = Buffer.from(await tplRes.arrayBuffer()).toString("base64");

      const beforeStudents = (
        db.query("SELECT COUNT(*) as c FROM students").get() as { c: number }
      ).c;

      const res = await app.request("/api/students/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ file_base64: tplBase64, dry_run: true }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.dry_run).toBe(true);
      expect(body.total_rows).toBe(2);
      expect(body.valid_count).toBe(2);
      expect(body.imported_count).toBe(0);
      expect(body.error_count).toBe(0);
      expect(body.created_guardians).toEqual([]);
      expect(body.preview[0].guardian_action).toBe("CREATE");

      const afterStudents = (
        db.query("SELECT COUNT(*) as c FROM students").get() as { c: number }
      ).c;
      expect(afterStudents).toBe(beforeStudents);
    });

    test("POST /api/students/import dry_run=false imports students, links existing & creates new guardian credentials usable for login", async () => {
      const fileBase64 = await buildXlsxBase64(
        [
          "nis",
          "nisn",
          "full_name",
          "nickname",
          "class_name",
          "gender",
          "birth_date",
          "guardian_name",
          "guardian_email",
          "guardian_phone",
          "relationship",
        ],
        [
          [
            "202604010",
            "0160001111",
            "Fajar Nugroho",
            "",
            "Kelas 4A",
            "l",
            "2016-07-01",
            "Dedi Nugroho",
            "DEDI.WALI@EXAMPLE.COM",
            "081211122233",
            "",
          ],
          [
            "202602010",
            "0180002222",
            "Citra Nugroho",
            "Citra",
            "2B",
            "p",
            "2018-03-15",
            "Dedi Nugroho",
            "dedi.wali@example.com",
            "081211122233",
            "AYAH",
          ],
          [
            "202604011",
            "0160003333",
            "Laras Santoso",
            "Laras",
            "Kelas 4A",
            "P",
            "2016-09-09",
            "Budi Santoso",
            "wali.budi@neoschola.demo",
            "081234567890",
            "AYAH",
          ],
        ]
      );

      const res = await app.request("/api/students/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ file_base64: fileBase64, dry_run: false }),
      });

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.dry_run).toBe(false);
      expect(body.total_rows).toBe(3);
      expect(body.valid_count).toBe(3);
      expect(body.imported_count).toBe(3);
      expect(body.error_count).toBe(0);

      // 2 siblings share 1 new guardian account
      expect(body.created_guardians).toHaveLength(1);
      const cred = body.created_guardians[0];
      expect(cred.guardian_email).toBe("dedi.wali@example.com");
      expect(cred.temporary_password).toHaveLength(8);
      expect(cred.student_names).toEqual(["Fajar Nugroho", "Citra Nugroho"]);

      // Verify nickname & relationship fallbacks in DB
      const fajar = db
        .query("SELECT id, nickname FROM students WHERE nis = '202604010'")
        .get() as { id: string; nickname: string } | null;
      expect(fajar?.nickname).toBe("Fajar");

      const fajarRel = db
        .query("SELECT relationship FROM guardian_students WHERE student_id = ?")
        .get(fajar!.id) as { relationship: string } | null;
      expect(fajarRel?.relationship).toBe("Wali Murid");

      // Verify existing guardian Budi now also owns Laras
      const larasLink = db
        .query(
          `SELECT gs.guardian_id FROM guardian_students gs
           JOIN students s ON gs.student_id = s.id
           WHERE s.nis = '202604011'`
        )
        .get() as { guardian_id: string } | null;
      expect(larasLink?.guardian_id).toBe("usr_budi");

      // Verify newly created guardian can log in using returned temporary_password
      const loginRes = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cred.guardian_email,
          password: cred.temporary_password,
        }),
      });
      expect(loginRes.status).toBe(200);
      const loginData = (await loginRes.json()) as any;
      expect(loginData.user.role).toBe("GUARDIAN");
    });

    test("POST /api/students/import rejects all rows atomically on validation errors", async () => {
      const beforeCount = (
        db.query("SELECT COUNT(*) as c FROM students").get() as { c: number }
      ).c;

      const fileBase64 = await buildXlsxBase64(
        [
          "nis",
          "nisn",
          "full_name",
          "class_name",
          "gender",
          "birth_date",
          "guardian_name",
          "guardian_email",
        ],
        [
          // Valid row
          [
            "202699001",
            "0199990001",
            "Siswa Lolos",
            "Kelas 4A",
            "L",
            "2016-01-10",
            "Wali Satu",
            "wali1@example.com",
          ],
          // Duplicate DB NIS & NISN + non-existent class + teacher email
          [
            "202404001",
            "0123456789",
            "Siswa Salah",
            "Kelas 9Z",
            "X",
            "2016-02-30",
            "Guru Ani",
            "guru.ani@neoschola.demo",
          ],
          // Duplicate in-file NIS + admin email
          [
            "202699001",
            "0199990003",
            "Siswa Duplikat",
            "Kelas 2B",
            "P",
            "2017-03-10",
            "Admin TU",
            "admin.tu@neoschola.demo",
          ],
        ]
      );

      const res = await app.request("/api/students/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ file_base64: fileBase64, dry_run: false }),
      });

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.imported_count).toBe(0);
      expect(body.error_count).toBeGreaterThan(0);

      const messages = (body.errors as any[]).map((e) => `${e.field}:${e.message}`).join(" | ");
      expect(messages).toContain("nis:");
      expect(messages).toContain("nisn:");
      expect(messages).toContain("class_name:");
      expect(messages).toContain("gender:");
      expect(messages).toContain("birth_date:");
      expect(messages).toContain("guardian_email:");

      const afterCount = (
        db.query("SELECT COUNT(*) as c FROM students").get() as { c: number }
      ).c;
      expect(afterCount).toBe(beforeCount);
    });
  });

  describe("Attendance Export Endpoint", () => {
    test("RBAC enforces GUARDIAN=403 and TEACHER restricted to homeroom class", async () => {
      const guardianRes = await app.request("/api/attendance/export?month=2026-11", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(guardianRes.status).toBe(403);

      // guru.ani is homeroom of cls_4a, NOT cls_2b
      const teacherForbidden = await app.request(
        "/api/attendance/export?month=2026-11&class_id=cls_2b",
        {
          headers: { Authorization: `Bearer ${aniToken}` },
        }
      );
      expect(teacherForbidden.status).toBe(403);

      const teacherOk = await app.request(
        "/api/attendance/export?month=2026-11&class_id=cls_4a",
        {
          headers: { Authorization: `Bearer ${aniToken}` },
        }
      );
      expect(teacherOk.status).toBe(200);

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await teacherOk.arrayBuffer());
      const ws = wb.worksheets[0];
      // Header + Raka + Dimas (2 students in 4A) + Summary row = 4 rows
      expect(ws.rowCount).toBe(4);
      const classes = [ws.getRow(2).getCell(4).value, ws.getRow(3).getCell(4).value];
      expect(classes).toEqual(["Kelas 4A", "Kelas 4A"]);
    });

    test("GET /api/attendance/export validates month and sanitizes formula injection", async () => {
      const badMonth = await app.request("/api/attendance/export?month=2026-13", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(badMonth.status).toBe(400);

      // Insert student with malicious formula name & deterministic attendance in 2026-10
      db.run(
        `INSERT INTO students (id, nis, nisn, full_name, nickname, class_id, gender, birth_date, is_active)
         VALUES ('std_inj', '202699999', '0199999999', '=SUM(A1)', 'Inj', 'cls_4a', 'L', '2016-01-01', 1)`
      );
      db.run(
        `INSERT INTO attendances (id, student_id, class_id, date, status)
         VALUES ('att_inj_1', 'std_inj', 'cls_4a', '2026-10-05', 'HADIR'),
                ('att_inj_2', 'std_inj', 'cls_4a', '2026-10-06', 'SAKIT')`
      );

      const res = await app.request("/api/attendance/export?month=2026-10", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(XLSX_CONTENT_TYPE);
      expect(res.headers.get("content-disposition")).toContain(
        "rekap-presensi-2026-10.xlsx"
      );

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await res.arrayBuffer());
      const ws = wb.worksheets[0];
      expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([
        "NIS",
        "NISN",
        "Nama Siswa",
        "Kelas",
        "Hadir",
        "Sakit",
        "Izin",
        "Alpa",
        "Total Hari",
        "Kehadiran (%)",
      ]);

      let injRow: ExcelJS.Row | undefined;
      ws.eachRow((row, rowNum) => {
        if (rowNum > 1 && row.getCell(1).value === "202699999") {
          injRow = row;
        }
      });
      expect(injRow).toBeDefined();
      expect(injRow!.getCell(3).value).toBe("'=SUM(A1)");
      expect(injRow!.getCell(5).value).toBe(1); // Hadir
      expect(injRow!.getCell(6).value).toBe(1); // Sakit
      expect(injRow!.getCell(9).value).toBe(2); // Total Hari
      expect(injRow!.getCell(10).value).toBe(50); // 50%

      const summaryRow = ws.getRow(ws.rowCount);
      expect(summaryRow.getCell(1).value).toBe("TOTAL");
    });
  });

  describe("Invoices Export Endpoint", () => {
    test("RBAC forbids TEACHER and GUARDIAN from /api/invoices/export", async () => {
      const teacherRes = await app.request("/api/invoices/export", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(teacherRes.status).toBe(403);

      const guardianRes = await app.request("/api/invoices/export", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(guardianRes.status).toBe(403);
    });

    test("GET /api/invoices/export returns accurate xlsx with Rupiah formatting, filters, and formula sanitization", async () => {
      const badMonth = await app.request("/api/invoices/export?month=invalid", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(badMonth.status).toBe(400);

      // Insert invoice with formula injection in title & payment_ref
      db.run(
        `INSERT INTO invoices (id, student_id, title, amount, due_date, status, payment_method, payment_ref, receipt_no, paid_at, verified_by)
         VALUES ('inv_inj', 'std_raka', '=CMD("calc")', 500000, '2026-10-15', 'PAID', 'Transfer', '+REF123', 'KW-202610-0001', '2026-10-10 10:00:00', 'usr_admin')`
      );

      const res = await app.request("/api/invoices/export?month=2026-10&status=PAID", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(XLSX_CONTENT_TYPE);
      expect(res.headers.get("content-disposition")).toContain(
        "buku-kas-spp-2026-10.xlsx"
      );

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await res.arrayBuffer());
      const ws = wb.worksheets[0];

      expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([
        "No Kuitansi",
        "Tanggal Bayar",
        "Jatuh Tempo",
        "NIS",
        "Nama Siswa",
        "Kelas",
        "Judul Tagihan",
        "Nominal (Rp)",
        "Status",
        "Metode",
        "Referensi",
        "Diverifikasi Oleh",
      ]);

      const dataRow = ws.getRow(2);
      expect(dataRow.getCell(1).value).toBe("KW-202610-0001");
      expect(dataRow.getCell(7).value).toBe("'=CMD(\"calc\")");
      expect(dataRow.getCell(8).value).toBe(500000);
      expect(dataRow.getCell(8).numFmt).toBe("#,##0");
      expect(dataRow.getCell(11).value).toBe("'+REF123");
      expect(dataRow.getCell(12).value).toBe("Hendra Setiawan");

      const summaryRow = ws.getRow(ws.rowCount);
      expect(summaryRow.getCell(1).value).toBe("TOTAL");
      expect(summaryRow.getCell(8).value).toBe(500000);
    });
  });
});
