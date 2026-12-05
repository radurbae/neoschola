import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  Role,
  BulkInvoiceRequestSchema,
  type BulkInvoicePreviewItem,
  type BulkInvoiceResponse,
  CreateInvoiceRequestSchema,
  INTERNAL_ATTACHMENT_PATH_REGEX,
  SubmitPaymentRequestSchema,
  VerifyInvoiceRequestSchema,
  InvoiceStatus,
  InvoiceStatusSchema,
  NotificationType,
  formatRupiah,
  getWibTodayString,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole, assertStudentAccess } from "../middleware/auth";
import { createNotification, createNotifications } from "../lib/notify";
import { buildWorkbookBuffer, XLSX_CONTENT_TYPE } from "../lib/excel";
import { deleteAttachmentFile, resolveUploadDir } from "../lib/attachments";
import { recordAudit } from "../lib/audit";

const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const INDONESIAN_MONTH_MAP: Record<string, string> = {
  januari: "01",
  februari: "02",
  maret: "03",
  april: "04",
  mei: "05",
  juni: "06",
  juli: "07",
  agustus: "08",
  september: "09",
  oktober: "10",
  november: "11",
  desember: "12",
};

function inferBillingMonthFromTitle(title: string): string | null {
  const match = /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})\b/i.exec(
    title
  );
  if (!match) return null;
  const monthNum = INDONESIAN_MONTH_MAP[match[1].toLowerCase()];
  if (!monthNum) return null;
  return `${match[2]}-${monthNum}`;
}

function getWibYearMonth(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  return `${y}${m}`;
}

function syncOverdueInvoices(db: Database, now: Date): void {
  const todayWib = getWibTodayString(now);
  db.run(
    `UPDATE invoices
     SET status = 'OVERDUE'
     WHERE status = 'UNPAID' AND due_date < ?`,
    [todayWib]
  );
}

function formatPaidAtWibDate(paidAt: string | null): string {
  if (!paidAt) return "";
  const normalized = paidAt.includes("T")
    ? paidAt
    : `${paidAt.replace(" ", "T")}Z`;
  const parsedMs = Date.parse(normalized);
  if (Number.isNaN(parsedMs)) {
    return paidAt.slice(0, 10);
  }
  const wib = new Date(parsedMs + 7 * 3600_000);
  return wib.toISOString().slice(0, 10);
}

export function createInvoiceRoutes(
  db: Database,
  options: { now?: () => Date; uploadDir?: string } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = options.now ?? (() => new Date());
  const uploadDir = resolveUploadDir(db, options.uploadDir);

  // 1. GET /api/invoices
  router.get("/", requireAuth(db), (c) => {
    const user = c.get("user");

    // Isolasi ketat: Guru tidak diperkenankan mengakses informasi keuangan
    if (user.role === Role.TEACHER) {
      return c.json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Guru tidak memiliki izin untuk mengakses data tagihan dan keuangan.",
          },
        },
        403
      );
    }

    syncOverdueInvoices(db, getNow());

    const studentIdParam = c.req.query("student_id");
    const statusParam = c.req.query("status");

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (user.role === Role.GUARDIAN) {
      if (studentIdParam) {
        const access = assertStudentAccess(db, user, studentIdParam);
        if (!access.allowed) {
          return c.json(
            {
              error: {
                code: "FORBIDDEN_STUDENT_ACCESS",
                message:
                  access.reason ||
                  "Anda hanya dapat melihat tagihan anak asuh Anda sendiri.",
              },
            },
            403
          );
        }
        whereClauses.push("i.student_id = ?");
        params.push(studentIdParam);
      } else {
        whereClauses.push(
          "i.student_id IN (SELECT student_id FROM guardian_students WHERE guardian_id = ?)"
        );
        params.push(user.id);
      }
    } else if (user.role === Role.ADMIN) {
      if (studentIdParam) {
        whereClauses.push("i.student_id = ?");
        params.push(studentIdParam);
      }
    }

    if (statusParam) {
      whereClauses.push("i.status = ?");
      params.push(statusParam);
    }

    const whereSQL =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const sql = `
      SELECT
        i.id,
        i.student_id,
        s.full_name AS student_name,
        c.name AS class_name,
        i.title,
        i.description,
        i.amount,
        i.due_date,
        i.status,
        i.payment_method,
        i.payment_ref,
        i.proof_note,
        i.payment_proof_url,
        i.billing_month,
        i.receipt_no,
        i.paid_at,
        i.verified_by,
        i.verified_at,
        i.created_at
      FROM invoices i
      JOIN students s ON i.student_id = s.id
      JOIN classes c ON s.class_id = c.id
      ${whereSQL}
      ORDER BY i.created_at DESC
    `;

    const invoices = db.query(sql).all(...params);

    return c.json({ invoices });
  });

  // 1b. GET /api/invoices/export
  router.get(
    "/export",
    requireAuth(db),
    requireRole(Role.ADMIN),
    async (c) => {
      const monthParam = c.req.query("month")?.trim();
      const statusParam = c.req.query("status")?.trim();

      syncOverdueInvoices(db, getNow());

      if (monthParam && !MONTH_PARAM_REGEX.test(monthParam)) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Format parameter month wajib YYYY-MM (contoh: 2026-11).",
            },
          },
          400
        );
      }

      if (statusParam && !InvoiceStatusSchema.safeParse(statusParam).success) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Parameter status tagihan tidak valid.",
            },
          },
          400
        );
      }

      const whereClauses: string[] = [];
      const params: any[] = [];

      if (monthParam) {
        const prefix = `${monthParam}-%`;
        whereClauses.push(
          "(i.billing_month = ? OR i.due_date LIKE ? OR strftime('%Y-%m', datetime(i.paid_at, '+7 hours')) = ?)"
        );
        params.push(monthParam, prefix, monthParam);
      }

      if (statusParam) {
        whereClauses.push("i.status = ?");
        params.push(statusParam);
      }

      const whereSQL =
        whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

      const rows = db
        .query(
          `SELECT
            i.receipt_no,
            i.paid_at,
            i.due_date,
            s.nis,
            s.full_name AS student_name,
            c.name AS class_name,
            i.title,
            i.amount,
            i.status,
            i.payment_method,
            i.payment_ref,
            COALESCE(v.name, i.verified_by) AS verified_by_name
          FROM invoices i
          JOIN students s ON i.student_id = s.id
          JOIN classes c ON s.class_id = c.id
          LEFT JOIN users v ON i.verified_by = v.id
          ${whereSQL}
          ORDER BY i.due_date ASC, i.created_at DESC`
        )
        .all(...params) as {
        receipt_no: string | null;
        paid_at: string | null;
        due_date: string;
        nis: string;
        student_name: string;
        class_name: string;
        title: string;
        amount: number;
        status: string;
        payment_method: string | null;
        payment_ref: string | null;
        verified_by_name: string | null;
      }[];

      let totalAmount = 0;
      const exportRows = rows.map((r) => {
        const amount = Number(r.amount) || 0;
        totalAmount += amount;
        return {
          receipt_no: r.receipt_no ?? "",
          paid_at: formatPaidAtWibDate(r.paid_at),
          due_date: r.due_date,
          nis: r.nis,
          student_name: r.student_name,
          class_name: r.class_name,
          title: r.title,
          amount,
          status: r.status,
          payment_method: r.payment_method ?? "",
          payment_ref: r.payment_ref ?? "",
          verified_by_name: r.verified_by_name ?? "",
        };
      });

      const suffix = monthParam || "semua";
      const buffer = await buildWorkbookBuffer({
        sheetName: `Kas SPP ${suffix}`,
        columns: [
          { header: "No Kuitansi", key: "receipt_no", width: 18 },
          { header: "Tanggal Bayar", key: "paid_at", width: 14 },
          { header: "Jatuh Tempo", key: "due_date", width: 14 },
          { header: "NIS", key: "nis", width: 14 },
          { header: "Nama Siswa", key: "student_name", width: 24 },
          { header: "Kelas", key: "class_name", width: 12 },
          { header: "Judul Tagihan", key: "title", width: 26 },
          { header: "Nominal (Rp)", key: "amount", width: 16, numFmt: "#,##0" },
          { header: "Status", key: "status", width: 20 },
          { header: "Metode", key: "payment_method", width: 16 },
          { header: "Referensi", key: "payment_ref", width: 20 },
          { header: "Diverifikasi Oleh", key: "verified_by_name", width: 22 },
        ],
        rows: exportRows,
        summaryRow: {
          receipt_no: "TOTAL",
          paid_at: "",
          due_date: "",
          nis: "",
          student_name: "",
          class_name: "",
          title: `${exportRows.length} Tagihan`,
          amount: totalAmount,
          status: "",
          payment_method: "",
          payment_ref: "",
          verified_by_name: "",
        },
      });

      return c.body(buffer, 200, {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="buku-kas-spp-${suffix}.xlsx"`,
      });
    }
  );

  // 2. POST /api/invoices
  router.post("/", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Format JSON tidak valid.",
          },
        },
        400
      );
    }

    const parseResult = CreateInvoiceRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parseResult.error.errors[0]?.message ||
              "Data pembuatan tagihan tidak valid.",
          },
        },
        400
      );
    }

    const data = parseResult.data;

    const student = db
      .query("SELECT id, full_name FROM students WHERE id = ?")
      .get(data.student_id) as { id: string; full_name: string } | null;

    if (!student) {
      return c.json(
        {
          error: {
            code: "STUDENT_NOT_FOUND",
            message: "Peserta didik tidak ditemukan.",
          },
        },
        404
      );
    }

    const invoiceId = `inv_${crypto.randomUUID().slice(0, 12)}`;
    const resolvedBillingMonth =
      data.billing_month ??
      inferBillingMonthFromTitle(data.title) ??
      (/^\d{4}-(0[1-9]|1[0-2])/.test(data.due_date) ? data.due_date.slice(0, 7) : null);

    db.transaction(() => {
      db.run(
        `INSERT INTO invoices (id, student_id, title, description, amount, due_date, billing_month, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'UNPAID', datetime('now'))`,
        [
          invoiceId,
          data.student_id,
          data.title,
          data.description ?? null,
          data.amount,
          data.due_date,
          resolvedBillingMonth,
        ]
      );
      recordAudit(db, c.get("user").id, "INVOICE_CREATE", invoiceId);
    })();

    // Kirim notifikasi ke seluruh wali siswa tersebut
    const guardians = db
      .query(
        "SELECT guardian_id FROM guardian_students WHERE student_id = ?"
      )
      .all(data.student_id) as { guardian_id: string }[];

    if (guardians.length > 0) {
      createNotifications(
        db,
        guardians.map((g) => ({
          userId: g.guardian_id,
          title: `Tagihan Baru: ${data.title}`,
          body: `Tagihan ${data.title} sebesar ${formatRupiah(data.amount)} untuk ${student.full_name} telah diterbitkan. Batas pembayaran: ${data.due_date}.`,
          type: NotificationType.TAGIHAN,
          referenceId: invoiceId,
        }))
      );
    }

    const invoice = db
      .query(
        `SELECT
          i.id,
          i.student_id,
          s.full_name AS student_name,
          c.name AS class_name,
          i.title,
          i.description,
          i.amount,
          i.due_date,
          i.status,
          i.payment_method,
          i.payment_ref,
          i.proof_note,
          i.payment_proof_url,
          i.billing_month,
          i.receipt_no,
          i.paid_at,
          i.verified_by,
          i.verified_at,
          i.created_at
        FROM invoices i
        JOIN students s ON i.student_id = s.id
        JOIN classes c ON s.class_id = c.id
        WHERE i.id = ?`
      )
      .get(invoiceId);

    return c.json({ invoice }, 201);
  });

  // 2b. POST /api/invoices/bulk (P2: Penerbitan Tagihan SPP Massal per Kelas/Sekolah)
  router.post(
    "/bulk",
    requireAuth(db),
    requireRole(Role.ADMIN),
    async (c) => {

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Format JSON tidak valid.",
          },
        },
        400
      );
    }

    const parsed = BulkInvoiceRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.errors[0]?.message ||
              "Data tagihan massal tidak valid.",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const classIds = Array.from(new Set(data.class_ids ?? []));

    if (data.scope === "CLASSES") {
      const placeholders = classIds.map(() => "?").join(", ");
      const foundClasses = db
        .query(
          `SELECT id FROM classes WHERE id IN (${placeholders}) AND COALESCE(is_active, 1) = 1`
        )
        .all(...classIds) as { id: string }[];
      if (foundClasses.length !== classIds.length) {
        return c.json(
          {
            error: {
              code: "CLASS_NOT_FOUND",
              message: "Satu atau lebih kelas tujuan tidak ditemukan atau sudah diarsipkan.",
            },
          },
          404
        );
      }
    }

    const studentSql =
      data.scope === "SCHOOL"
        ? `SELECT s.id AS student_id, s.nis, s.full_name AS student_name, s.class_id, c.name AS class_name
           FROM students s
           JOIN classes c ON s.class_id = c.id
           WHERE s.is_active = 1 AND COALESCE(c.is_active, 1) = 1
           ORDER BY c.grade_level ASC, c.name ASC, s.full_name ASC`
        : `SELECT s.id AS student_id, s.nis, s.full_name AS student_name, s.class_id, c.name AS class_name
           FROM students s
           JOIN classes c ON s.class_id = c.id
           WHERE s.is_active = 1
             AND COALESCE(c.is_active, 1) = 1
             AND s.class_id IN (${classIds.map(() => "?").join(", ")})
           ORDER BY c.grade_level ASC, c.name ASC, s.full_name ASC`;

    const targetStudents = (
      data.scope === "SCHOOL"
        ? db.query(studentSql).all()
        : db.query(studentSql).all(...classIds)
    ) as {
      student_id: string;
      nis: string;
      student_name: string;
      class_id: string;
      class_name: string;
    }[];

    const existingRows = db
      .query(
        `SELECT student_id
         FROM invoices
         WHERE COALESCE(billing_month, substr(due_date, 1, 7)) = ?
           AND LOWER(TRIM(title)) = LOWER(TRIM(?))`
      )
      .all(data.month, data.title) as { student_id: string }[];
    const existingStudentIds = new Set(existingRows.map((r) => r.student_id));
    const excludedIds = new Set(data.excluded_student_ids ?? []);
    const overrides = data.amount_overrides ?? {};

    const items: BulkInvoicePreviewItem[] = [];
    let willCreateCount = 0;
    let skippedCount = 0;
    let excludedCount = 0;
    let totalAmount = 0;

    for (const student of targetStudents) {
      if (excludedIds.has(student.student_id)) {
        excludedCount += 1;
        items.push({
          ...student,
          amount: 0,
          status: "EXCLUDED",
          reason: "Dikecualikan dari daftar penagihan",
        });
        continue;
      }

      if (existingStudentIds.has(student.student_id)) {
        skippedCount += 1;
        items.push({
          ...student,
          amount: 0,
          status: "SKIPPED_DUPLICATE",
          reason: "Sudah memiliki tagihan pada periode dan judul yang sama",
        });
        continue;
      }

      const finalAmount = overrides[student.student_id] ?? data.amount;
      willCreateCount += 1;
      totalAmount += finalAmount;
      items.push({
        ...student,
        amount: finalAmount,
        status: "WILL_CREATE",
      });
    }

    if (data.dry_run) {
      const previewResponse: BulkInvoiceResponse = {
        dry_run: true,
        month: data.month,
        title: data.title,
        due_date: data.due_date,
        target_count: targetStudents.length,
        will_create_count: willCreateCount,
        created_count: 0,
        skipped_count: skippedCount,
        excluded_count: excludedCount,
        total_amount: totalAmount,
        items,
      };
      return c.json(previewResponse, 200);
    }

    const toCreate = items.filter((item) => item.status === "WILL_CREATE");
    const todayWib = getWibTodayString(getNow());
    const initialStatus = data.due_date < todayWib ? InvoiceStatus.OVERDUE : InvoiceStatus.UNPAID;

    let createdCount = 0;
    let finalTotalAmount = 0;

    const commitBulk = db.transaction(() => {
      const checkDuplicateStmt = db.prepare(
        `SELECT 1 FROM invoices
         WHERE student_id = ?
           AND COALESCE(billing_month, substr(due_date, 1, 7)) = ?
           AND LOWER(TRIM(title)) = LOWER(TRIM(?))
         LIMIT 1`
      );
      const insertInvoiceStmt = db.prepare(
        `INSERT INTO invoices (id, student_id, title, description, amount, due_date, billing_month, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      );
      const guardiansStmt = db.prepare(
        "SELECT guardian_id FROM guardian_students WHERE student_id = ?"
      );

      for (const item of toCreate) {
        // Double-check di dalam transaksi untuk mencegah duplikat akibat klik ganda paralel
        const dup = checkDuplicateStmt.get(item.student_id, data.month, data.title);
        if (dup) {
          item.status = "SKIPPED_DUPLICATE";
          item.amount = 0;
          item.reason = "Sudah memiliki tagihan pada periode dan judul yang sama";
          skippedCount += 1;
          willCreateCount -= 1;
          continue;
        }

        const invoiceId = `inv_${crypto.randomUUID().slice(0, 12)}`;
        insertInvoiceStmt.run(
          invoiceId,
          item.student_id,
          data.title,
          data.description ?? null,
          item.amount,
          data.due_date,
          data.month,
          initialStatus
        );
        recordAudit(db, c.get("user").id, "INVOICE_CREATE", invoiceId);
        createdCount += 1;
        finalTotalAmount += item.amount;

        const guardians = guardiansStmt.all(item.student_id) as {
          guardian_id: string;
        }[];
        for (const g of guardians) {
          createNotification(db, {
            userId: g.guardian_id,
            title: `Tagihan Baru: ${data.title}`,
            body: `Tagihan ${data.title} sebesar ${formatRupiah(item.amount)} untuk ${item.student_name} telah diterbitkan. Batas pembayaran: ${data.due_date}.`,
            type: NotificationType.TAGIHAN,
            referenceId: invoiceId,
          });
        }
      }
    });

    commitBulk();

    const response: BulkInvoiceResponse = {
      dry_run: false,
      month: data.month,
      title: data.title,
      due_date: data.due_date,
      target_count: targetStudents.length,
      will_create_count: willCreateCount,
      created_count: createdCount,
      skipped_count: skippedCount,
      excluded_count: excludedCount,
      total_amount: finalTotalAmount,
      items,
    };

    return c.json(response, createdCount > 0 ? 201 : 200);
    }
  );

  // 3. POST /api/invoices/:id/submit-payment
  router.post(
    "/:id/submit-payment",
    requireAuth(db),
    requireRole(Role.GUARDIAN),
    async (c) => {
      const user = c.get("user");
      const id = c.req.param("id") as string;

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json(
          {
            error: {
              code: "BAD_REQUEST",
              message: "Format JSON tidak valid.",
            },
          },
          400
        );
      }

      const parseResult = SubmitPaymentRequestSchema.safeParse(body);
      if (!parseResult.success) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message:
                parseResult.error.errors[0]?.message ||
                "Bukti atau referensi pembayaran wajib diisi.",
            },
          },
          400
        );
      }

      const invoice = db
        .query("SELECT * FROM invoices WHERE id = ?")
        .get(id) as any;

      if (!invoice) {
        return c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Tagihan tidak ditemukan.",
            },
          },
          404
        );
      }

      // Cek apakah siswa milik wali ini
      const access = assertStudentAccess(db, user, invoice.student_id);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN_STUDENT_ACCESS",
              message:
                access.reason ||
                "Anda hanya diperkenankan membayar tagihan anak asuh Anda sendiri.",
            },
          },
          403
        );
      }

      if (invoice.status === InvoiceStatus.PAID) {
        return c.json(
          {
            error: {
              code: "ALREADY_PAID",
              message: "Tagihan ini telah berstatus lunas.",
            },
          },
          400
        );
      }

      const data = parseResult.data;
      const trimmedProofUrl = data.payment_proof_url?.trim() || null;

      if (trimmedProofUrl && INTERNAL_ATTACHMENT_PATH_REGEX.test(trimmedProofUrl)) {
        const attId = trimmedProofUrl.split("/").pop()!;
        const attRow = db
          .query("SELECT id, kind, student_id FROM attachments WHERE id = ?")
          .get(attId) as { id: string; kind: string; student_id: string } | null;
        if (!attRow || attRow.kind !== "PAYMENT" || attRow.student_id !== invoice.student_id) {
          return c.json(
            {
              error: {
                code: "INVALID_ATTACHMENT",
                message: "Lampiran bukti pembayaran tidak valid atau bukan milik siswa terkait.",
              },
            },
            400
          );
        }
      }

      const previousProofUrl =
        typeof invoice.payment_proof_url === "string"
          ? invoice.payment_proof_url.trim()
          : null;

      db.transaction(() => {
        db.run(
          `UPDATE invoices
           SET status = 'WAITING_VERIFICATION',
               payment_method = ?,
               payment_ref = ?,
               proof_note = ?,
               payment_proof_url = ?,
               paid_at = datetime('now')
           WHERE id = ?`,
          [
            data.payment_method ?? null,
            data.payment_ref ?? null,
            data.proof_note ?? null,
            trimmedProofUrl,
            id,
          ]
        );
        recordAudit(db, user.id, "PAYMENT_PROOF_SUBMITTED", id);
      })();

      // Bersihkan lampiran lama apabila diganti (mis. unggah ulang setelah REJECTED)
      if (
        previousProofUrl &&
        previousProofUrl !== trimmedProofUrl &&
        INTERNAL_ATTACHMENT_PATH_REGEX.test(previousProofUrl)
      ) {
        const oldAttId = previousProofUrl.split("/").pop()!;
        const stillReferenced = db
          .query("SELECT 1 FROM invoices WHERE payment_proof_url = ? LIMIT 1")
          .get(previousProofUrl);
        if (!stillReferenced) {
          const oldAtt = db
            .query("SELECT storage_key FROM attachments WHERE id = ?")
            .get(oldAttId) as { storage_key: string } | null;
          if (oldAtt) {
            db.run("DELETE FROM attachments WHERE id = ?", [oldAttId]);
            deleteAttachmentFile(uploadDir, oldAtt.storage_key);
          }
        }
      }

      // Notifikasi ke seluruh ADMIN
      const admins = db
        .query("SELECT id FROM users WHERE role = 'ADMIN'")
        .all() as { id: string }[];

      if (admins.length > 0) {
        createNotifications(
          db,
          admins.map((adm) => ({
            userId: adm.id,
            title: `Konfirmasi Pembayaran: ${invoice.title}`,
            body: `${user.name} telah mengirimkan konfirmasi pembayaran untuk tagihan ${invoice.title}.`,
            type: NotificationType.TAGIHAN,
            referenceId: invoice.id,
          }))
        );
      }

      const updated = db
        .query(
          `SELECT
            i.id,
            i.student_id,
            s.full_name AS student_name,
            c.name AS class_name,
            i.title,
            i.description,
            i.amount,
            i.due_date,
            i.status,
            i.payment_method,
            i.payment_ref,
            i.proof_note,
            i.payment_proof_url,
            i.receipt_no,
            i.paid_at,
            i.verified_by,
            i.verified_at,
            i.created_at
          FROM invoices i
          JOIN students s ON i.student_id = s.id
          JOIN classes c ON s.class_id = c.id
          WHERE i.id = ?`
        )
        .get(id);

      return c.json({ invoice: updated });
    }
  );

  // 4. PATCH /api/invoices/:id/verify
  router.patch(
    "/:id/verify",
    requireAuth(db),
    requireRole(Role.ADMIN),
    async (c) => {
      const user = c.get("user");
      const id = c.req.param("id") as string;

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json(
          {
            error: {
              code: "BAD_REQUEST",
              message: "Format JSON tidak valid.",
            },
          },
          400
        );
      }

      const parseResult = VerifyInvoiceRequestSchema.safeParse(body);
      if (!parseResult.success) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message:
                parseResult.error.errors[0]?.message ||
                "Data verifikasi tagihan tidak valid.",
            },
          },
          400
        );
      }

      const invoice = db
        .query("SELECT * FROM invoices WHERE id = ?")
        .get(id) as any;

      if (!invoice) {
        return c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Tagihan tidak ditemukan.",
            },
          },
          404
        );
      }

      const data = parseResult.data;

      if (invoice.status === InvoiceStatus.PAID) {
        return c.json(
          {
            error: {
              code: "ALREADY_PAID",
              message:
                "Tagihan sudah berstatus lunas (PAID) dan tidak dapat diverifikasi ulang.",
            },
          },
          409
        );
      }

      if (invoice.status !== InvoiceStatus.WAITING_VERIFICATION) {
        return c.json(
          {
            error: {
              code: "INVALID_STATUS_TRANSITION",
              message:
                "Tagihan hanya dapat diverifikasi atau ditolak setelah ada konfirmasi pembayaran (WAITING_VERIFICATION).",
            },
          },
          409
        );
      }

      if (
        data.status === "PAID" &&
        !invoice.payment_proof_url &&
        !invoice.payment_ref &&
        !invoice.proof_note
      ) {
        return c.json(
          {
            error: {
              code: "MISSING_PAYMENT_PROOF",
              message:
                "Tagihan belum memiliki bukti atau referensi pembayaran dari wali murid.",
            },
          },
          409
        );
      }

      const guardians = db
        .query(
          "SELECT guardian_id FROM guardian_students WHERE student_id = ?"
        )
        .all(invoice.student_id) as { guardian_id: string }[];

      if (data.status === "PAID") {
        let receiptNo: string;
        try {
          receiptNo = db.transaction(() => {
            const ym = getWibYearMonth(getNow());
            const prefix = `KW-${ym}-`;
            const maxRow = db
              .query(
                `SELECT MAX(CAST(SUBSTR(receipt_no, ?) AS INTEGER)) AS max_seq
                 FROM invoices
                 WHERE receipt_no LIKE ?`
              )
              .get(prefix.length + 1, `${prefix}%`) as {
              max_seq: number | null;
            } | null;

            const nextSeq = (maxRow?.max_seq ?? 0) + 1;
            const candidateReceiptNo = `${prefix}${String(nextSeq).padStart(4, "0")}`;

            const updateRes = db.run(
              `UPDATE invoices
               SET status = 'PAID',
                   receipt_no = ?,
                   verified_by = ?,
                   verified_at = datetime('now')
               WHERE id = ? AND status = 'WAITING_VERIFICATION'`,
              [candidateReceiptNo, user.id, id]
            );
            if (updateRes.changes === 0) {
              throw new Error("CONFLICT_INVOICE_STATUS");
            }
            recordAudit(db, user.id, "INVOICE_PAID", id);
            return candidateReceiptNo;
          })();
        } catch (err: any) {
          if (err?.message === "CONFLICT_INVOICE_STATUS") {
            return c.json(
              {
                error: {
                  code: "INVALID_STATUS_TRANSITION",
                  message: "Status tagihan telah berubah dan tidak dapat diverifikasi ulang.",
                },
              },
              409
            );
          }
          throw err;
        }

        if (guardians.length > 0) {
          createNotifications(
            db,
            guardians.map((g) => ({
              userId: g.guardian_id,
              title: `Pembayaran Terverifikasi: ${invoice.title}`,
              body: `Pembayaran tagihan Anda telah diverifikasi dengan nomor kuitansi ${receiptNo}.${data.notes ? ` Catatan: ${data.notes}` : ""}`,
              type: NotificationType.TAGIHAN,
              referenceId: invoice.id,
            }))
          );
        }
      } else {
        // REJECTED
        const rejectRes = db.transaction(() => {
          const result = db.run(
            `UPDATE invoices
             SET status = 'REJECTED',
                 verified_by = ?,
                 verified_at = datetime('now')
             WHERE id = ? AND status = 'WAITING_VERIFICATION'`,
            [user.id, id]
          );
          if (result.changes) recordAudit(db, user.id, "INVOICE_REJECTED", id);
          return result;
        })();
        if (rejectRes.changes === 0) {
          return c.json(
            {
              error: {
                code: "INVALID_STATUS_TRANSITION",
                message: "Status tagihan telah berubah dan tidak dapat ditolak.",
              },
            },
            409
          );
        }

        if (guardians.length > 0) {
          createNotifications(
            db,
            guardians.map((g) => ({
              userId: g.guardian_id,
              title: `Pembayaran Ditolak: ${invoice.title}`,
              body: `Bukti konfirmasi pembayaran untuk ${invoice.title} ditolak.${data.notes ? ` Catatan: ${data.notes}` : " Mohon unggah ulang bukti yang valid."}`,
              type: NotificationType.TAGIHAN,
              referenceId: invoice.id,
            }))
          );
        }
      }

      const updated = db
        .query(
          `SELECT
            i.id,
            i.student_id,
            s.full_name AS student_name,
            c.name AS class_name,
            i.title,
            i.description,
            i.amount,
            i.due_date,
            i.status,
            i.payment_method,
            i.payment_ref,
            i.proof_note,
            i.payment_proof_url,
            i.receipt_no,
            i.paid_at,
            i.verified_by,
            i.verified_at,
            i.created_at
          FROM invoices i
          JOIN students s ON i.student_id = s.id
          JOIN classes c ON s.class_id = c.id
          WHERE i.id = ?`
        )
        .get(id);

      return c.json({ invoice: updated });
    }
  );

  return router;
}
