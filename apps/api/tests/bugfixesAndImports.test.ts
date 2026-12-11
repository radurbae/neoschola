import { describe, expect, it } from "bun:test";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import {
  buildGuardianImportTemplateBuffer,
  buildScheduleImportTemplateBuffer,
  buildTeacherImportTemplateBuffer,
  buildWorkbookBuffer,
} from "../src/lib/excel";

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string
): Promise<string> {
  const res = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string };
  return body.token;
}

describe("Bugfixes & Multi-Entity Excel Import", () => {
  it("does not match schedules by display name when teacher_id is NULL, and backfills via ensureSchema", async () => {
    const db = createDatabase({ path: ":memory:" });
    await seedDatabase(db, { force: true });
    // Simulasikan database lama dengan teacher_id NULL
    db.run("UPDATE schedules SET teacher_id = NULL WHERE id = 'sch_4a_3'");

    const app = createApp(db, { nodeEnv: "test" });
    const teacherToken = await loginAs(app, "guru.ani@neoschola.demo", "neoschola123");

    // Unbackfilled NULL teacher_id must not match by display name
    const beforeRes = await app.request("/api/academic/schedule?mine=1", {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(beforeRes.status).toBe(200);
    const beforeData = (await beforeRes.json()) as { schedules: Array<{ id: string }> };
    expect(beforeData.schedules.some((s) => s.id === "sch_4a_3")).toBe(false);

    // After schema backfill migration, schedule is bound by teacher_id
    ensureSchema(db);
    const afterRes = await app.request("/api/academic/schedule?mine=1", {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(afterRes.status).toBe(200);
    const afterData = (await afterRes.json()) as { schedules: Array<{ id: string }> };
    expect(afterData.schedules.some((s) => s.id === "sch_4a_3")).toBe(true);
    db.close();
  });

  it("supports template download, dry_run, and commit for teachers, guardians, and schedules", async () => {
    const db = createDatabase({ path: ":memory:" });
    await seedDatabase(db, { force: true });
    const app = createApp(db, { nodeEnv: "test" });
    const adminToken = await loginAs(app, "admin.tu@neoschola.demo", "neoschola123");

    const headers = {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    };

    // 1. Template endpoints return 200 xlsx
    for (const url of [
      "/api/teachers/import/template",
      "/api/guardians/import/template",
      "/api/academic/schedule/import/template",
    ]) {
      const tplRes = await app.request(url, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(tplRes.status).toBe(200);
    }

    // 2. Import Teachers (dry_run + commit)
    const teacherBuf = await buildTeacherImportTemplateBuffer();
    const teacherB64 = Buffer.from(teacherBuf).toString("base64");
    const teacherDry = await app.request("/api/teachers/import", {
      method: "POST",
      headers,
      body: JSON.stringify({ file_base64: teacherB64, dry_run: true }),
    });
    expect(teacherDry.status).toBe(200);
    const teacherDryJson = (await teacherDry.json()) as { valid_count: number; error_count: number };
    expect(teacherDryJson.valid_count).toBe(1);
    expect(teacherDryJson.error_count).toBe(0);

    const teacherCommit = await app.request("/api/teachers/import", {
      method: "POST",
      headers,
      body: JSON.stringify({ file_base64: teacherB64, dry_run: false }),
    });
    expect(teacherCommit.status).toBe(201);
    const teacherCommitJson = (await teacherCommit.json()) as {
      imported_count: number;
      created_accounts: Array<{ email: string }>;
    };
    expect(teacherCommitJson.imported_count).toBe(1);
    expect(teacherCommitJson.created_accounts[0].email).toBe("budi.santoso@contoh.sch.id");

    // 3. Import Guardians (dry_run + commit)
    const guardianBuf = await buildGuardianImportTemplateBuffer();
    const guardianB64 = Buffer.from(guardianBuf).toString("base64");
    const guardianCommit = await app.request("/api/guardians/import", {
      method: "POST",
      headers,
      body: JSON.stringify({ file_base64: guardianB64, dry_run: false }),
    });
    expect(guardianCommit.status).toBe(201);
    const guardianCommitJson = (await guardianCommit.json()) as {
      imported_count: number;
      created_accounts: Array<{ email: string }>;
    };
    expect(guardianCommitJson.imported_count).toBe(1);
    expect(guardianCommitJson.created_accounts[0].email).toBe("siti.aminah@contoh.sch.id");

    // 4. Import Schedules (dry_run + commit, termasuk kolom room kosong)
    const schedBuf = await buildScheduleImportTemplateBuffer();
    const schedB64 = Buffer.from(schedBuf).toString("base64");
    const schedCommit = await app.request("/api/academic/schedule/import", {
      method: "POST",
      headers,
      body: JSON.stringify({ file_base64: schedB64, dry_run: false }),
    });
    expect(schedCommit.status).toBe(201);
    const schedCommitJson = (await schedCommit.json()) as { imported_count: number };
    expect(schedCommitJson.imported_count).toBe(1);

    const emptyRoomBuf = await buildWorkbookBuffer({
      sheetName: "Jadwal",
      columns: [
        { header: "class_name", key: "class_name" },
        { header: "day_of_week", key: "day_of_week" },
        { header: "start_time", key: "start_time" },
        { header: "end_time", key: "end_time" },
        { header: "subject", key: "subject" },
        { header: "teacher_identifier", key: "teacher_identifier" },
        { header: "room", key: "room" },
      ],
      rows: [
        {
          class_name: "Kelas 4A",
          day_of_week: "SABTU",
          start_time: "08:00",
          end_time: "09:00",
          subject: "Ekstrakurikuler Pramuka",
          teacher_identifier: "guru.ani@neoschola.demo",
          room: "",
        },
      ],
    });
    const emptyRoomRes = await app.request("/api/academic/schedule/import", {
      method: "POST",
      headers,
      body: JSON.stringify({
        file_base64: Buffer.from(emptyRoomBuf).toString("base64"),
        dry_run: false,
      }),
    });
    expect(emptyRoomRes.status).toBe(201);
    const savedRow = db
      .query("SELECT room FROM schedules WHERE subject = 'Ekstrakurikuler Pramuka'")
      .get() as { room: string } | null;
    expect(savedRow?.room).toBe("-");

    db.close();
  });
});
