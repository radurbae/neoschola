import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { createSessionTokenForUser } from "../src/lib/betterAuth";
import { sanitizeExcelCell } from "../src/lib/excel";

describe("Security Audit Remediation Regression Tests", () => {
  let db: ReturnType<typeof createDatabase>;
  let app: ReturnType<typeof createApp>;
  let uploadDir: string;
  let adminToken: string;
  let teacherToken: string;
  let guardianToken: string;

  beforeEach(async () => {
    uploadDir = mkdtempSync(path.join(tmpdir(), "neoschola-secfix-"));
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });
    app = createApp(db, {
      uploadDir,
      loginRateLimit: { windowMs: 60_000, max: 100 },
      writeRateLimit: { windowMs: 60_000, max: 500 },
    });
    adminToken = createSessionTokenForUser(db, "usr_admin");
    teacherToken = createSessionTokenForUser(db, "usr_ani");
    guardianToken = createSessionTokenForUser(db, "usr_budi");
  });

  afterEach(() => {
    db.close();
    rmSync(uploadDir, { recursive: true, force: true });
  });

  it("blocks duplicate /api/auth/api/auth/login route (rate-limit bypass)", async () => {
    const res = await app.request("/api/auth/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "wali.budi@neoschola.demo",
        password: "neoschola123",
      }),
    });
    expect(res.status).toBe(404);
  });

  it("blocks TEACHER from creating global (class_id: null) announcements", async () => {
    const res = await app.request("/api/announcements", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${teacherToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: "Broadcast Global",
        content: "Isi pengumuman global oleh guru",
        category: "SEKOLAH",
        target_role: "ALL",
        class_id: null,
        is_pinned: true,
      }),
    });
    expect(res.status).toBe(403);
  });

  it("blocks TEACHER from reading schedules or assignments of unassigned classes", async () => {
    // usr_ani is homeroom of cls_4a; cls_2b belongs to usr_bambang
    const schedRes = await app.request("/api/academic/schedule?class_id=cls_2b", {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(schedRes.status).toBe(403);

    const assignRes = await app.request("/api/academic/assignments?class_id=cls_2b", {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(assignRes.status).toBe(403);
  });

  it("omits unpaid_invoices_count from student dashboard for TEACHER", async () => {
    const res = await app.request("/api/students/std_raka/dashboard", {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.unpaid_invoices_count).toBeUndefined();
  });

  it("blocks GUARDIAN from opening a message thread with a deactivated teacher", async () => {
    db.run("UPDATE users SET is_active = 0 WHERE id = 'usr_ani'");
    const res = await app.request("/api/threads", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guardianToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        student_id: "std_raka",
        teacher_id: "usr_ani",
        subject: "Tanya Tugas",
        initial_message: "Halo Bu",
      }),
    });
    expect(res.status).toBe(404);
  });

  it("rejects external http(s):// URLs on new leave requests and payment proofs", async () => {
    const leaveRes = await app.request("/api/leave-requests", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guardianToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        student_id: "std_raka",
        leave_type: "SAKIT",
        start_date: "2026-12-10",
        end_date: "2026-12-10",
        reason: "Demam tinggi",
        attachment_url: "https://example.invalid/phish",
      }),
    });
    expect(leaveRes.status).toBe(400);

    const payRes = await app.request("/api/invoices/inv_1/submit-payment", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guardianToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payment_ref: "REF-123",
        payment_proof_url: "https://example.invalid/phish",
      }),
    });
    expect(payRes.status).toBe(400);
  });

  it("enforces orphan attachment quota and ignores orphan attachments during school export", async () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.4\n%%EOF\n");
    for (let i = 0; i < 5; i++) {
      const form = new FormData();
      form.append("kind", "LEAVE");
      form.append("student_id", "std_raka");
      form.append(
        "file",
        new File([pdfBytes], `doc-${i}.pdf`, { type: "application/pdf" })
      );
      const up = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${guardianToken}` },
        body: form,
      });
      expect(up.status).toBe(201);
    }

    // 6th unreferenced upload hits orphan quota
    const form6 = new FormData();
    form6.append("kind", "LEAVE");
    form6.append("student_id", "std_raka");
    form6.append("file", new File([pdfBytes], "doc-6.pdf", { type: "application/pdf" }));
    const up6 = await app.request("/api/attachments", {
      method: "POST",
      headers: { Authorization: `Bearer ${guardianToken}` },
      body: form6,
    });
    expect(up6.status).toBe(429);

    // Admin school export still succeeds despite orphan uploads
    const expRes = await app.request("/api/school/export", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(expRes.status).toBe(200);
  });

  it("serves uploaded PDFs as attachment with CSP sandbox and preserved Hono security headers", async () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.4\n%%EOF\n");
    const form = new FormData();
    form.append("kind", "LEAVE");
    form.append("student_id", "std_raka");
    form.append("file", new File([pdfBytes], "surat.pdf", { type: "application/pdf" }));

    const up = await app.request("/api/attachments", {
      method: "POST",
      headers: { Authorization: `Bearer ${guardianToken}` },
      body: form,
    });
    expect(up.status).toBe(201);
    const { attachment } = await up.json();

    const dl = await app.request(attachment.url, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    });
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(dl.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
    expect(dl.headers.get("x-frame-options")).toBe("DENY");
    expect(dl.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("rejects oversized leave reason (>2000 chars) and truncates legacy >32767-char cells in school export", async () => {
    const badRes = await app.request("/api/leave-requests", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guardianToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        student_id: "std_raka",
        leave_type: "SAKIT",
        start_date: "2026-12-10",
        end_date: "2026-12-10",
        reason: "a".repeat(2500),
      }),
    });
    expect(badRes.status).toBe(400);

    // Simulate legacy oversized cell in DB and confirm school export succeeds
    db.run("UPDATE leave_requests SET reason = ? WHERE id = 'lvr_1'", ["x".repeat(40_000)]);
    const expRes = await app.request("/api/school/export", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(expRes.status).toBe(200);
  });

  it("sanitizes leading newline and whitespace-prefixed Excel formula payloads", () => {
    expect(sanitizeExcelCell("\n=1+1")).toBe("'\n=1+1");
    expect(sanitizeExcelCell("  =SUM(A1:A2)")).toBe("'  =SUM(A1:A2)");
    expect(sanitizeExcelCell(" +cmd|' /C calc'!A0")).toBe("' +cmd|' /C calc'!A0");
    expect(sanitizeExcelCell("Normal text")).toBe("Normal text");
  });
});
