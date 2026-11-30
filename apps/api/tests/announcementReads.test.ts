import { describe, expect, it, beforeAll } from "bun:test";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { signJwt } from "../src/lib/auth";
import { createAnnouncementRoutes } from "../src/routes/announcements";

describe("Announcement Read Metrics & Receipts API", () => {
  let db: ReturnType<typeof createDatabase>;
  let app: ReturnType<typeof createApp>;
  let budiToken: string;
  let sitiToken: string;
  let aniToken: string;
  let bambangToken: string;
  let adminToken: string;

  beforeAll(async () => {
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });

    app = createApp(db);
    app.route("/api/announcements", createAnnouncementRoutes(db));

    budiToken = await signJwt({
      sub: "usr_budi",
      email: "wali.budi@neoschola.demo",
      role: "GUARDIAN",
    });

    sitiToken = await signJwt({
      sub: "usr_siti",
      email: "wali.siti@neoschola.demo",
      role: "GUARDIAN",
    });

    aniToken = await signJwt({
      sub: "usr_ani",
      email: "guru.ani@neoschola.demo",
      role: "TEACHER",
    });

    bambangToken = await signJwt({
      sub: "usr_bambang",
      email: "guru.bambang@neoschola.demo",
      role: "TEACHER",
    });

    adminToken = await signJwt({
      sub: "usr_admin",
      email: "admin.tu@neoschola.demo",
      role: "ADMIN",
    });
  });

  it("GET /api/announcements mengembalikan read_count & target_count untuk ADMIN dan TEACHER, tetapi undefined untuk GUARDIAN", async () => {
    const [adminRes, teacherRes, guardianRes] = await Promise.all([
      app.request("/api/announcements", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      app.request("/api/announcements", {
        headers: { Authorization: `Bearer ${aniToken}` },
      }),
      app.request("/api/announcements", {
        headers: { Authorization: `Bearer ${budiToken}` },
      }),
    ]);

    expect(adminRes.status).toBe(200);
    expect(teacherRes.status).toBe(200);
    expect(guardianRes.status).toBe(200);

    const adminData = await adminRes.json();
    const teacherData = await teacherRes.json();
    const guardianData = await guardianRes.json();

    const adminAnc1 = adminData.announcements.find((a: any) => a.id === "anc_1");
    expect(adminAnc1.read_count).toBe(2);
    expect(adminAnc1.target_count).toBe(4);

    const teacherAnc1 = teacherData.announcements.find((a: any) => a.id === "anc_1");
    expect(teacherAnc1.read_count).toBe(2);
    expect(teacherAnc1.target_count).toBe(4);

    const guardianAnc1 = guardianData.announcements.find((a: any) => a.id === "anc_1");
    expect(guardianAnc1).toBeDefined();
    expect(guardianAnc1.read_count).toBeUndefined();
    expect(guardianAnc1.target_count).toBeUndefined();
  });

  it("Setelah wali memanggil POST /api/announcements/:id/ack, read_count meningkat dan muncul di GET /api/announcements/:id/reads", async () => {
    const beforeRes = await app.request("/api/announcements/anc_2/reads", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(beforeRes.status).toBe(200);
    const beforeData = await beforeRes.json();
    expect(beforeData.read_count).toBe(0);
    expect(beforeData.target_count).toBe(4);
    expect(beforeData.readers).toEqual([]);

    const ackRes = await app.request("/api/announcements/anc_2/ack", {
      method: "POST",
      headers: { Authorization: `Bearer ${budiToken}` },
    });
    expect(ackRes.status).toBe(200);

    const afterListRes = await app.request("/api/announcements", {
      headers: { Authorization: `Bearer ${aniToken}` },
    });
    expect(afterListRes.status).toBe(200);
    const afterListData = await afterListRes.json();
    const anc2 = afterListData.announcements.find((a: any) => a.id === "anc_2");
    expect(anc2.read_count).toBe(1);
    expect(anc2.target_count).toBe(4);

    const afterReadsRes = await app.request("/api/announcements/anc_2/reads", {
      headers: { Authorization: `Bearer ${aniToken}` },
    });
    expect(afterReadsRes.status).toBe(200);
    const afterReadsData = await afterReadsRes.json();
    expect(afterReadsData.announcement_id).toBe("anc_2");
    expect(afterReadsData.read_count).toBe(1);
    expect(afterReadsData.target_count).toBe(4);
    expect(afterReadsData.readers).toHaveLength(1);
    expect(afterReadsData.readers[0]).toMatchObject({
      user_id: "usr_budi",
      user_name: "Budi Santoso",
      role: "GUARDIAN",
    });
    expect(typeof afterReadsData.readers[0].read_at).toBe("string");
  });

  it("POST /api/announcements mengembalikan read_count: 0 dan target_count > 0", async () => {
    const res = await app.request("/api/announcements", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${aniToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: "Jadwal Ujian Praktik IPA",
        content: "Mohon wali murid kelas 4A memastikan siswa membawa alat tulis lengkap.",
        category: "KELAS",
        target_role: "GUARDIAN",
        class_id: "cls_4a",
        is_pinned: false,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.announcement.read_count).toBe(0);
    expect(data.announcement.target_count).toBe(2);
  });

  it("RBAC GET /api/announcements/:id/reads: GUARDIAN ditolak 403, TEACHER ditolak 403 untuk kelas bukan binaannya, ADMIN diizinkan untuk semua", async () => {
    // Admin buat pengumuman khusus kelas 2B (bukan binaan Ani maupun Bambang)
    const createRes = await app.request("/api/announcements", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: "Kegiatan Literasi Kelas 2B",
        content: "Wali murid kelas 2B dimohon mendampingi tugas membaca akhir pekan.",
        category: "KELAS",
        target_role: "GUARDIAN",
        class_id: "cls_2b",
        is_pinned: false,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const cls2bId = created.announcement.id;
    expect(created.announcement.read_count).toBe(0);
    expect(created.announcement.target_count).toBe(1);

    // GUARDIAN -> 403
    const guardianReadsRes = await app.request(`/api/announcements/${cls2bId}/reads`, {
      headers: { Authorization: `Bearer ${sitiToken}` },
    });
    expect(guardianReadsRes.status).toBe(403);

    // TEACHER (Ani) mengakses pengumuman kelas 2B -> 403
    const aniCls2bRes = await app.request(`/api/announcements/${cls2bId}/reads`, {
      headers: { Authorization: `Bearer ${aniToken}` },
    });
    expect(aniCls2bRes.status).toBe(403);

    // TEACHER (Bambang) mengakses anc_3 (kelas 4A binaan Ani, target GUARDIAN) -> 403
    const bambangAnc3Res = await app.request("/api/announcements/anc_3/reads", {
      headers: { Authorization: `Bearer ${bambangToken}` },
    });
    expect(bambangAnc3Res.status).toBe(403);

    // TEACHER (Ani) mengakses anc_3 (dibuat oleh Ani / wali kelas 4A) -> 200
    const aniAnc3Res = await app.request("/api/announcements/anc_3/reads", {
      headers: { Authorization: `Bearer ${aniToken}` },
    });
    expect(aniAnc3Res.status).toBe(200);

    // ADMIN mengakses kelas 2B maupun anc_3 -> 200
    const [adminCls2bRes, adminAnc3Res] = await Promise.all([
      app.request(`/api/announcements/${cls2bId}/reads`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      app.request("/api/announcements/anc_3/reads", {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
    ]);
    expect(adminCls2bRes.status).toBe(200);
    expect(adminAnc3Res.status).toBe(200);
  });
});
