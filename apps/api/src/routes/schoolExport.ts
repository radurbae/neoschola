import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { Role } from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole } from "../middleware/auth";
import { extensionForAttachmentMime, readAttachmentFileBounded, resolveUploadDir } from "../lib/attachments";
import { sanitizeExcelCell } from "../lib/excel";
import { recordAudit } from "../lib/audit";

// Explicit allowlist prevents credentials and internal storage paths from entering exports.
const TABLES: Record<string, string> = {
  school_settings: "id school_name school_subtitle bank_name bank_account_no bank_account_holder receipt_footer_note is_demo_mode updated_at",
  users: "id email name role phone avatar_url created_at updated_at is_active",
  classes: "id name grade_level academic_year homeroom_teacher_id created_at is_active",
  students: "id nis nisn full_name nickname class_id gender birth_date is_active created_at",
  guardian_students: "id guardian_id student_id relationship is_primary created_at",
  attendances: "id student_id class_id date status check_in_time check_out_time notes recorded_by created_at",
  leave_requests: "id student_id guardian_id leave_type start_date end_date reason attachment_url status reviewed_by reviewed_at review_notes created_at",
  schedules: "id class_id day_of_week start_time end_time subject teacher_id teacher_name room created_at",
  session_attendances: "id schedule_id student_id class_id date status notes recorded_by created_at",
  assignments: "id class_id title description subject due_date assigned_by created_at",
  grade_notes: "id student_id subject assessment_type assessment_title semester academic_year score notes teacher_id created_at",
  announcements: "id title content category target_role class_id is_pinned created_by created_at",
  announcement_reads: "id announcement_id user_id read_at",
  message_threads: "id student_id guardian_id teacher_id subject last_message_at created_at",
  messages: "id thread_id sender_id content is_read created_at",
  invoices: "id student_id title description amount due_date status payment_method payment_ref proof_note payment_proof_url receipt_no paid_at verified_by verified_at created_at billing_month",
  notifications: "id user_id title body type reference_id is_read created_at",
  attachments: "id kind student_id uploaded_by mime_type byte_size created_at",
  audit_logs: "id actor_id action target_id created_at",
};

type CellValue = string | number | boolean | null;
type AttachmentFile = { id: string; mime_type: string; storage_key: string };

function wibTimestamp(value: CellValue): CellValue {
  if (typeof value !== "string") return value;
  const normalized = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value) ? `${value.replace(" ", "T")}Z` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Date(date.getTime() + 7 * 3600000).toISOString().replace("Z", "+07:00");
}

const MAX_ROWS = 10000;
const MAX_DATA_BYTES = 8 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 16 * 1024 * 1024;
let exportInProgress = false;

export function createSchoolExportRoutes(db: Database, options: { uploadDir?: string; now?: () => Date } = {}) {
  const router = new Hono<AppEnv>();
  router.get("/export", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    if (exportInProgress) return c.json({ error: { code: "EXPORT_BUSY", message: "api.export.inProgress" } }, 429);
    exportInProgress = true;
    try {
      const result = db.transaction(() => {
        let totalRows = 0, totalBytes = 0;
        for (const [name, fields] of Object.entries(TABLES)) {
          const size = fields.split(" ").map((field) => `coalesce(length(cast(${field} as blob)), 0)`).join(" + ");
          const stats = db.query(`SELECT count(*) AS rows, coalesce(sum(${size}), 0) AS bytes FROM ${name}`).get() as { rows: number; bytes: number };
          totalRows += stats.rows;
          totalBytes += stats.bytes;
          if (totalRows > MAX_ROWS || totalBytes > MAX_DATA_BYTES) return null;
        }
        return {
          snapshots: Object.entries(TABLES).map(([name, fields]) => {
            const columns = fields.split(" ");
            const rows = db.query(`SELECT ${columns.join(", ")} FROM ${name}`).all() as Record<string, CellValue>[];
            return { name, columns, rows };
          }),
          attachments: db
            .query(
              `SELECT a.id, a.mime_type, a.storage_key
               FROM attachments a
               WHERE EXISTS (SELECT 1 FROM leave_requests lr WHERE lr.attachment_url = '/api/attachments/' || a.id)
                  OR EXISTS (SELECT 1 FROM invoices inv WHERE inv.payment_proof_url = '/api/attachments/' || a.id)`
            )
            .all() as AttachmentFile[],
        };
      })();
      if (!result) return c.json({ error: { code: "EXPORT_TOO_LARGE", message: "api.export.tooLarge" } }, 413);
      const { snapshots, attachments } = result;
      const zip = new JSZip();
      let attachmentBytes = 0;
      for (const attachment of attachments) {
        if (!/^att_[A-Za-z0-9_-]+$/.test(attachment.id)) {
          return c.json({ error: { code: "EXPORT_ATTACHMENT_INVALID", message: "api.export.invalidAttachment" } }, 500);
        }
        let bytes: Uint8Array | null;
        try {
          bytes = readAttachmentFileBounded(resolveUploadDir(db, options.uploadDir), attachment.storage_key, MAX_ATTACHMENT_BYTES - attachmentBytes);
        } catch (error) {
          if (error instanceof Error && error.message === "EXPORT_TOO_LARGE") return c.json({ error: { code: "EXPORT_TOO_LARGE", message: "api.export.attachmentTooLarge" } }, 413);
          bytes = null;
        }
        attachmentBytes += bytes?.length ?? 0;
        if (!bytes) {
          return c.json({ error: { code: "EXPORT_ATTACHMENT_MISSING", message: "api.export.missingAttachment" } }, 500);
        }
        zip.file(`attachments/${attachment.id}.${extensionForAttachmentMime(attachment.mime_type)}`, bytes);
      }
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "NeoSchola";
      for (const { name, columns, rows } of snapshots) {
        if (rows.length > 1048575) return c.json({ error: { code: "EXPORT_TOO_LARGE", message: "api.export.sheetFull" } }, 500);
        const sheet = workbook.addWorksheet(name);
        sheet.addRow(columns);
        for (const row of rows) {
          const values = columns.map((column) => {
            const cell = sanitizeExcelCell(
              column.endsWith("_at") ? wibTimestamp(row[column]) : row[column]
            );
            if (typeof cell === "string" && cell.length > 32767) {
              return `${cell.slice(0, 32750)}...[truncated]`;
            }
            return cell;
          });
          sheet.addRow(values);
        }
      }
      zip.file("school-data.xlsx", await workbook.xlsx.writeBuffer() as ArrayBuffer);
      zip.file("README.txt", "School operational data. Timestamps are Asia/Jakarta (WIB, UTC+07:00). Attachment filenames use the attachment ID. Password hashes, salts and internal storage paths are excluded. Protect this archive as confidential personal data.\n");
      const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
      const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(options.now?.() ?? new Date());
      recordAudit(db, c.get("user").id, "SCHOOL_DATA_EXPORT", "default");
      c.header("Content-Type", "application/zip");
      c.header("Content-Disposition", `attachment; filename="neoschola-data-${date}.zip"`);
      c.header("Cache-Control", "private, no-store");
      return c.body(new Uint8Array(bytes));
    } finally { exportInProgress = false; }
  });
  return router;
}
