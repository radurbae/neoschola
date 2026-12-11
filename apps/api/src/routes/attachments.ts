import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  AttachmentKindSchema,
  MAX_ATTACHMENT_BYTES,
  Role,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import {
  assertStudentAccess,
  requireAuth,
  requireRole,
} from "../middleware/auth";
import {
  detectMimeFromMagicBytes,
  extensionForAttachmentMime,
  readAttachmentFile,
  resolveUploadDir,
  sanitizeImageMetadata,
  saveAttachmentFile,
} from "../lib/attachments";

interface AttachmentRow {
  id: string;
  kind: "LEAVE" | "PAYMENT";
  student_id: string;
  uploaded_by: string;
  mime_type: string;
  byte_size: number;
  storage_key: string;
  created_at: string;
}

export function createAttachmentRoutes(
  db: Database,
  options: { uploadDir?: string } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const uploadDir = resolveUploadDir(db, options.uploadDir);

  // 1. POST /api/attachments (Multipart form-data: file, kind, student_id)
  router.post(
    "/",
    requireAuth(db),
    requireRole(Role.GUARDIAN, Role.ADMIN),
    async (c) => {
      const user = c.get("user");

      const contentLengthHeader = c.req.header("Content-Length");
      if (contentLengthHeader) {
        const declaredSize = Number(contentLengthHeader);
        // Beri kelonggaran overhead header multipart (~64 KB) sebelum tolak 413 lebih awal
        if (Number.isFinite(declaredSize) && declaredSize > MAX_ATTACHMENT_BYTES + 65_536) {
          return c.json(
            {
              error: {
                code: "PAYLOAD_TOO_LARGE",
                message: "api.common.fileTooLarge",
              },
            },
            413
          );
        }
      }

      let body: Record<string, unknown>;
      try {
        body = (await c.req.parseBody()) as Record<string, unknown>;
      } catch {
        return c.json(
          {
            error: {
              code: "BAD_REQUEST",
              message: "api.attachment.invalidMultipart",
            },
          },
          400
        );
      }

      const kindRaw = typeof body.kind === "string" ? body.kind.trim().toUpperCase() : "";
      const kindParsed = AttachmentKindSchema.safeParse(kindRaw);
      if (!kindParsed.success) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "api.attachment.invalidKind",
            },
          },
          400
        );
      }

      const studentId =
        typeof body.student_id === "string" ? body.student_id.trim() : "";
      if (!studentId) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "api.attachment.studentRequired",
            },
          },
          400
        );
      }

      const student = db
        .query("SELECT id FROM students WHERE id = ?")
        .get(studentId) as { id: string } | null;
      if (!student) {
        return c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "api.common.studentNotFound",
            },
          },
          404
        );
      }

      const access = assertStudentAccess(db, user, studentId);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN_STUDENT_ACCESS",
              message:
                access.reason ||
                "api.access.studentFiles",
            },
          },
          403
        );
      }

      const filePart = body.file;
      if (
        !filePart ||
        typeof filePart !== "object" ||
        typeof (filePart as Blob).arrayBuffer !== "function"
      ) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "api.attachment.fileRequired",
            },
          },
          400
        );
      }

      const blob = filePart as Blob;
      if (blob.size > MAX_ATTACHMENT_BYTES) {
        return c.json(
          {
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: "api.common.fileTooLarge",
            },
          },
          413
        );
      }

      const rawBytes = new Uint8Array(await blob.arrayBuffer());
      if (rawBytes.byteLength === 0) {
        return c.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "api.attachment.fileEmpty",
            },
          },
          400
        );
      }
      if (rawBytes.byteLength > MAX_ATTACHMENT_BYTES) {
        return c.json(
          {
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: "api.common.fileTooLarge",
            },
          },
          413
        );
      }

      // Validasi magic bytes di server (bukan hanya ekstensi/Content-Type)
      const detectedMime = detectMimeFromMagicBytes(rawBytes);
      if (!detectedMime) {
        return c.json(
          {
            error: {
              code: "UNSUPPORTED_MEDIA_TYPE",
              message:
                "Format berkas tidak valid. Hanya gambar JPG, PNG, WebP, atau dokumen PDF yang diizinkan.",
            },
          },
          400
        );
      }

      // Enforce per-guardian orphan & total storage quotas to prevent disk / export DoS
      if (user.role === Role.GUARDIAN) {
        const orphanCount = db
          .query(
            `SELECT COUNT(*) AS count
             FROM attachments a
             WHERE a.uploaded_by = ?
               AND NOT EXISTS (SELECT 1 FROM leave_requests lr WHERE lr.attachment_url = '/api/attachments/' || a.id)
               AND NOT EXISTS (SELECT 1 FROM invoices inv WHERE inv.payment_proof_url = '/api/attachments/' || a.id)`
          )
          .get(user.id) as { count: number };
        if (orphanCount.count >= 5) {
          return c.json(
            {
              error: {
                code: "ATTACHMENT_QUOTA_EXCEEDED",
                message:
                  "Terlalu banyak lampiran belum digunakan. Selesaikan pengiriman izin atau bukti bayar terlebih dahulu.",
              },
            },
            429
          );
        }

        const totalUsage = db
          .query(
            `SELECT COALESCE(SUM(byte_size), 0) AS total_bytes
             FROM attachments
             WHERE uploaded_by = ?`
          )
          .get(user.id) as { total_bytes: number };
        if (totalUsage.total_bytes + rawBytes.byteLength > 25 * 1024 * 1024) {
          return c.json(
            {
              error: {
                code: "ATTACHMENT_QUOTA_EXCEEDED",
                message: "api.attachment.quota",
              },
            },
            429
          );
        }
      }

      // Hapus metadata EXIF/GPS/XMP pada foto sebelum disimpan (UU PDP)
      const sanitizedBytes = sanitizeImageMetadata(rawBytes, detectedMime);

      const id = `att_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      const ext = extensionForAttachmentMime(detectedMime);
      const storageKey = `${id}.${ext}`;

      saveAttachmentFile(uploadDir, storageKey, sanitizedBytes);

      try {
        db.run(
          `INSERT INTO attachments (id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          [
            id,
            kindParsed.data,
            studentId,
            user.id,
            detectedMime,
            sanitizedBytes.byteLength,
            storageKey,
          ]
        );
      } catch (err) {
        // Bersihkan file apabila insert gagal
        const { deleteAttachmentFile } = await import("../lib/attachments");
        deleteAttachmentFile(uploadDir, storageKey);
        throw err;
      }

      const saved = db
        .query(
          `SELECT id, kind, student_id, mime_type, byte_size, created_at
           FROM attachments WHERE id = ?`
        )
        .get(id) as {
        id: string;
        kind: "LEAVE" | "PAYMENT";
        student_id: string;
        mime_type: string;
        byte_size: number;
        created_at: string;
      };

      return c.json(
        {
          attachment: {
            ...saved,
            url: `/api/attachments/${saved.id}`,
          },
        },
        201
      );
    }
  );

  // 2. GET /api/attachments/:id (Authenticated download/preview dengan RBAC ketat)
  router.get("/:id", requireAuth(db), (c) => {
    const user = c.get("user");
    const id = c.req.param("id") as string;

    const attachment = db
      .query(
        `SELECT id, kind, student_id, uploaded_by, mime_type, byte_size, storage_key, created_at
         FROM attachments
         WHERE id = ?`
      )
      .get(id) as AttachmentRow | null;

    if (!attachment) {
      return c.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "api.attachment.notFound",
          },
        },
        404
      );
    }

    if (user.role === Role.GUARDIAN) {
      const access = assertStudentAccess(db, user, attachment.student_id);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN_STUDENT_ACCESS",
              message:
                access.reason ||
                "api.access.otherStudentAttachment",
            },
          },
          403
        );
      }
    } else if (user.role === Role.TEACHER) {
      // Guru dilarang keras melihat bukti pembayaran SPP
      if (attachment.kind === "PAYMENT") {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message:
                "Guru tidak memiliki izin untuk mengakses lampiran bukti pembayaran SPP.",
            },
          },
          403
        );
      }
      const access = assertStudentAccess(db, user, attachment.student_id);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message:
                access.reason ||
                "api.access.homeroomAttachment",
            },
          },
          403
        );
      }
    }

    const bytes = readAttachmentFile(uploadDir, attachment.storage_key);
    if (!bytes) {
      return c.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "api.attachment.missing",
          },
        },
        404
      );
    }

    const ext = extensionForAttachmentMime(attachment.mime_type);
    const disposition =
      attachment.mime_type === "application/pdf" ? "attachment" : "inline";
    c.header("Content-Type", attachment.mime_type);
    c.header("Content-Disposition", `${disposition}; filename="${attachment.id}.${ext}"`);
    c.header("Cache-Control", "private, no-store");
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Content-Security-Policy", "sandbox; default-src 'none'");
    return c.body(new Uint8Array(bytes), 200);
  });

  return router;
}
