import { describe, test, expect, beforeAll } from "bun:test";
import { Database } from "bun:sqlite";
import { createApp } from "../src/app";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { Role } from "@neoschola/shared";

function setupTestApp(getNow?: () => Date) {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  ensureSchema(db);

  const app = createApp(db, { now: getNow });
  return { app, db };
}

describe("Core API Routes & RBAC Isolation", () => {
  let app: ReturnType<typeof createApp>;
  let db: Database;
  let testNow = new Date("2026-11-25T02:00:00Z");

  let budiToken: string;
  let sitiToken: string;
  let aniToken: string;
  let bambangToken: string;
  let adminToken: string;

  beforeAll(async () => {
    const setup = setupTestApp(() => testNow);
    app = setup.app;
    db = setup.db;
    await seedDatabase(db, { force: true });

    // Login Budi (Wali murid Raka & Nadia)
    const resBudi = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "wali.budi@neoschola.demo", password: "neoschola123" }),
    });
    const dataBudi = await resBudi.json();
    budiToken = dataBudi.token;

    // Login Siti (Wali murid Dimas)
    const resSiti = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "wali.siti@neoschola.demo", password: "neoschola123" }),
    });
    const dataSiti = await resSiti.json();
    sitiToken = dataSiti.token;

    // Login Ani (Guru wali kelas 4A)
    const resAni = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "guru.ani@neoschola.demo", password: "neoschola123" }),
    });
    const dataAni = await resAni.json();
    aniToken = dataAni.token;

    // Login Bambang (Guru Mapel PJOK lintas kelas 4A & 2B)
    const resBambang = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "guru.bambang@neoschola.demo", password: "neoschola123" }),
    });
    const dataBambang = await resBambang.json();
    bambangToken = dataBambang.token;

    // Login Admin TU
    const resAdmin = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin.tu@neoschola.demo", password: "neoschola123" }),
    });
    const dataAdmin = await resAdmin.json();
    adminToken = dataAdmin.token;
  });

  // ==========================================
  // 1. Auth Tests
  // ==========================================
  describe("Auth Routes (/api/auth)", () => {
    test("POST /api/auth/login berhasil untuk semua akun demo dan gagal jika password salah", async () => {
      expect(budiToken).toBeDefined();
      expect(sitiToken).toBeDefined();
      expect(aniToken).toBeDefined();
      expect(adminToken).toBeDefined();

      const failedRes = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "wali.budi@neoschola.demo", password: "wrongpassword" }),
      });
      expect(failedRes.status).toBe(401);
      const failedData = await failedRes.json();
      expect(failedData.error.code).toBe("INVALID_CREDENTIALS");
    });

    test("GET /api/auth/me mengembalikan info profil sesuai peran", async () => {
      // Guardian
      const resBudi = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resBudi.status).toBe(200);
      const budiMe = await resBudi.json();
      expect(budiMe.user.role).toBe(Role.GUARDIAN);
      expect(budiMe.students.length).toBe(2);

      // Teacher
      const resAni = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resAni.status).toBe(200);
      const aniMe = await resAni.json();
      expect(aniMe.user.role).toBe(Role.TEACHER);
      expect(aniMe.classes.length).toBeGreaterThan(0);

      // Admin
      const resAdmin = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(resAdmin.status).toBe(200);
      const adminMe = await resAdmin.json();
      expect(adminMe.user.role).toBe(Role.ADMIN);
      expect(adminMe.classes.length).toBeGreaterThan(0);

      // Unauthorized
      const noAuthRes = await app.request("/api/auth/me");
      expect(noAuthRes.status).toBe(401);
    });
  });

  // ==========================================
  // 2. Students & Dashboard Tests
  // ==========================================
  describe("Students Routes (/api/students)", () => {
    test("GET /api/students memfilter daftar siswa sesuai peran", async () => {
      const resBudi = await app.request("/api/students", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resBudi.status).toBe(200);
      const dataBudi = await resBudi.json();
      expect(dataBudi.students.length).toBe(2);
      expect(dataBudi.students.map((s: any) => s.id)).toContain("std_raka");
      expect(dataBudi.students.map((s: any) => s.id)).toContain("std_nadia");

      const resSiti = await app.request("/api/students", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(resSiti.status).toBe(200);
      const dataSiti = await resSiti.json();
      expect(dataSiti.students.length).toBe(1);
      expect(dataSiti.students[0].id).toBe("std_dimas");

      const resAdmin = await app.request("/api/students", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(resAdmin.status).toBe(200);
      const dataAdmin = await resAdmin.json();
      expect(dataAdmin.students.length).toBe(3);
    });

    test("GET /api/students/:id/dashboard mengembalikan metrik lengkap", async () => {
      const res = await app.request("/api/students/std_raka/dashboard", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.student.id).toBe("std_raka");
      expect(data.attendance_summary).toBeDefined();
      expect(typeof data.attendance_summary.hadir).toBe("number");
      expect(typeof data.attendance_summary.percentage).toBe("number");
      expect(Array.isArray(data.schedules_today)).toBe(true);
      expect(Array.isArray(data.assignments_active)).toBe(true);
      expect(typeof data.unread_announcements_count).toBe("number");
      expect(typeof data.unpaid_invoices_count).toBe("number");
    });

    test("GET /api/students/:id/dashboard mengembalikan 403 jika wali murid tidak berhak (Siti mengakses Raka)", async () => {
      const res = await app.request("/api/students/std_raka/dashboard", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error.code).toBe("FORBIDDEN");
    });
  });

  // ==========================================
  // 3. Attendance Tests
  // ==========================================
  describe("Attendance Routes (/api/attendance)", () => {
    test("GET /api/attendance memverifikasi isolasi student_id", async () => {
      // Budi mengakses Raka (berhasil)
      const resOk = await app.request("/api/attendance?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resOk.status).toBe(200);
      const dataOk = await resOk.json();
      expect(Array.isArray(dataOk.items)).toBe(true);

      // Siti mengakses Raka (403)
      const resForbidden = await app.request("/api/attendance?student_id=std_raka", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(resForbidden.status).toBe(403);

      // Wali murid tanpa student_id (400)
      const resNoParam = await app.request("/api/attendance", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resNoParam.status).toBe(400);
    });

    test("GET /api/attendance/class & POST /api/attendance/bulk oleh Guru", async () => {
      // Rabu 2026-11-25 pukul 10:00 WIB (sch_4a_7: Pendidikan Pancasila Ibu Ani 09:45 - 11:15)
      testNow = new Date("2026-11-25T03:00:00Z");

      // Guru Ani melihat kelas 4A binaannya
      const resClass = await app.request("/api/attendance/class?class_id=cls_4a&date=2026-11-25", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resClass.status).toBe(200);
      const dataClass = await resClass.json();
      expect(dataClass.class_id).toBe("cls_4a");
      expect(Array.isArray(dataClass.items)).toBe(true);

      // Guru Ani mencoba melihat kelas 2B (bukan binaannya -> 403)
      const resClassForbidden = await app.request("/api/attendance/class?class_id=cls_2b&date=2026-11-25", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resClassForbidden.status).toBe(403);

      // Bulk attendance input oleh Ani pada jadwal pengampunya (sch_4a_7)
      const resBulk = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_7",
          date: "2026-11-25",
          attendances: [
            { student_id: "std_raka", status: "HADIR", notes: "Tepat waktu" },
            { student_id: "std_dimas", status: "SAKIT", notes: "Demam berdarah" },
          ],
        }),
      });
      expect(resBulk.status).toBe(200);
      const dataBulk = await resBulk.json();
      expect(dataBulk.success).toBe(true);
      expect(dataBulk.recorded_count).toBe(2);
      expect(dataBulk.notified_count).toBeGreaterThan(0);
      expect(Array.isArray(dataBulk.absent_contacts)).toBe(true);
      expect(dataBulk.absent_contacts.length).toBe(1);
      expect(dataBulk.absent_contacts[0].student_id).toBe("std_dimas");
      expect(dataBulk.absent_contacts[0].status).toBe("SAKIT");
      expect(dataBulk.absent_contacts[0].guardians.length).toBeGreaterThan(0);
      expect(dataBulk.absent_contacts[0].guardians[0].name).toBe("Siti Rahmawati");
      expect(dataBulk.absent_contacts[0].guardians[0].phone).toBe("081398765432");

      // Verifikasi notifikasi terkirim ke wali Siti untuk Dimas yang SAKIT
      const notifSiti = db
        .query("SELECT * FROM notifications WHERE user_id = 'usr_siti' AND type = 'PRESENSI'")
        .all();
      expect(notifSiti.length).toBeGreaterThan(0);

      // Wali Budi dilarang memanggil bulk attendance (403)
      const resBulkGuardian = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_7",
          date: "2026-11-25",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resBulkGuardian.status).toBe(403);
    });

    test("POST /api/attendance/bulk dengan notify_guardians: false tetap simpan presensi & kontak wali tanpa notifikasi", async () => {
      // Jumat 2027-01-15 pukul 07:15 WIB (sch_4a_10: Senam Pagi & Literasi Ibu Ani 07:00 - 07:45)
      testNow = new Date("2027-01-15T00:15:00Z");

      const beforeNotifCount = (
        db
          .query(
            "SELECT COUNT(*) as total FROM notifications WHERE user_id IN ('usr_budi', 'usr_siti') AND type = 'PRESENSI'"
          )
          .get() as { total: number }
      ).total;

      const resSilent = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_10",
          date: "2027-01-15",
          notify_guardians: false,
          attendances: [
            { student_id: "std_raka", status: "IZIN", notes: "Acara keluarga" },
            { student_id: "std_dimas", status: "ALPA", notes: "" },
          ],
        }),
      });
      expect(resSilent.status).toBe(200);
      const dataSilent = await resSilent.json();
      expect(dataSilent.success).toBe(true);
      expect(dataSilent.recorded_count).toBe(2);
      expect(dataSilent.notified_count).toBe(0);
      expect(dataSilent.absent_contacts.map((c: any) => c.status)).toEqual([
        "ALPA",
        "IZIN",
      ]);
      expect(dataSilent.absent_contacts[0].student_id).toBe("std_dimas");
      expect(dataSilent.absent_contacts[0].guardians[0].name).toBe("Siti Rahmawati");
      expect(dataSilent.absent_contacts[0].guardians[0].phone).toBe("081398765432");
      expect(dataSilent.absent_contacts[1].guardians[0].name).toBe("Budi Santoso");
      expect(dataSilent.absent_contacts[1].guardians[0].phone).toBe("081234567890");

      const savedRows = db
        .query("SELECT * FROM attendances WHERE class_id = 'cls_4a' AND date = '2027-01-15'")
        .all();
      expect(savedRows.length).toBe(2);

      const afterNotifCount = (
        db
          .query(
            "SELECT COUNT(*) as total FROM notifications WHERE user_id IN ('usr_budi', 'usr_siti') AND type = 'PRESENSI'"
          )
          .get() as { total: number }
      ).total;
      expect(afterNotifCount).toBe(beforeNotifCount);
    });

    test("GET /api/attendance?month=YYYY-MM memfilter items dan session_items serta menolak format invalid", async () => {
      const resNov = await app.request("/api/attendance?student_id=std_raka&month=2026-11", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resNov.status).toBe(200);
      const dataNov = await resNov.json();
      expect(dataNov.items.length).toBeGreaterThan(0);
      expect(dataNov.items.every((it: any) => String(it.date).startsWith("2026-11-"))).toBe(true);
      expect(dataNov.session_items.length).toBeGreaterThan(0);
      expect(dataNov.session_items.some((si: any) => si.date === "2026-11-25")).toBe(true);
      expect(dataNov.session_items.every((si: any) => String(si.date).startsWith("2026-11-"))).toBe(
        true
      );

      const resJan = await app.request("/api/attendance?student_id=std_raka&month=2027-01", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resJan.status).toBe(200);
      const dataJan = await resJan.json();
      expect(dataJan.items.length).toBe(1);
      expect(dataJan.items[0].date).toBe("2027-01-15");
      expect(dataJan.session_items.length).toBe(1);
      expect(dataJan.session_items[0].date).toBe("2027-01-15");

      for (const badMonth of ["2026-13", "2026-00", "november", ""]) {
        const resInvalid = await app.request(
          `/api/attendance?student_id=std_raka&month=${encodeURIComponent(badMonth)}`,
          {
            headers: { Authorization: `Bearer ${budiToken}` },
          }
        );
        expect(resInvalid.status).toBe(400);
        const errData = await resInvalid.json();
        expect(errData.error.code).toBe("VALIDATION_ERROR");
      }
    });
  });

  // ==========================================
  // 4. Leave Requests Tests
  // ==========================================
  describe("Leave Request Routes (/api/leave-requests)", () => {
    let createdLeaveId: string;

    test("POST /api/leave-requests membuat permohonan izin dengan validasi ketat", async () => {
      // Tanggal tidak valid (end_date < start_date -> 400)
      const resInvalidDate = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "SAKIT",
          start_date: "2026-11-28",
          end_date: "2026-11-27",
          reason: "Salah tanggal",
        }),
      });
      expect(resInvalidDate.status).toBe(400);

      // Siti mencoba membuat izin untuk Raka (403)
      const resForbiddenChild = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sitiToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "SAKIT",
          start_date: "2026-11-28",
          end_date: "2026-11-29",
          reason: "Anak orang lain",
        }),
      });
      expect(resForbiddenChild.status).toBe(403);

      // Budi membuat izin sah untuk Raka
      const resOk = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2026-12-01",
          end_date: "2026-12-02",
          reason: "Khitanan keluarga besar",
        }),
      });
      expect(resOk.status).toBe(201);
      const dataOk = await resOk.json();
      expect(dataOk.leave_request.status).toBe("PENDING");
      createdLeaveId = dataOk.leave_request.id;

      // Verifikasi notifikasi terkirim ke wali kelas Ani
      const notifAni = db
        .query(
          "SELECT * FROM notifications WHERE user_id = 'usr_ani' AND type = 'IZIN' AND reference_id = ?"
        )
        .get(createdLeaveId);
      expect(notifAni).toBeDefined();
    });

    test("PATCH /api/leave-requests/:id/review menyetujui izin & upsert presensi otomatis", async () => {
      // Guardian dilarang me-review (403)
      const resGuardianReview = await app.request(
        `/api/leave-requests/${createdLeaveId}/review`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${budiToken}`,
          },
          body: JSON.stringify({ status: "APPROVED", review_notes: "Disetujui sendiri" }),
        }
      );
      expect(resGuardianReview.status).toBe(403);

      // Guru Ani me-review dan APPROVE
      const resApprove = await app.request(
        `/api/leave-requests/${createdLeaveId}/review`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aniToken}`,
          },
          body: JSON.stringify({
            status: "APPROVED",
            review_notes: "Semoga berkah khitanannya.",
          }),
        }
      );
      expect(resApprove.status).toBe(200);
      const dataApprove = await resApprove.json();
      expect(dataApprove.leave_request.status).toBe("APPROVED");

      // Verifikasi presensi 2026-12-01 & 2026-12-02 otomatis ter-upsert dengan status IZIN
      const attDay1 = db
        .query("SELECT * FROM attendances WHERE student_id = 'std_raka' AND date = '2026-12-01'")
        .get() as any;
      const attDay2 = db
        .query("SELECT * FROM attendances WHERE student_id = 'std_raka' AND date = '2026-12-02'")
        .get() as any;
      expect(attDay1?.status).toBe("IZIN");
      expect(attDay2?.status).toBe("IZIN");

      // Verifikasi notifikasi sampai ke wali murid Budi
      const notifBudi = db
        .query(
          "SELECT * FROM notifications WHERE user_id = 'usr_budi' AND type = 'IZIN' AND reference_id = ?"
        )
        .get(createdLeaveId);
      expect(notifBudi).toBeDefined();
    });

    test("GET /api/attendance/class otomatis mengisi status dan alasan dari izin APPROVED", async () => {
      const resCreate = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2026-12-09",
          end_date: "2026-12-11",
          reason: "Acara keluarga di luar kota",
        }),
      });
      expect(resCreate.status).toBe(201);
      const created = (await resCreate.json()).leave_request;

      const resApprove = await app.request(`/api/leave-requests/${created.id}/review`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          status: "APPROVED",
          review_notes: "Hati-hati di jalan.",
        }),
      });
      expect(resApprove.status).toBe(200);

      const resClass = await app.request("/api/attendance/class?class_id=cls_4a&date=2026-12-10", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resClass.status).toBe(200);
      const dataClass = await resClass.json();
      const rakaRows = dataClass.items.filter((it: any) => it.student_id === "std_raka");
      expect(rakaRows.length).toBe(1);
      expect(rakaRows[0].status).toBe("IZIN");
      expect(rakaRows[0].notes).toBe("Acara keluarga di luar kota");
      expect(rakaRows[0].approved_leave_id).toBe(created.id);
      expect(rakaRows[0].approved_leave_type).toBe("IZIN");
      expect(rakaRows[0].approved_leave_reason).toBe("Acara keluarga di luar kota");
    });
  });

  // ==========================================
  // 5. Academic Tests (Schedule, Assignments, Grades)
  // ==========================================
  describe("Academic Routes (/api/academic)", () => {
    test("GET /api/academic/schedule memverifikasi akses", async () => {
      // Budi mengakses jadwal Raka
      const resBudi = await app.request("/api/academic/schedule?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resBudi.status).toBe(200);
      const dataBudi = await resBudi.json();
      expect(Array.isArray(dataBudi.schedules)).toBe(true);

      // Siti mengakses jadwal Raka (403)
      const resSiti = await app.request("/api/academic/schedule?student_id=std_raka", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(resSiti.status).toBe(403);
    });

    test("POST & GET /api/academic/assignments memverifikasi RBAC", async () => {
      // Guru Ani membuat tugas di kelas 4A binaannya
      const resCreate = await app.request("/api/academic/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          title: "Proyek Miniatur Tata Surya",
          description: "Gunakan plastisin atau bola gabus berdiameter beda.",
          subject: "IPAS",
          due_date: "2026-12-05",
        }),
      });
      expect(resCreate.status).toBe(201);
      const dataCreate = await resCreate.json();
      expect(dataCreate.assignment.title).toBe("Proyek Miniatur Tata Surya");

      // Guru Ani mencoba membuat tugas di kelas 2B (bukan binaannya -> 403)
      const resForbiddenClass = await app.request("/api/academic/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_2b",
          title: "Tugas Salah Kelas",
          description: "Tidak boleh",
          subject: "Tematik",
          due_date: "2026-12-05",
        }),
      });
      expect(resForbiddenClass.status).toBe(403);

      // Guardian dilarang membuat tugas (403)
      const resGuardianCreate = await app.request("/api/academic/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          title: "Tugas Palsu",
          description: "Hacking",
          subject: "IPAS",
          due_date: "2026-12-05",
        }),
      });
      expect(resGuardianCreate.status).toBe(403);

      // Budi membaca tugas Raka
      const resGetAsg = await app.request("/api/academic/assignments?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resGetAsg.status).toBe(200);
      const dataGetAsg = await resGetAsg.json();
      expect(dataGetAsg.assignments.some((a: any) => a.title === "Proyek Miniatur Tata Surya")).toBe(true);

      // Siti mencoba membaca tugas Raka (403)
      const resSitiAsg = await app.request("/api/academic/assignments?student_id=std_raka", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(resSitiAsg.status).toBe(403);
    });

    test("DELETE /api/academic/assignments/:id memverifikasi RBAC dan penghapusan", async () => {
      // Guru Ani membuat tugas di kelas 4A binaannya lalu menghapusnya
      const resCreate = await app.request("/api/academic/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          title: "Tugas Hapus Uji",
          description: "Akan dihapus setelah selesai.",
          subject: "Matematika",
          due_date: "2026-12-08",
        }),
      });
      expect(resCreate.status).toBe(201);
      const { assignment: created } = await resCreate.json();

      // Wali dilarang menghapus tugas (403)
      const resGuardianDelete = await app.request(`/api/academic/assignments/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resGuardianDelete.status).toBe(403);

      // Guru Ani ditolak menghapus tugas kelas lain (asg_3 milik cls_2b -> 403)
      const resOtherClassDelete = await app.request("/api/academic/assignments/asg_3", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resOtherClassDelete.status).toBe(403);

      // ID fiktif mengembalikan 404
      const resNotFound = await app.request("/api/academic/assignments/asg_tidak_ada", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resNotFound.status).toBe(404);

      // Guru Ani berhasil menghapus tugas kelas binaannya
      const resDelete = await app.request(`/api/academic/assignments/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resDelete.status).toBe(200);
      const dataDelete = await resDelete.json();
      expect(dataDelete).toEqual({ deleted: true, id: created.id });

      // Tugas yang dihapus tidak lagi muncul di GET /api/academic/assignments
      const resAfter = await app.request("/api/academic/assignments?student_id=std_raka", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resAfter.status).toBe(200);
      const dataAfter = await resAfter.json();
      expect(dataAfter.assignments.some((a: any) => a.id === created.id)).toBe(false);
    });

    test("POST & GET /api/academic/grades memverifikasi RBAC dan isolasi", async () => {
      // Guru Ani menginput nilai untuk Raka
      const resPostGrade = await app.request("/api/academic/grades", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          subject: "IPAS",
          semester: 1,
          academic_year: "2026/2027",
          score: 95,
          notes: "Pemahaman luar biasa pada konsep rotasi bumi.",
        }),
      });
      expect(resPostGrade.status).toBe(201);
      const dataGrade = await resPostGrade.json();
      expect(dataGrade.grade_note.score).toBe(95);

      // Guru Ani mencoba menginput nilai untuk Nadia di kelas 2B (403)
      const resForbiddenTeacher = await app.request("/api/academic/grades", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          student_id: "std_nadia",
          subject: "Seni",
          semester: 1,
          academic_year: "2026/2027",
          score: 90,
        }),
      });
      expect(resForbiddenTeacher.status).toBe(403);

      // Guardian dilarang menginput nilai (403)
      const resGuardianPost = await app.request("/api/academic/grades", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${budiToken}`,
        },
        body: JSON.stringify({
          student_id: "std_raka",
          subject: "IPAS",
          semester: 1,
          academic_year: "2026/2027",
          score: 100,
        }),
      });
      expect(resGuardianPost.status).toBe(403);

      // Budi membaca nilai Raka
      const resBudiGrades = await app.request("/api/academic/grades?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resBudiGrades.status).toBe(200);
      const dataBudiGrades = await resBudiGrades.json();
      expect(dataBudiGrades.grades.some((g: any) => g.score === 95)).toBe(true);

      // Siti membaca nilai Raka (403)
      const resSitiGrades = await app.request("/api/academic/grades?student_id=std_raka", {
        headers: { Authorization: `Bearer ${sitiToken}` },
      });
      expect(resSitiGrades.status).toBe(403);
    });
  });

  // ==========================================
  // 6. Presensi per Jam Pelajaran & Guru Pengampu
  // ==========================================
  describe("Session Attendance & Subject Teacher RBAC", () => {
    test("Guru Mapel Bambang menerima kelas 4A & 2B dan hanya jadwal PJOK pada ?mine=1", async () => {
      const resMe = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${bambangToken}` },
      });
      expect(resMe.status).toBe(200);
      const dataMe = await resMe.json();
      expect(dataMe.user.id).toBe("usr_bambang");
      const classIds = dataMe.classes.map((c: any) => c.id);
      expect(classIds).toContain("cls_4a");
      expect(classIds).toContain("cls_2b");

      const resMine = await app.request("/api/academic/schedule?mine=1", {
        headers: { Authorization: `Bearer ${bambangToken}` },
      });
      expect(resMine.status).toBe(200);
      const dataMine = await resMine.json();
      expect(dataMine.schedules.length).toBe(2);
      expect(dataMine.schedules.every((s: any) => s.teacher_id === "usr_bambang")).toBe(true);
      expect(dataMine.schedules.every((s: any) => s.subject.includes("PJOK"))).toBe(true);
      expect(dataMine.schedules.map((s: any) => s.class_id).sort()).toEqual(["cls_2b", "cls_4a"]);
    });

    test("Guru Mapel Bambang dapat membaca & menyimpan presensi jam PJOK dengan auto-fill izin APPROVED, roll-up harian TU, dan notifikasi mapel", async () => {
      // Pada test sebelumnya izin std_raka sudah APPROVED untuk 2026-12-09 (Rabu) s/d 2026-12-11
      // Set waktu ke Rabu 2026-12-09 pukul 08:00 WIB (jendela sch_4a_6: PJOK 07:15 - 09:15)
      testNow = new Date("2026-12-09T01:00:00Z");

      const resGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-09",
        {
          headers: { Authorization: `Bearer ${bambangToken}` },
        }
      );
      expect(resGet.status).toBe(200);
      const dataGet = await resGet.json();
      expect(dataGet.class_id).toBe("cls_4a");
      expect(dataGet.schedule.id).toBe("sch_4a_6");
      expect(dataGet.schedule.subject).toBe("PJOK (Olahraga)");
      expect(dataGet.session_window.status).toBe("OPEN");
      expect(dataGet.session_window.can_submit).toBe(true);

      const rakaItem = dataGet.items.find((it: any) => it.student_id === "std_raka");
      expect(rakaItem).toBeDefined();
      expect(rakaItem.schedule_id).toBe("sch_4a_6");
      expect(rakaItem.status).toBe("IZIN");
      expect(rakaItem.notes).toBe("Acara keluarga di luar kota");
      expect(rakaItem.approved_leave_id).toBeDefined();

      // Simpan presensi sesi PJOK (Raka HADIR, Dimas ALPA)
      const resBulk = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-09",
          notify_guardians: true,
          attendances: [
            { student_id: "std_raka", status: "HADIR", notes: "Aktif senam" },
            { student_id: "std_dimas", status: "ALPA", notes: "Tidak tampak di lapangan" },
          ],
        }),
      });
      expect(resBulk.status).toBe(200);
      const dataBulk = await resBulk.json();
      expect(dataBulk.success).toBe(true);
      expect(dataBulk.recorded_count).toBe(2);
      expect(dataBulk.notified_count).toBe(1);

      // Verifikasi tertulis di session_attendances
      const sessionRows = db
        .query(
          "SELECT * FROM session_attendances WHERE schedule_id = 'sch_4a_6' AND date = '2026-12-09'"
        )
        .all() as any[];
      expect(sessionRows.length).toBe(2);

      // Verifikasi auto-roll-up ke tabel attendances (rekap harian TU)
      const dimasDaily = db
        .query("SELECT * FROM attendances WHERE student_id = 'std_dimas' AND date = '2026-12-09'")
        .get() as any;
      expect(dimasDaily?.status).toBe("ALPA");

      // Geser ke Rabu 2026-12-09 pukul 10:00 WIB (jendela sch_4a_7: Pendidikan Pancasila Ibu Ani 09:45 - 11:15)
      testNow = new Date("2026-12-09T03:00:00Z");

      // Verifikasi prioritas roll-up: jika sesi lain SAKIT dan sesi PJOK HADIR, harian tetap SAKIT
      const resBulkAni = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_7",
          date: "2026-12-09",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "SAKIT", notes: "Pulang UKS" }],
        }),
      });
      expect(resBulkAni.status).toBe(200);

      const rakaDaily = db
        .query("SELECT * FROM attendances WHERE student_id = 'std_raka' AND date = '2026-12-09'")
        .get() as any;
      expect(rakaDaily?.status).toBe("SAKIT");

      // Verifikasi notifikasi ke wali Siti menyertakan mata pelajaran PJOK
      const notifSiti = db
        .query(
          "SELECT * FROM notifications WHERE user_id = 'usr_siti' AND type = 'PRESENSI' ORDER BY rowid DESC LIMIT 1"
        )
        .get() as any;
      expect(notifSiti).toBeDefined();
      expect(notifSiti.body).toContain("PJOK");

      // Verifikasi GET /api/attendance?student_id=std_raka menyertakan session_items
      const resAtt = await app.request("/api/attendance?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      expect(resAtt.status).toBe(200);
      const dataAtt = await resAtt.json();
      expect(Array.isArray(dataAtt.session_items)).toBe(true);
      expect(
        dataAtt.session_items.some(
          (si: any) => si.schedule_id === "sch_4a_6" && si.subject === "PJOK (Olahraga)"
        )
      ).toBe(true);
    });

    test("RBAC Negatif: guru tidak boleh membaca/mengisi presensi jam pelajaran guru lain", async () => {
      // Selasa 2026-12-08 pukul 08:00 WIB (sch_4a_4 Matematika milik Ani 07:15 - 08:45)
      testNow = new Date("2026-12-08T01:00:00Z");

      // Bambang ditolak GET presensi Matematika milik Ani (sch_4a_4)
      const resBambangGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_4&date=2026-12-08",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resBambangGet.status).toBe(403);

      // Bambang ditolak POST presensi Matematika milik Ani (sch_4a_4)
      const resBambangPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_4",
          date: "2026-12-08",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resBambangPost.status).toBe(403);

      // Rabu 2026-12-09 pukul 08:00 WIB (sch_4a_6 PJOK milik Bambang 07:15 - 09:15)
      testNow = new Date("2026-12-09T01:00:00Z");

      // Ani (Wali Kelas 4A) ditolak POST presensi jam PJOK milik Bambang (sch_4a_6)
      const resAniPostPjok = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-09",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resAniPostPjok.status).toBe(403);
    });

    test("GET /api/academic/schedule?mine=1 untuk guru hanya mengembalikan jadwal yang diampu (teacher_id === user.id)", async () => {
      const resAniMine = await app.request("/api/academic/schedule?mine=1", {
        headers: { Authorization: `Bearer ${aniToken}` },
      });
      expect(resAniMine.status).toBe(200);
      const dataAniMine = await resAniMine.json();
      expect(dataAniMine.schedules.length).toBe(5);
      expect(dataAniMine.schedules.every((s: any) => s.teacher_id === "usr_ani")).toBe(true);

      const subjects = dataAniMine.schedules.map((s: any) => s.subject);
      expect(subjects).not.toContain("Upacara Bendera");
      expect(subjects).not.toContain("Pendidikan Agama & Budi Pekerti");
      expect(subjects).not.toContain("PJOK (Olahraga)");
      expect(subjects).not.toContain("Bahasa Inggris");
      expect(subjects).not.toContain("Seni Musik & Tari (SBdP)");
      expect(subjects).not.toContain("Bahasa Jawa / Muatan Lokal");
    });

    test("Wali kelas (usr_ani) ditolak mengisi presensi tanpa schedule_id, jadwal teacher_id NULL, atau jadwal guru lain", async () => {
      // Senin 2026-12-14 pukul 07:15 WIB (saat Upacara Bendera sch_4a_1 teacher_id IS NULL)
      testNow = new Date("2026-12-14T00:15:00Z");

      // Tanpa schedule_id -> 403 SUBJECT_TEACHER_ONLY
      const resNoSchedule = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          date: "2026-12-14",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resNoSchedule.status).toBe(403);
      const dataNoSchedule = await resNoSchedule.json();
      expect(dataNoSchedule.error.code).toBe("SUBJECT_TEACHER_ONLY");

      // Jadwal teacher_id IS NULL (sch_4a_1 Upacara Bendera) -> 403
      const resNullTeacher = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_1",
          date: "2026-12-14",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resNullTeacher.status).toBe(403);

      // Jadwal teacher_id IS NULL (sch_4a_2 Pendidikan Agama) -> 403
      testNow = new Date("2026-12-14T01:00:00Z");
      const resNullTeacher2 = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_2",
          date: "2026-12-14",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resNullTeacher2.status).toBe(403);

      // Jadwal guru lain (sch_4a_6 PJOK Bambang pada Rabu 2026-12-16 08:00 WIB) -> 403
      testNow = new Date("2026-12-16T01:00:00Z");
      const resOtherTeacher = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aniToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-16",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resOtherTeacher.status).toBe(403);
    });

    test("Admin TU (usr_admin) boleh GET /api/attendance/class untuk rekap, tetapi ditolak 403 saat POST /api/attendance/bulk", async () => {
      testNow = new Date("2026-12-16T01:00:00Z");

      const resAdminGetDaily = await app.request(
        "/api/attendance/class?class_id=cls_4a&date=2026-12-16",
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      expect(resAdminGetDaily.status).toBe(200);

      const resAdminGetSession = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-16",
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      expect(resAdminGetSession.status).toBe(200);

      const resAdminPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-16",
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resAdminPost.status).toBe(403);
    });

    test("Penguncian waktu ketat pada sch_4a_6 (RABU 07:15 - 09:15 WIB)", async () => {
      // 1. 07:14 WIB (sebelum mulai) -> NOT_STARTED
      testNow = new Date("2026-12-16T00:14:00Z");
      const resEarlyGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-16",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resEarlyGet.status).toBe(200);
      const dataEarlyGet = await resEarlyGet.json();
      expect(dataEarlyGet.session_window.status).toBe("NOT_STARTED");
      expect(dataEarlyGet.session_window.can_submit).toBe(false);

      const resEarlyPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-16",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resEarlyPost.status).toBe(403);
      expect((await resEarlyPost.json()).error.code).toBe("ATTENDANCE_WINDOW_CLOSED");

      // 2. 07:15 WIB (tepat mulai) -> OPEN
      testNow = new Date("2026-12-16T00:15:00Z");
      const resOpenGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-16",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resOpenGet.status).toBe(200);
      const dataOpenGet = await resOpenGet.json();
      expect(dataOpenGet.session_window.status).toBe("OPEN");
      expect(dataOpenGet.session_window.can_submit).toBe(true);

      const resOpenPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-16",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resOpenPost.status).toBe(200);

      // 3. 09:15 WIB (tepat selesai) -> CLOSED
      testNow = new Date("2026-12-16T02:15:00Z");
      const resClosedGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-16",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resClosedGet.status).toBe(200);
      const dataClosedGet = await resClosedGet.json();
      expect(dataClosedGet.session_window.status).toBe("CLOSED");
      expect(dataClosedGet.session_window.can_submit).toBe(false);

      const resClosedPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-16",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resClosedPost.status).toBe(403);
      expect((await resClosedPost.json()).error.code).toBe("ATTENDANCE_WINDOW_CLOSED");

      // 4. Hari berbeda (Kamis 2026-12-17 08:00 WIB) -> WRONG_DAY
      testNow = new Date("2026-12-17T01:00:00Z");
      const resWrongDayGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-17",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resWrongDayGet.status).toBe(200);
      const dataWrongDayGet = await resWrongDayGet.json();
      expect(dataWrongDayGet.session_window.status).toBe("WRONG_DAY");
      expect(dataWrongDayGet.session_window.can_submit).toBe(false);

      const resWrongDayPost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-17",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resWrongDayPost.status).toBe(403);
      expect((await resWrongDayPost.json()).error.code).toBe("ATTENDANCE_WINDOW_CLOSED");

      // 5. Tanggal berbeda pada hari yang sama (Rabu 2026-12-16 08:00 WIB tapi target date 2026-12-09) -> WRONG_DAY
      testNow = new Date("2026-12-16T01:00:00Z");
      const resWrongDateGet = await app.request(
        "/api/attendance/class?class_id=cls_4a&schedule_id=sch_4a_6&date=2026-12-09",
        { headers: { Authorization: `Bearer ${bambangToken}` } }
      );
      expect(resWrongDateGet.status).toBe(200);
      const dataWrongDateGet = await resWrongDateGet.json();
      expect(dataWrongDateGet.session_window.status).toBe("WRONG_DAY");
      expect(dataWrongDateGet.session_window.can_submit).toBe(false);

      const resWrongDatePost = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bambangToken}`,
        },
        body: JSON.stringify({
          class_id: "cls_4a",
          schedule_id: "sch_4a_6",
          date: "2026-12-09",
          notify_guardians: false,
          attendances: [{ student_id: "std_raka", status: "HADIR" }],
        }),
      });
      expect(resWrongDatePost.status).toBe(403);
      expect((await resWrongDatePost.json()).error.code).toBe("ATTENDANCE_WINDOW_CLOSED");
    });
  });
});
