import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  Role,
  CreateInvoiceRequestSchema,
  SubmitPaymentRequestSchema,
  VerifyInvoiceRequestSchema,
  InvoiceStatus,
  InvoiceStatusSchema,
  NotificationType,
  formatRupiah,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole, assertStudentAccess } from "../middleware/auth";
import { createNotifications } from "../lib/notify";
import { buildWorkbookBuffer, XLSX_CONTENT_TYPE } from "../lib/excel";

const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function getWibYearMonth(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  return `${y}${m}`;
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
  options: { now?: () => Date } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = options.now ?? (() => new Date());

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
          "(i.due_date LIKE ? OR strftime('%Y-%m', datetime(i.paid_at, '+7 hours')) = ?)"
        );
        params.push(prefix, monthParam);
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
    db.run(
      `INSERT INTO invoices (id, student_id, title, description, amount, due_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'UNPAID', datetime('now'))`,
      [
        invoiceId,
        data.student_id,
        data.title,
        data.description ?? null,
        data.amount,
        data.due_date,
      ]
    );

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
          data.payment_proof_url ?? null,
          id,
        ]
      );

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
        const rejectRes = db.run(
          `UPDATE invoices
           SET status = 'REJECTED',
               verified_by = ?,
               verified_at = datetime('now')
           WHERE id = ? AND status = 'WAITING_VERIFICATION'`,
          [user.id, id]
        );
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
