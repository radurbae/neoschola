import { describe, expect, test, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";

describe("v1.1.0 Pilot-Ready: DB Hardening, School Config & Password Management", () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    return body.token;
  }

  beforeEach(async () => {
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });
    app = createApp(db);
  });

  test("SQLite menerapkan PRAGMA busy_timeout >= 5000 dan mencatat schema_migrations", () => {
    const timeoutRow = db.query("PRAGMA busy_timeout;").get() as {
      timeout: number;
    };
    expect(timeoutRow.timeout).toBeGreaterThanOrEqual(5000);

    const migrations = db
      .query("SELECT version FROM schema_migrations ORDER BY version ASC")
      .all() as { version: string }[];
    const versions = migrations.map((m) => m.version);
    expect(versions).toContain("001_initial_schema");
    expect(versions).toContain("002_grade_assessment_columns");
    expect(versions).toContain("003_school_settings_v110");
  });

  test("GET /api/school memerlukan autentikasi dan konsisten dengan GET /api/auth/me", async () => {
    const unauthRes = await app.request("/api/school");
    expect(unauthRes.status).toBe(401);

    const token = await loginAs("wali.budi@neoschola.demo", "neoschola123");
    const schoolRes = await app.request("/api/school", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(schoolRes.status).toBe(200);
    const schoolBody = (await schoolRes.json()) as any;
    expect(schoolBody.school.school_name).toBeTruthy();
    expect(schoolBody.school.bank_account_no).toBeTruthy();

    const meRes = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as any;
    expect(meBody.school.school_name).toBe(schoolBody.school.school_name);
    expect(meBody.school.bank_account_no).toBe(schoolBody.school.bank_account_no);
  });

  test("PATCH /api/school hanya boleh dilakukan ADMIN; TEACHER & GUARDIAN ditolak 403", async () => {
    const guardianToken = await loginAs("wali.budi@neoschola.demo", "neoschola123");
    const teacherToken = await loginAs("guru.ani@neoschola.demo", "neoschola123");
    const adminToken = await loginAs("admin.tu@neoschola.demo", "neoschola123");

    const payload = {
      school_name: "SDIT Cahaya Ilmu",
      school_subtitle: "Portal Wali & Guru",
      bank_name: "Bank BSI",
      bank_account_no: "7123-4567-89",
      bank_account_holder: "Yayasan Cahaya Ilmu",
      receipt_footer_note:
        "Kuitansi digital resmi SDIT Cahaya Ilmu, sah tanpa tanda tangan basah.",
    };

    const gRes = await app.request("/api/school", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guardianToken}`,
      },
      body: JSON.stringify(payload),
    });
    expect(gRes.status).toBe(403);

    const tRes = await app.request("/api/school", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify(payload),
    });
    expect(tRes.status).toBe(403);

    const aRes = await app.request("/api/school", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    expect(aRes.status).toBe(200);
    const aBody = (await aRes.json()) as any;
    expect(aBody.school.school_name).toBe("SDIT Cahaya Ilmu");
    expect(aBody.school.bank_name).toBe("Bank BSI");
    expect(aBody.school.bank_account_no).toBe("7123-4567-89");

    // Verifikasi persistensi saat GET ulang
    const checkRes = await app.request("/api/school", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const checkBody = (await checkRes.json()) as any;
    expect(checkBody.school.school_name).toBe("SDIT Cahaya Ilmu");
    expect(checkBody.school.bank_account_holder).toBe("Yayasan Cahaya Ilmu");
  });

  test("POST /api/auth/change-password memvalidasi sandi lama, panjang minimal, dan mengganti kredensial login", async () => {
    const token = await loginAs("wali.budi@neoschola.demo", "neoschola123");

    // Sandi lama salah -> 401
    const wrongRes = await app.request("/api/auth/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        current_password: "salah_password",
        new_password: "PasswordBaru2026!",
      }),
    });
    expect(wrongRes.status).toBe(401);

    // Sandi baru terlalu pendek -> 400
    const shortRes = await app.request("/api/auth/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        current_password: "neoschola123",
        new_password: "123",
      }),
    });
    expect(shortRes.status).toBe(400);

    // Sandi baru sama dengan lama -> 400
    const sameRes = await app.request("/api/auth/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        current_password: "neoschola123",
        new_password: "neoschola123",
      }),
    });
    expect(sameRes.status).toBe(400);

    // Berhasil ganti sandi -> 200
    const okRes = await app.request("/api/auth/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        current_password: "neoschola123",
        new_password: "PasswordBaru2026!",
      }),
    });
    expect(okRes.status).toBe(200);

    // Login pakai sandi lama harus gagal (401)
    const oldLogin = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "wali.budi@neoschola.demo",
        password: "neoschola123",
      }),
    });
    expect(oldLogin.status).toBe(401);

    // Login pakai sandi baru harus berhasil (200)
    const newToken = await loginAs("wali.budi@neoschola.demo", "PasswordBaru2026!");
    expect(newToken).toBeTruthy();
  });

  test("POST /api/auth/reset-password khusus ADMIN dan memperbarui sandi akun target", async () => {
    const guardianToken = await loginAs("wali.budi@neoschola.demo", "neoschola123");
    const adminToken = await loginAs("admin.tu@neoschola.demo", "neoschola123");

    // Non-admin ditolak 403
    const forbiddenRes = await app.request("/api/auth/reset-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guardianToken}`,
      },
      body: JSON.stringify({
        email: "guru.ani@neoschola.demo",
        new_password: "ResetByGuardian123",
      }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Admin mereset sandi guru -> 200
    const resetRes = await app.request("/api/auth/reset-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        email: "guru.ani@neoschola.demo",
        new_password: "GuruReset2026!",
      }),
    });
    expect(resetRes.status).toBe(200);

    // Guru bisa login dengan sandi baru
    const newTeacherToken = await loginAs(
      "guru.ani@neoschola.demo",
      "GuruReset2026!"
    );
    expect(newTeacherToken).toBeTruthy();
  });
});
