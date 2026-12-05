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
                message: "Ukuran berkas melebihi batas maksimal 5 MB.",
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
              message: "Format unggahan multipart/form-data tidak valid.",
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
              message: "Jenis lampiran wajib bernilai LEAVE atau PAYMENT.",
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
              message: "student_id wajib disertakan.",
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
              message: "Peserta didik tidak ditemukan.",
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
                "Anda tidak memiliki hak akses untuk mengunggah berkas siswa ini.",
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
              message: "Berkas lampiran (field 'file') wajib disertakan.",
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
              message: "Ukuran berkas melebihi batas maksimal 5 MB.",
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
              message: "Berkas lampiran kosong dan tidak dapat diproses.",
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
              message: "Ukuran berkas melebihi batas maksimal 5 MB.",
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
            message: "Lampiran tidak ditemukan.",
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
                "Anda tidak memiliki izin mengakses lampiran siswa lain.",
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
                "Anda hanya dapat mengakses lampiran izin siswa kelas binaan Anda.",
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
            message: "Berkas lampiran tidak tersedia di penyimpanan.",
          },
        },
        404
      );
    }

    const ext = extensionForAttachmentMime(attachment.mime_type);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": attachment.mime_type,
        "Content-Disposition": `inline; filename="${attachment.id}.${ext}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  return router;
}
