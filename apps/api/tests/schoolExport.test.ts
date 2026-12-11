import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { createSessionTokenForUser } from "../src/lib/betterAuth";
import { saveAttachmentFile } from "../src/lib/attachments";
import { Role } from "@neoschola/shared";

describe("school data export", () => {
  let db: ReturnType<typeof createDatabase>;
  let app: ReturnType<typeof createApp>;
  let dir: string;
  let tokens: Record<string, string>;
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "neoschola-export-test-"));
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });
    app = createApp(db, { uploadDir: dir, now: () => new Date("2026-12-05T18:00:00Z") });
    tokens = {};
    for (const [role, id] of [[Role.ADMIN, "usr_admin"], [Role.TEACHER, "usr_ani"], [Role.GUARDIAN, "usr_budi"]]) {
      tokens[role] = createSessionTokenForUser(db, id);
    }
  });
  afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

  test("limits access and exports sanitized operational data and original attachments", async () => {
    db.query("UPDATE students SET full_name = ? WHERE id = ?").run("=1+1", "std_raka");
    db.query("INSERT INTO attachments (id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("att_export", "LEAVE", "std_raka", "usr_budi", "application/pdf", 4, "private-file.pdf");
    db.query("UPDATE leave_requests SET attachment_url = ? WHERE id = 'lvr_1'").run("/api/attachments/att_export");
    saveAttachmentFile(dir, "private-file.pdf", new Uint8Array([1, 2, 3, 4]));
    for (const role of [Role.TEACHER, Role.GUARDIAN]) {
      const response = await app.request("/api/school/export", { headers: { Authorization: `Bearer ${tokens[role]}` } });
      expect(response.status).toBe(403);
    }
    expect((await app.request("/api/school/export")).status).toBe(401);
    const response = await app.request("/api/school/export", { headers: { Authorization: `Bearer ${tokens[Role.ADMIN]}` } });
    expect(response.status).toBe(200);
    expect(db.query("SELECT action FROM audit_logs WHERE action = ?").get("SCHOOL_DATA_EXPORT")).toEqual({ action: "SCHOOL_DATA_EXPORT" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("content-disposition")).toContain("2026-12-06");
    const zip = await JSZip.loadAsync(await response.arrayBuffer());
    expect(Object.keys(zip.files)).not.toContain("private-file.pdf");
    expect(await zip.file("attachments/att_export.pdf")?.async("uint8array")).toEqual(new Uint8Array([1, 2, 3, 4]));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await zip.file("school-data.xlsx")!.async("arraybuffer"));
    const students = workbook.getWorksheet("students")!;
    expect(students.getRow(1).values).toContain("full_name");
    expect(students.getColumn(4).values).toContain("'=1+1");
    const createdColumn = (students.getRow(1).values as string[]).indexOf("created_at");
    expect(String(students.getRow(2).getCell(createdColumn).value)).toEndWith("+07:00");
    const users = workbook.getWorksheet("users")!;
    expect(users.getRow(1).values).not.toContain("password_hash");
    expect(users.getRow(1).values).not.toContain("password_salt");
    expect(workbook.getWorksheet("attachments")!.getRow(1).values).not.toContain("storage_key");
    for (const name of ["school_settings", "classes", "guardian_students", "attendances", "leave_requests", "schedules", "session_attendances", "assignments", "grade_notes", "announcements", "announcement_reads", "message_threads", "messages", "invoices", "notifications", "audit_logs"]) {
      expect(workbook.getWorksheet(name)).toBeDefined();
    }
  });

  test("rejects excessive table data and concurrent exports", async () => {
    const headers = { Authorization: `Bearer ${tokens[Role.ADMIN]}` };
    db.run("UPDATE school_settings SET school_name = ?", ["x".repeat(8 * 1024 * 1024 + 1)]);
    expect((await app.request("/api/school/export", { headers })).status).toBe(413);
    db.run("UPDATE school_settings SET school_name = 'School'");
    const [first, second] = await Promise.all([app.request("/api/school/export", { headers }), app.request("/api/school/export", { headers })]);
    expect([first.status, second.status].sort()).toEqual([200, 429]);
    expect((await app.request("/api/auth/me", { headers })).status).toBe(200);
  });

  test("rejects over-budget attachments before loading contents", async () => {
    db.query("INSERT INTO attachments (id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("att_large", "LEAVE", "std_raka", "usr_budi", "application/pdf", 1, "large.pdf");
    db.query("UPDATE leave_requests SET attachment_url = ? WHERE id = 'lvr_1'").run("/api/attachments/att_large");
    saveAttachmentFile(dir, "large.pdf", new Uint8Array(16 * 1024 * 1024 + 1));
    const response = await app.request("/api/school/export", { headers: { Authorization: `Bearer ${tokens[Role.ADMIN]}` } });
    expect(response.status).toBe(413);
    expect(db.query("SELECT 1 FROM audit_logs WHERE action = 'SCHOOL_DATA_EXPORT'").get()).toBeNull();
  });

  test("rejects unsafe attachment storage paths", async () => {
    db.query("INSERT INTO attachments (id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("att_invalid", "LEAVE", "std_raka", "usr_budi", "application/pdf", 4, "../private.pdf");
    db.query("UPDATE leave_requests SET attachment_url = ? WHERE id = 'lvr_1'").run("/api/attachments/att_invalid");
    const response = await app.request("/api/school/export", { headers: { Authorization: `Bearer ${tokens[Role.ADMIN]}` } });
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("EXPORT_ATTACHMENT_MISSING");
  });

  test("fails explicitly if an attachment is missing", async () => {
    db.query("INSERT INTO attachments (id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("att_missing", "LEAVE", "std_raka", "usr_budi", "application/pdf", 4, "missing.pdf");
    db.query("UPDATE leave_requests SET attachment_url = ? WHERE id = 'lvr_1'").run("/api/attachments/att_missing");
    const response = await app.request("/api/school/export", { headers: { Authorization: `Bearer ${tokens[Role.ADMIN]}` } });
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("EXPORT_ATTACHMENT_MISSING");
  });
});
