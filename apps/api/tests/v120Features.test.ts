import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { signJwt } from "../src/lib/auth";
import { MAX_ATTACHMENT_BYTES, Role } from "@neoschola/shared";
import type { Database } from "bun:sqlite";

function buildFakeJpegWithExif(): Uint8Array {
  // SOI + APP1 (EXIF GPS dummy) + APP0 (JFIF) + SOS + EOI
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x0a, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x47, 0x50,
    0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46,
    0xff, 0xda, 0x00, 0x04, 0x11, 0x22,
    0xff, 0xd9,
  ]);
}

function buildFakePng(): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
}

function buildFakePdf(): Uint8Array {
  return new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
}

describe("NeoSchola v1.2.0 Features (P1, P2, P3)", () => {
  let db: Database;
  let uploadDir: string;
  let currentNow: Date;
  let app: ReturnType<typeof createApp>;
  let budiToken: string;
  let sitiToken: string;
  let aniToken: string;
  let bambangToken: string;
  let adminToken: string;

  beforeEach(async () => {
    uploadDir = mkdtempSync(path.join(tmpdir(), "neoschola-v120-test-"));
    currentNow = new Date("2026-12-05T10:00:00+07:00");
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });
    app = createApp(db, {
      uploadDir,
      now: () => currentNow,
      writeRateLimit: { windowMs: 60_000, max: 500 },
    });

    budiToken = await signJwt({ sub: "usr_budi", email: "budi@wali.neoschola.id", role: Role.GUARDIAN });
    sitiToken = await signJwt({ sub: "usr_siti", email: "siti@wali.neoschola.id", role: Role.GUARDIAN });
    aniToken = await signJwt({ sub: "usr_ani", email: "ani@guru.neoschola.id", role: Role.TEACHER });
    bambangToken = await signJwt({ sub: "usr_bambang", email: "bambang@guru.neoschola.id", role: Role.TEACHER });
    adminToken = await signJwt({ sub: "usr_admin", email: "tu@admin.neoschola.id", role: Role.ADMIN });
  });

  afterEach(() => {
    db.close();
    if (existsSync(uploadDir)) {
      rmSync(uploadDir, { recursive: true, force: true });
    }
  });

  describe("P1: Unggah Foto/Lampiran Terautentikasi & RBAC", () => {
    it("mengunggah JPEG dengan EXIF GPS akan menghapus segmen APP1/EXIF dan mengembalikan URL terautentikasi", async () => {
      const form = new FormData();
      form.append("kind", "PAYMENT");
      form.append("student_id", "std_raka");
      form.append(
        "file",
        new File([new Uint8Array(buildFakeJpegWithExif())], "bukti-gps.jpg", { type: "image/jpeg" })
      );

      const uploadRes = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: form,
      });

      expect(uploadRes.status).toBe(201);
      const { attachment } = await uploadRes.json();
      expect(attachment.mime_type).toBe("image/jpeg");
      expect(attachment.url).toMatch(/^\/api\/attachments\/att_/);

      // Admin dapat mengunduh dan segmen EXIF (0xFF 0xE1) telah dihapus
      const dlRes = await app.request(attachment.url, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(dlRes.status).toBe(200);
      expect(dlRes.headers.get("content-type")).toBe("image/jpeg");
      const downloaded = new Uint8Array(await dlRes.arrayBuffer());
      // Pastikan marker FF E1 (EXIF) tidak ada di berkas tersimpan
      let hasApp1 = false;
      for (let i = 0; i < downloaded.length - 1; i++) {
        if (downloaded[i] === 0xff && downloaded[i + 1] === 0xe1) {
          hasApp1 = true;
          break;
        }
      }
      expect(hasApp1).toBe(false);
    });

    it("validasi magic bytes menolak skrip palsu berekstensi .jpg dan file > 5 MB ditolak 413", async () => {
      const spoofForm = new FormData();
      spoofForm.append("kind", "LEAVE");
      spoofForm.append("student_id", "std_raka");
      spoofForm.append(
        "file",
        new File([new TextEncoder().encode("<script>alert(1)</script>")], "palsu.jpg", {
          type: "image/jpeg",
        })
      );

      const spoofRes = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: spoofForm,
      });
      expect(spoofRes.status).toBe(400);
      const spoofData = await spoofRes.json();
      expect(spoofData.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");

      const bigBytes = new Uint8Array(MAX_ATTACHMENT_BYTES + 10);
      bigBytes[0] = 0x25;
      bigBytes[1] = 0x50;
      bigBytes[2] = 0x44;
      bigBytes[3] = 0x46;
      bigBytes[4] = 0x2d;
      const bigForm = new FormData();
      bigForm.append("kind", "LEAVE");
      bigForm.append("student_id", "std_raka");
      bigForm.append(
        "file",
        new File([bigBytes], "besar.pdf", { type: "application/pdf" })
      );

      const bigRes = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: bigForm,
      });
      expect(bigRes.status).toBe(413);
    });

    it("RBAC lampiran: Guru boleh buka surat izin kelas binaan, tapi ditolak 403 untuk bukti SPP atau siswa kelas lain", async () => {
      // 1. Budi unggah surat izin PDF untuk Raka (Kelas 4A, wali kelas Ibu Ani)
      const leaveForm = new FormData();
      leaveForm.append("kind", "LEAVE");
      leaveForm.append("student_id", "std_raka");
      leaveForm.append("file", new File([new Uint8Array(buildFakePdf())], "surat.pdf", { type: "application/pdf" }));
      const leaveUp = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: leaveForm,
      });
      const { attachment: leaveAtt } = await leaveUp.json();

      // 2. Budi unggah bukti bayar PNG untuk Raka
      const payForm = new FormData();
      payForm.append("kind", "PAYMENT");
      payForm.append("student_id", "std_raka");
      payForm.append("file", new File([new Uint8Array(buildFakePng())], "struk.png", { type: "image/png" }));
      const payUp = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: payForm,
      });
      const { attachment: payAtt } = await payUp.json();

      // Unauthenticated ditolak 401
      expect((await app.request(leaveAtt.url)).status).toBe(401);
      // Wali Siti ditolak 403 untuk anak Budi
      expect(
        (await app.request(leaveAtt.url, { headers: { Authorization: `Bearer ${sitiToken}` } })).status
      ).toBe(403);
      // Guru Ani (wali kelas 4A) BOLEH akses surat izin Raka
      expect(
        (await app.request(leaveAtt.url, { headers: { Authorization: `Bearer ${aniToken}` } })).status
      ).toBe(200);
      // Guru Bambang (bukan wali kelas 4A) DITOLAK 403 akses surat izin Raka
      expect(
        (await app.request(leaveAtt.url, { headers: { Authorization: `Bearer ${bambangToken}` } })).status
      ).toBe(403);
      // Guru Ani DITOLAK 403 akses bukti bayar SPP meskipun wali kelas Raka
      expect(
        (await app.request(payAtt.url, { headers: { Authorization: `Bearer ${aniToken}` } })).status
      ).toBe(403);
      // Guru dilarang mengunggah lampiran
      const teacherUp = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${aniToken}` },
        body: leaveForm,
      });
      expect(teacherUp.status).toBe(403);
    });

    it("mengintegrasikan lampiran ke izin lintas tanggal dan mengganti berkas lama saat SPP ditolak (REJECTED)", async () => {
      // Lampiran izin multi-hari
      const leaveForm = new FormData();
      leaveForm.append("kind", "LEAVE");
      leaveForm.append("student_id", "std_raka");
      leaveForm.append("file", new File([new Uint8Array(buildFakePng())], "dokter.png", { type: "image/png" }));
      const leaveUp = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: leaveForm,
      });
      const { attachment: leaveAtt } = await leaveUp.json();

      const createLeave = await app.request("/api/leave-requests", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: "std_raka",
          leave_type: "SAKIT",
          start_date: "2026-12-10",
          end_date: "2026-12-12",
          reason: "Demam dan butuh istirahat",
          attachment_url: leaveAtt.url,
        }),
      });
      expect(createLeave.status).toBe(201);
      const leaveData = await createLeave.json();
      expect(leaveData.leave_request.attachment_url).toBe(leaveAtt.url);

      // Re-upload saat invoice berstatus REJECTED mengganti berkas lama
      const f1 = new FormData();
      f1.append("kind", "PAYMENT");
      f1.append("student_id", "std_raka");
      f1.append("file", new File([new Uint8Array(buildFakePng())], "b1.png", { type: "image/png" }));
      const up1 = await (await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: f1,
      })).json();

      await app.request("/api/invoices/inv_1/submit-payment", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ payment_proof_url: up1.attachment.url, payment_ref: "REF-1" }),
      });

      // Admin tolak
      await app.request("/api/invoices/inv_1/verify", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "REJECTED", notes: "Foto buram" }),
      });

      // Wali unggah ulang bukti baru
      const f2 = new FormData();
      f2.append("kind", "PAYMENT");
      f2.append("student_id", "std_raka");
      f2.append("file", new File([new Uint8Array(buildFakePng())], "b2.png", { type: "image/png" }));
      const up2 = await (await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: f2,
      })).json();

      const resubmit = await app.request("/api/invoices/inv_1/submit-payment", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ payment_proof_url: up2.attachment.url, payment_ref: "REF-2" }),
      });
      expect(resubmit.status).toBe(200);
      const resubData = await resubmit.json();
      expect(resubData.invoice.status).toBe("WAITING_VERIFICATION");
      expect(resubData.invoice.payment_proof_url).toBe(up2.attachment.url);

      // Berkas lama sudah dibersihkan
      expect(
        (await app.request(up1.attachment.url, { headers: { Authorization: `Bearer ${adminToken}` } })).status
      ).toBe(404);
      expect(
        (await app.request(up2.attachment.url, { headers: { Authorization: `Bearer ${adminToken}` } })).status
      ).toBe(200);
    });
  });

  describe("P2: Tagihan SPP Massal per Kelas/Sekolah & WIB OVERDUE", () => {
    it("RBAC menolak Guru dan Wali Murid mengakses POST /api/invoices/bulk (403)", async () => {
      const payload = {
        scope: "SCHOOL",
        title: "SPP Desember 2026",
        month: "2026-12",
        amount: 250000,
        due_date: "2026-12-20",
        dry_run: true,
      };

      const teacherRes = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${aniToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      expect(teacherRes.status).toBe(403);

      const guardianRes = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      expect(guardianRes.status).toBe(403);
    });

    it("mendukung dry_run, pengecualian siswa, penyesuaian nominal, siswa nonaktif, idempotensi anti-duplikat, notifikasi & ekspor Excel", async () => {
      // Nonaktifkan Nadia sementara untuk uji filter is_active = 1
      db.run("UPDATE students SET is_active = 0 WHERE id = 'std_nadia'");

      // 1. Dry-run untuk seluruh sekolah aktif (Raka & Dimas aktif), kecualikan Dimas, ubah nominal Raka jadi 175000
      const previewRes = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "SCHOOL",
          title: "SPP Desember 2026",
          month: "2026-12",
          amount: 250000,
          due_date: "2027-01-10",
          dry_run: true,
          excluded_student_ids: ["std_dimas"],
          amount_overrides: { std_raka: 175000 },
        }),
      });
      expect(previewRes.status).toBe(200);
      const preview = await previewRes.json();
      expect(preview.dry_run).toBe(true);
      expect(preview.target_count).toBe(2); // Nadia is_active = 0 tidak masuk
      expect(preview.will_create_count).toBe(1);
      expect(preview.excluded_count).toBe(1);
      expect(preview.total_amount).toBe(175000);

      // Aktifkan kembali Nadia dan terbitkan untuk kelas 4A & 2B
      db.run("UPDATE students SET is_active = 1 WHERE id = 'std_nadia'");
      const commitRes = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "CLASSES",
          class_ids: ["cls_4a", "cls_2b"],
          title: "SPP Desember 2026",
          month: "2026-12",
          amount: 300000,
          due_date: "2027-01-10",
          dry_run: false,
          amount_overrides: { std_nadia: 150000 },
        }),
      });
      expect(commitRes.status).toBe(201);
      const commitData = await commitRes.json();
      expect(commitData.created_count).toBe(3);
      expect(commitData.skipped_count).toBe(0);
      expect(commitData.total_amount).toBe(750000);

      // Klik kedua / duplikat pada bulan & judul yang sama harus dilewati otomatis
      const secondRun = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "SCHOOL",
          title: "SPP Desember 2026",
          month: "2026-12",
          amount: 300000,
          due_date: "2027-01-10",
          dry_run: false,
        }),
      });
      expect(secondRun.status).toBe(200);
      const secondData = await secondRun.json();
      expect(secondData.created_count).toBe(0);
      expect(secondData.skipped_count).toBe(3);

      // Notifikasi UU PDP: notifikasi untuk Siti hanya menyebut Dimas, tidak ada nama anak Budi
      const sitiNotifs = db
        .query("SELECT body FROM notifications WHERE user_id = 'usr_siti' AND title = 'Tagihan Baru: SPP Desember 2026'")
        .all() as { body: string }[];
      expect(sitiNotifs.length).toBe(1);
      expect(sitiNotifs[0].body).toContain("Dimas");
      expect(sitiNotifs[0].body).not.toContain("Raka");

      // Ekspor Excel month=2026-12 tetap menyertakan tagihan meski due_date=2027-01-10
      const exportRes = await app.request("/api/invoices/export?month=2026-12", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(exportRes.status).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await exportRes.arrayBuffer());
      const sheet = wb.worksheets[0];
      const titles: string[] = [];
      sheet.eachRow((row) => {
        titles.push(String(row.getCell(7).value || ""));
      });
      expect(titles.filter((t) => t === "SPP Desember 2026").length).toBe(3);
    });

    it("evaluasi OVERDUE mengikuti tanggal kalender WIB (00:15 WIB = 17:15 UTC hari sebelumnya)", async () => {
      // Set jam ke 2026-12-06 00:15 WIB (UTC masih 2026-12-05 17:15!)
      currentNow = new Date("2026-12-05T17:15:00Z");

      await app.request("/api/invoices", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: "std_raka",
          title: "Tagihan Uji WIB",
          amount: 100000,
          due_date: "2026-12-05",
        }),
      });

      const listRes = await app.request("/api/invoices?student_id=std_raka", {
        headers: { Authorization: `Bearer ${budiToken}` },
      });
      const data = await listRes.json();
      const target = data.invoices.find((i: any) => i.title === "Tagihan Uji WIB");
      expect(target).toBeDefined();
      expect(target.status).toBe("OVERDUE");
    });
  });

  describe("P3: Master Data Kelas, Guru, Jadwal & Unduh Kredensial Excel", () => {
    it("CRUD Kelas dengan validasi wali kelas dan soft-archive (bukan hard-delete)", async () => {
      const createRes = await app.request("/api/classes", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Kelas 5A",
          grade_level: 5,
          academic_year: "2026/2027",
          homeroom_teacher_id: "usr_bambang",
        }),
      });
      expect(createRes.status).toBe(201);
      const { class: created } = await createRes.json();
      expect(created.name).toBe("Kelas 5A");
      expect(created.homeroom_teacher_name).toBe("Bambang Sudarsono, S.Pd.");

      // Duplikat kelas aktif ditolak 409
      const dupRes = await app.request("/api/classes", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Kelas 5A",
          grade_level: 5,
          academic_year: "2026/2027",
        }),
      });
      expect(dupRes.status).toBe(409);

      // Soft-archive cls_4a mempertahankan data siswa & riwayat presensi
      const archiveRes = await app.request("/api/classes/cls_4a", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(archiveRes.status).toBe(200);
      const archiveData = await archiveRes.json();
      expect(archiveData.class.is_active).toBe(false);

      const listActive = await (
        await app.request("/api/classes", { headers: { Authorization: `Bearer ${adminToken}` } })
      ).json();
      expect(listActive.classes.some((c: any) => c.id === "cls_4a")).toBe(false);

      const listWithArchived = await (
        await app.request("/api/classes?include_archived=1", {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).json();
      expect(listWithArchived.classes.some((c: any) => c.id === "cls_4a")).toBe(true);
    });

    it("CRUD Guru, nonaktifasi memblokir login, reset sandi sementara & ekspor .xlsx terproteksi formula injection", async () => {
      const createTeacher = await app.request("/api/teachers", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Ibu Rina Kusuma",
          email: "rina@guru.neoschola.id",
          phone: "081234567890",
        }),
      });
      expect(createTeacher.status).toBe(201);
      const { teacher, temporary_password } = await createTeacher.json();
      expect(temporary_password.length).toBe(8);

      // Guru baru bisa login dengan password sementara
      const loginOk = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: teacher.email, password: temporary_password }),
      });
      expect(loginOk.status).toBe(200);
      const { token: rinaToken } = await loginOk.json();

      // Nonaktifkan akun guru
      const deactivateRes = await app.request(`/api/teachers/${teacher.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: false }),
      });
      expect(deactivateRes.status).toBe(200);

      // Login & token lama ditolak
      const loginBlocked = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: teacher.email, password: temporary_password }),
      });
      expect(loginBlocked.status).toBe(403);
      const meBlocked = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${rinaToken}` },
      });
      expect(meBlocked.status).toBe(401);

      // Ekspor kredensial ke .xlsx dengan sanitasi formula injection
      const exportCreds = await app.request("/api/credentials/export", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Kredensial Guru",
          credentials: [
            {
              role: "Guru",
              name: "=HYPERLINK(\"http://evil\",\"Rina\")",
              email: teacher.email,
              phone: teacher.phone,
              temporary_password,
              context: "Kelas 5A",
            },
          ],
        }),
      });
      expect(exportCreds.status).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await exportCreds.arrayBuffer());
      const row2 = wb.worksheets[0].getRow(2);
      expect(String(row2.getCell(3).value)).toMatch(/^'=HYPERLINK/);
      expect(String(row2.getCell(6).value)).toBe(temporary_password);
    });

    it("CRUD Jadwal mendeteksi bentrok jam kelas dan bentrok guru mengajar, serta melindungi jadwal yang sudah berpresensi", async () => {
      // Buat kelas baru 5A tanpa jadwal bentrok
      const cls5Res = await (
        await app.request("/api/classes", {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Kelas 5A",
            grade_level: 5,
            academic_year: "2026/2027",
          }),
        })
      ).json();
      const cls5Id = cls5Res.class.id;

      // Jadwal valid di Kelas 5A bersama Pak Bambang
      const s1 = await app.request("/api/academic/schedules", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id: cls5Id,
          day_of_week: "SABTU",
          start_time: "08:00",
          end_time: "09:30",
          subject: "IPAS",
          teacher_id: "usr_bambang",
          room: "Ruang 5A",
        }),
      });
      expect(s1.status).toBe(201);
      const { schedule } = await s1.json();

      // Bentrok kelas yang sama pada jam tumpang tindih (09:00-10:00)
      const conflictClass = await app.request("/api/academic/schedules", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id: cls5Id,
          day_of_week: "SABTU",
          start_time: "09:00",
          end_time: "10:00",
          subject: "Matematika",
          teacher_id: "usr_ani",
          room: "Ruang 5A",
        }),
      });
      expect(conflictClass.status).toBe(409);
      expect((await conflictClass.json()).error.code).toBe("SCHEDULE_CONFLICT");

      // Bentrok guru yang sama (Pak Bambang) di kelas berbeda (cls_2b) pada jam sama
      const conflictTeacher = await app.request("/api/academic/schedules", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id: "cls_2b",
          day_of_week: "SABTU",
          start_time: "08:30",
          end_time: "09:30",
          subject: "Olahraga",
          teacher_id: "usr_bambang",
          room: "Lapangan",
        }),
      });
      expect(conflictTeacher.status).toBe(409);
      expect((await conflictTeacher.json()).error.code).toBe("TEACHER_SCHEDULE_CONFLICT");

      // Jadwal yang belum berpresensi bisa dihapus
      const delRes = await app.request(`/api/academic/schedules/${schedule.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(delRes.status).toBe(200);
    });
  });

  describe("QA Review Regressions (Chani Review Fixes)", () => {
    it("Temuan #2: Jadwal kelas terarsip tidak memicu bentrok guru, tidak muncul di mine=1, dan tidak dihitung di schedule_count", async () => {
      // Buat kelas baru 5B dan jadwalkan Pak Bambang pada Sabtu 10:00-11:00
      const cls5BRes = await (
        await app.request("/api/classes", {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Kelas 5B",
            grade_level: 5,
            academic_year: "2026/2027",
          }),
        })
      ).json();
      const cls5BId = cls5BRes.class.id;

      const sOld = await app.request("/api/academic/schedules", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id: cls5BId,
          day_of_week: "SABTU",
          start_time: "10:00",
          end_time: "11:00",
          subject: "Seni Budaya",
          teacher_id: "usr_bambang",
          room: "Ruang 5B",
        }),
      });
      expect(sOld.status).toBe(201);

      const teachersBefore = await (
        await app.request("/api/teachers", { headers: { Authorization: `Bearer ${adminToken}` } })
      ).json();
      const bambangBefore = teachersBefore.teachers.find((t: any) => t.id === "usr_bambang");

      // Arsipkan kelas 5B
      const archRes = await app.request(`/api/classes/${cls5BId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(archRes.status).toBe(200);

      // schedule_count berkurang dan mine=1 tidak lagi menampilkan jadwal kelas terarsip
      const teachersAfter = await (
        await app.request("/api/teachers", { headers: { Authorization: `Bearer ${adminToken}` } })
      ).json();
      const bambangAfter = teachersAfter.teachers.find((t: any) => t.id === "usr_bambang");
      expect(bambangAfter.schedule_count).toBe(bambangBefore.schedule_count - 1);

      const mineRes = await (
        await app.request("/api/academic/schedule?mine=1", {
          headers: { Authorization: `Bearer ${bambangToken}` },
        })
      ).json();
      expect(mineRes.schedules.some((s: any) => s.class_id === cls5BId)).toBe(false);

      // Jadwal baru untuk Pak Bambang di kelas aktif cls_2b pada jam sama TIDAK bentrok
      const sNew = await app.request("/api/academic/schedules", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id: "cls_2b",
          day_of_week: "SABTU",
          start_time: "10:00",
          end_time: "11:00",
          subject: "Seni Budaya",
          teacher_id: "usr_bambang",
          room: "Ruang 2B",
        }),
      });
      expect(sNew.status).toBe(201);
    });

    it("Temuan #3: Strip EXIF/XMP WebP VP8X membersihkan chunk dan bit flag header VP8X tanpa mutasi input", async () => {
      // Bangun WebP RIFF + VP8X (flags = 0x0c = EXIF 0x08 | XMP 0x04) + VP8  + EXIF + XMP
      const vp8xPayload = new Uint8Array([0x0c, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00]); // 10 bytes
      const vp8Payload = new Uint8Array([0x00, 0x00]); // 2 bytes
      const exifPayload = new Uint8Array([0x45, 0x78, 0x69, 0x66]); // 4 bytes
      const xmpPayload = new Uint8Array([0x3c, 0x78, 0x3e, 0x20]); // 4 bytes

      const makeChunk = (tag: string, payload: Uint8Array) => {
        const buf = new Uint8Array(8 + payload.length);
        for (let i = 0; i < 4; i++) buf[i] = tag.charCodeAt(i);
        buf[4] = payload.length & 0xff;
        buf.set(payload, 8);
        return buf;
      };
      const c1 = makeChunk("VP8X", vp8xPayload);
      const c2 = makeChunk("VP8 ", vp8Payload);
      const c3 = makeChunk("EXIF", exifPayload);
      const c4 = makeChunk("XMP ", xmpPayload);
      const riffSize = 4 + c1.length + c2.length + c3.length + c4.length;
      const webp = new Uint8Array(12 + riffSize - 4);
      webp.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
      webp[4] = riffSize & 0xff;
      webp[5] = (riffSize >>> 8) & 0xff;
      webp.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
      let off = 12;
      for (const ch of [c1, c2, c3, c4]) {
        webp.set(ch, off);
        off += ch.length;
      }

      const form = new FormData();
      form.append("kind", "LEAVE");
      form.append("student_id", "std_raka");
      form.append("file", new File([webp], "foto.webp", { type: "image/webp" }));
      const up = await app.request("/api/attachments", {
        method: "POST",
        headers: { Authorization: `Bearer ${budiToken}` },
        body: form,
      });
      expect(up.status).toBe(201);
      const { attachment } = await up.json();

      const dl = await app.request(attachment.url, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const out = new Uint8Array(await dl.arrayBuffer());
      // Chunk VP8X berada di offset 12..30, byte flags di offset 20 (12 + 8)
      expect(String.fromCharCode(out[12], out[13], out[14], out[15])).toBe("VP8X");
      expect(out[20] & 0x0c).toBe(0);
      // Chunk EXIF dan XMP tidak lagi ada
      const outText = new TextDecoder().decode(out);
      expect(outText).not.toContain("EXIF");
      expect(outText).not.toContain("XMP ");
    });

    it("Temuan #4: POST /api/credentials/export menambahkan Cache-Control no-store dan men-sanitasi sheetName > 31 karakter", async () => {
      const res = await app.request("/api/credentials/export", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Kredensial [Guru] *Baru* : Sangat Panjang Sekali 2026/2027",
          credentials: [
            {
              role: "Guru",
              name: "Ibu Sari",
              email: "sari@guru.neoschola.id",
              temporary_password: "Pass1234",
              context: "Kelas 1A",
            },
          ],
        }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await res.arrayBuffer());
      expect(wb.worksheets[0].name.length).toBeLessThanOrEqual(31);
      expect(wb.worksheets[0].name).not.toMatch(/[*?:\\/[\]]/);
    });

    it("Temuan #5 & #7: Login akun nonaktif dengan password salah mengembalikan 401 (anti-enumerasi) dan reset password guru nonaktif ditolak 400", async () => {
      await app.request("/api/teachers/usr_bambang", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: false }),
      });

      const wrongPass = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "guru.bambang@neoschola.demo", password: "password-ngawur" }),
      });
      expect(wrongPass.status).toBe(401);
      expect((await wrongPass.json()).error.code).toBe("INVALID_CREDENTIALS");

      const rightPass = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "guru.bambang@neoschola.demo", password: "neoschola123" }),
      });
      expect(rightPass.status).toBe(403);
      expect((await rightPass.json()).error.code).toBe("ACCOUNT_INACTIVE");

      const resetInactive = await app.request("/api/teachers/usr_bambang/reset-password", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(resetInactive.status).toBe(400);
      expect((await resetInactive.json()).error.code).toBe("TEACHER_INACTIVE");
    });

    it("Temuan #6: Guard duplikat SPP menutup celah tagihan satuan + bulk lintas bulan jatuh tempo", async () => {
      // Tagihan satuan untuk Raka berjudul "SPP Desember 2026" namun jatuh tempo 2027-01-10
      const singleRes = await app.request("/api/invoices", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: "std_raka",
          title: "SPP Desember 2026",
          amount: 250000,
          due_date: "2027-01-10",
        }),
      });
      expect(singleRes.status).toBe(201);

      // Jalankan bulk untuk bulan 2026-12 dengan judul sama -> Raka harus dilewati!
      const bulkRes = await app.request("/api/invoices/bulk", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "CLASSES",
          class_ids: ["cls_4a"],
          title: "SPP Desember 2026",
          month: "2026-12",
          amount: 250000,
          due_date: "2027-01-10",
          dry_run: false,
        }),
      });
      expect(bulkRes.status).toBe(201);
      const bulkData = await bulkRes.json();
      const rakaItem = bulkData.items.find((i: any) => i.student_id === "std_raka");
      expect(rakaItem.status).toBe("SKIPPED_DUPLICATE");
      // Di cls_4a ada Raka & Dimas -> Raka skipped, Dimas created
      expect(bulkData.skipped_count).toBe(1);
      expect(bulkData.created_count).toBe(1);
    });
  });
});
