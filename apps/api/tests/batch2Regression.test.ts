import { describe, test, expect, beforeAll } from "bun:test";
import { Database } from "bun:sqlite";
import { createApp } from "../src/app";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createRateLimiter } from "../src/middleware/rateLimit";
import { Hono } from "hono";

function setupTestApp(getNow?: () => Date) {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  ensureSchema(db);
  const app = createApp(db, { now: getNow });
  return { app, db };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string
): Promise<string> {
  const res = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "neoschola123" }),
  });
  expect(res.status).toBe(200);
  const data = await res.json();
  return data.token;
}

describe("Batch 2 Pilot Blockers Regression Tests", () => {
  let app: ReturnType<typeof createApp>;
  let db: Database;
  // Kamis 26 Nov 2026 09:30 WIB (sesi sch_2b_6 PJOK kelas 2B aktif)
  let testNow = new Date("2026-11-26T02:30:00Z");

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

    budiToken = await loginAs(app, "wali.budi@neoschola.demo");
    sitiToken = await loginAs(app, "wali.siti@neoschola.demo");
    aniToken = await loginAs(app, "guru.ani@neoschola.demo");
    bambangToken = await loginAs(app, "guru.bambang@neoschola.demo");
    adminToken = await loginAs(app, "admin.tu@neoschola.demo");
  });

  // ==========================================
  // TIKET-03: IDOR Presensi Massal Guru
  // ==========================================
  describe("TIKET-03: Validasi siswa aktif pada kelas jadwal saat bulk attendance", () => {
    test("Menolak (403) seluruh batch jika ada student_id di luar kelas jadwal tanpa menyisakan mutasi atau kebocoran no. HP wali", async () => {
      const beforeAttCount = (
        db
          .query("SELECT COUNT(*) as c FROM attendances WHERE student_id = 'std_dimas' AND date = '2026-11-26'")
          .get() as { c: number }
      ).c;
      const beforeNotifCount = (
        db
          .query("SELECT COUNT(*) as c FROM notifications WHERE user_id = 'usr_siti'")
          .get() as { c: number }
      ).c;

      // Guru Bambang pada sch_2b_6 (Kelas 2B) mengirim std_nadia (2B, sah) + std_dimas (4A, lintas kelas)
      const res = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bambangToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          class_id: "cls_2b",
          schedule_id: "sch_2b_6",
          date: "2026-11-26",
          notify_guardians: true,
          attendances: [
            { student_id: "std_nadia", status: "HADIR" },
            { student_id: "std_dimas", status: "ALPA", notes: "IDOR test" },
          ],
        }),
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("FORBIDDEN_STUDENT_ACCESS");
      expect(body.absent_contacts).toBeUndefined();

      // Pastikan atomik: Nadia (2B) juga tidak tersimpan & 0 notifikasi ke wali Dimas
      const nadiaSession = db
        .query("SELECT * FROM session_attendances WHERE schedule_id = 'sch_2b_6' AND student_id = 'std_nadia' AND date = '2026-11-26'")
        .get();
      expect(nadiaSession).toBeNull();

      const afterAttCount = (
        db
          .query("SELECT COUNT(*) as c FROM attendances WHERE student_id = 'std_dimas' AND date = '2026-11-26'")
          .get() as { c: number }
      ).c;
      expect(afterAttCount).toBe(beforeAttCount);

      const afterNotifCount = (
        db
          .query("SELECT COUNT(*) as c FROM notifications WHERE user_id = 'usr_siti'")
          .get() as { c: number }
      ).c;
      expect(afterNotifCount).toBe(beforeNotifCount);
    });

    test("Mengizinkan (200) presensi massal yang seluruh siswanya berada di kelas jadwal sah", async () => {
      const res = await app.request("/api/attendance/bulk", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bambangToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          class_id: "cls_2b",
          schedule_id: "sch_2b_6",
          date: "2026-11-26",
          notify_guardians: false,
          attendances: [{ student_id: "std_nadia", status: "HADIR" }],
        }),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.recorded_count).toBe(1);
    });
  });

  // ==========================================
  // TIKET-04: Keunikan receipt_no SPP & WIB
  // ==========================================
  describe("TIKET-04: Keunikan kuitansi SPP (receipt_no) & zona waktu WIB", () => {
    test("Index UNIQUE pada invoices(receipt_no) mencegah duplikasi dan verifikasi ulang PAID ditolak 409", async () => {
      // Buat 2 tagihan menunggu verifikasi
      db.run(
        `INSERT INTO invoices (id, student_id, title, amount, due_date, status, payment_method, payment_ref, paid_at)
         VALUES
           ('inv_t4_a', 'std_raka', 'SPP Des A', 250000, '2026-12-10', 'WAITING_VERIFICATION', 'VA', 'REF-A', '2026-11-30 17:15:00'),
           ('inv_t4_b', 'std_nadia', 'SPP Des B', 250000, '2026-12-10', 'WAITING_VERIFICATION', 'VA', 'REF-B', '2026-11-30 17:20:00'),
           ('inv_t4_unpaid', 'std_raka', 'SPP Unpaid', 250000, '2026-12-10', 'UNPAID', NULL, NULL, NULL)`
      );

      // Set waktu menjadi 30 Nov 2026 17:15 UTC = 1 Des 2026 00:15 WIB
      testNow = new Date("2026-11-30T17:15:00Z");

      // Simulasikan kuitansi lama KW-202612-0005 agar MAX urut jadi 0006 (bukan COUNT+1 = 0002)
      db.run(
        `INSERT INTO invoices (id, student_id, title, amount, due_date, status, payment_method, payment_ref, receipt_no, paid_at)
         VALUES ('inv_t4_gap', 'std_dimas', 'SPP Gap', 250000, '2026-12-10', 'PAID', 'VA', 'REF-GAP', 'KW-202612-0005', '2026-11-30 17:05:00')`
      );

      // Verifikasi inv_t4_a -> harus KW-202612-0006
      const resA = await app.request("/api/invoices/inv_t4_a/verify", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "PAID" }),
      });
      expect(resA.status).toBe(200);
      const dataA = await resA.json();
      expect(dataA.invoice.receipt_no).toBe("KW-202612-0006");

      // Verifikasi inv_t4_b -> harus KW-202612-0007
      const resB = await app.request("/api/invoices/inv_t4_b/verify", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "PAID" }),
      });
      expect(resB.status).toBe(200);
      const dataB = await resB.json();
      expect(dataB.invoice.receipt_no).toBe("KW-202612-0007");

      // Verifikasi ulang tagihan PAID -> 409 & receipt_no tidak berubah
      const resReverify = await app.request("/api/invoices/inv_t4_a/verify", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "PAID" }),
      });
      expect(resReverify.status).toBe(409);
      const rowA = db
        .query("SELECT receipt_no FROM invoices WHERE id = 'inv_t4_a'")
        .get() as { receipt_no: string };
      expect(rowA.receipt_no).toBe("KW-202612-0006");

      // Verifikasi tagihan UNPAID tanpa konfirmasi pembayaran -> 409
      const resUnpaid = await app.request("/api/invoices/inv_t4_unpaid/verify", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "PAID" }),
      });
      expect(resUnpaid.status).toBe(409);

      // Unique index SQLite menolak duplikat receipt_no secara langsung
      expect(() =>
        db.run(
          `INSERT INTO invoices (id, student_id, title, amount, due_date, status, receipt_no)
           VALUES ('inv_dup', 'std_raka', 'Dup', 1000, '2026-12-10', 'PAID', 'KW-202612-0006')`
        )
      ).toThrow();

      // Ekspor Excel bulan 2026-12 tetap menyertakan pembayaran 30 Nov 17:15 UTC (1 Des 00:15 WIB)
      const exportRes = await app.request("/api/invoices/export?month=2026-12", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(exportRes.status).toBe(200);
    });
  });

  // ==========================================
  // TIKET-05: Thread Pesan Guru & Identitas Pengirim
  // ==========================================
  describe("TIKET-05: Validasi akses siswa & teacher_id saat POST /api/threads oleh TEACHER", () => {
    test("Menolak (403) guru membuat thread untuk siswa kelas lain atau memakai teacher_id guru lain", async () => {
      // Ani (wali kelas 4A) mencoba buka thread untuk Nadia (kelas 2B) -> 403
      const resOtherClass = await app.request("/api/threads", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aniToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_nadia",
          teacher_id: "usr_ani",
          subject: "Konsultasi",
          initial_message: "Halo wali Nadia",
        }),
      });
      expect(resOtherClass.status).toBe(403);

      // Ani mencoba spoof teacher_id milik Bambang untuk siswa 4A -> 403
      const resSpoof = await app.request("/api/threads", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aniToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          teacher_id: "usr_bambang",
          subject: "Spoof Guru",
          initial_message: "Mengaku Pak Bambang",
        }),
      });
      expect(resSpoof.status).toBe(403);

      // Guru mapel lintas kelas (Bambang, mengajar 4A & 2B) sah membuka thread untuk Raka (4A) & Nadia (2B)
      const resCrossClass = await app.request("/api/threads", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bambangToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_nadia",
          teacher_id: "usr_bambang",
          subject: "Latihan PJOK",
          initial_message: "Mohon bawa sepatu olahraga besok.",
        }),
      });
      expect(resCrossClass.status).toBe(201);

      // Guru mapel ditolak (403) jika siswa berstatus non-aktif (is_active = 0)
      db.run(
        `INSERT INTO students (id, nis, nisn, full_name, nickname, class_id, gender, birth_date, is_active)
         VALUES ('std_inactive_2b', '202402999', '0999999999', 'Siswa Nonaktif', 'Nonaktif', 'cls_2b', 'L', '2018-01-01', 0)`
      );
      const resInactive = await app.request("/api/threads", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bambangToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_inactive_2b",
          teacher_id: "usr_bambang",
          subject: "Konfirmasi Nonaktif",
          initial_message: "Tes siswa nonaktif",
        }),
      });
      expect(resInactive.status).toBe(403);
    });
  });

  // ==========================================
  // TIKET-06: Validasi Izin Digital & Review Lock
  // ==========================================
  describe("TIKET-06: Validasi tanggal kalender, max 30 hari, anti-overlap, dan kunci review izin", () => {
    test("Menolak tanggal invalid, end < start, >30 hari (400) serta overlap (409) dan review ulang (409)", async () => {
      // 1. Tanggal kalender tidak nyata (2026-02-30) -> 400
      const resInvalidDate = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2026-02-30",
          end_date: "2026-03-01",
          reason: "Urusan keluarga",
        }),
      });
      expect(resInvalidDate.status).toBe(400);

      // 2. Durasi > 30 hari kalender (1 Des s.d. 31 Des = 31 hari) -> 400
      const resTooLong = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2026-12-01",
          end_date: "2026-12-31",
          reason: "Perjalanan panjang",
        }),
      });
      expect(resTooLong.status).toBe(400);

      // 3. Pengajuan lintas tahun sah (2026-12-30 s.d. 2027-01-02 = 4 hari) -> 201
      const resValid = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2026-12-30",
          end_date: "2027-01-02",
          reason: "Acara keluarga akhir tahun",
        }),
      });
      expect(resValid.status).toBe(201);
      const validData = await resValid.json();
      const leaveId = validData.leave_request.id;

      // 4. Pengajuan tumpang tindih dengan izin PENDING -> 409
      const resOverlap = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "SAKIT",
          start_date: "2027-01-01",
          end_date: "2027-01-03",
          reason: "Demam",
        }),
      });
      expect(resOverlap.status).toBe(409);

      // 5. Approve izin -> tepat 4 baris presensi lintas tahun terbentuk
      const resApprove = await app.request(`/api/leave-requests/${leaveId}/review`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${aniToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "APPROVED" }),
      });
      expect(resApprove.status).toBe(200);

      const createdAtts = db
        .query(
          `SELECT date FROM attendances
           WHERE student_id = 'std_raka' AND date BETWEEN '2026-12-30' AND '2027-01-02'
           ORDER BY date ASC`
        )
        .all() as { date: string }[];
      expect(createdAtts.map((r) => r.date)).toEqual([
        "2026-12-30",
        "2026-12-31",
        "2027-01-01",
        "2027-01-02",
      ]);

      // 6. Review ulang izin yang sudah APPROVED -> 409
      const resReReview = await app.request(`/api/leave-requests/${leaveId}/review`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${aniToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "REJECTED" }),
      });
      expect(resReReview.status).toBe(409);
    });
  });

  // ==========================================
  // TIKET-07: Validasi Skema URL & Proxy Rate Limiter
  // ==========================================
  describe("TIKET-07: Validasi skema URL & anti-spoofing rate limiter", () => {
    test("Menolak URL berbahaya javascript:/data: pada lampiran izin & bukti pembayaran", async () => {
      const resLeaveXss = await app.request("/api/leave-requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "IZIN",
          start_date: "2027-02-10",
          end_date: "2027-02-10",
          reason: "Keperluan keluarga",
          attachment_url: "javascript:alert(1)",
        }),
      });
      expect(resLeaveXss.status).toBe(400);

      const resPayXss = await app.request("/api/invoices/inv_1/submit-payment", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${budiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          payment_method: "TRANSFER",
          payment_proof_url: "data:text/html,<script>alert(1)</script>",
        }),
      });
      expect(resPayXss.status).toBe(400);
    });

    test("Rate limiter tetap memicu 429 meski klien memalsukan header x-forwarded-for berbeda-beda", async () => {
      const testRouter = new Hono<any>();
      testRouter.use(
        "*",
        createRateLimiter({
          keyPrefix: "spoof-test",
          windowMs: 10_000,
          max: 2,
          trustProxy: false,
        })
      );
      testRouter.post("/ping", (c) => c.json({ ok: true }));

      const r1 = await testRouter.request("/ping", {
        method: "POST",
        headers: { "x-forwarded-for": "1.1.1.1" },
      });
      expect(r1.status).toBe(200);

      const r2 = await testRouter.request("/ping", {
        method: "POST",
        headers: { "x-forwarded-for": "2.2.2.2" },
      });
      expect(r2.status).toBe(200);

      const r3 = await testRouter.request("/ping", {
        method: "POST",
        headers: { "x-forwarded-for": "3.3.3.3" },
      });
      expect(r3.status).toBe(429);

      // Dengan trustProxy: true, pemalsuan hop paling kiri maupun cf-connecting-ip tetap tidak lolos
      const proxyRouter = new Hono<any>();
      proxyRouter.use(
        "*",
        createRateLimiter({
          keyPrefix: "proxy-hop",
          windowMs: 10_000,
          max: 1,
          trustProxy: true,
        })
      );
      proxyRouter.post("/ping", (c) => c.json({ ok: true }));

      const p1 = await proxyRouter.request("/ping", {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.1",
          "x-forwarded-for": "9.9.9.9, 203.0.113.5",
        },
      });
      expect(p1.status).toBe(200);

      const p2 = await proxyRouter.request("/ping", {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.2",
          "x-forwarded-for": "8.8.8.8, 203.0.113.5",
        },
      });
      expect(p2.status).toBe(429);

      // Dengan trustedIpHeader eksplisit (mis. Cloudflare), header tersebut dihormati
      const cfRouter = new Hono<any>();
      cfRouter.use(
        "*",
        createRateLimiter({
          keyPrefix: "cf-header",
          windowMs: 10_000,
          max: 1,
          trustProxy: true,
          trustedIpHeader: "cf-connecting-ip",
        })
      );
      cfRouter.post("/ping", (c) => c.json({ ok: true }));

      const c1 = await cfRouter.request("/ping", {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.10",
          "x-forwarded-for": "203.0.113.5",
        },
      });
      expect(c1.status).toBe(200);

      const c2 = await cfRouter.request("/ping", {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.11",
          "x-forwarded-for": "203.0.113.5",
        },
      });
      expect(c2.status).toBe(200);
    });
  });
});
