import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  CreateClassRequestSchema,
  CreateTeacherRequestSchema,
  CredentialExportRequestSchema,
  ImportStudentsRequestSchema,
  Role,
  UpdateClassRequestSchema,
  UpdateTeacherRequestSchema,
  ValidationCode,
  getWibTodayString,
  type GenericImportPreviewRow,
  type GenericImportResponse,
  type ImportAccountCredential,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole } from "../middleware/auth";
import { generateReadablePassword, hashPassword } from "../lib/auth";
import { revokeAllUserSessions, syncUserToBetterAuth } from "../lib/betterAuth";
import {
  buildGuardianImportTemplateBuffer,
  buildTeacherImportTemplateBuffer,
  buildWorkbookBuffer,
  parseGuardianImportXlsx,
  parseTeacherImportXlsx,
  XLSX_CONTENT_TYPE,
} from "../lib/excel";
import { recordAudit } from "../lib/audit";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function decodeBase64Xlsx(fileBase64: string): Uint8Array | null {
  try {
    const cleaned = fileBase64.replace(/^data:[^;]+;base64,/, "").trim();
    const buf = Buffer.from(cleaned, "base64");
    if (buf.length === 0 || buf.length > MAX_IMPORT_BYTES) return null;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function xlsxAttachmentHeaders(filename: string): Record<string, string> {
  return {
    "Content-Type": XLSX_CONTENT_TYPE,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

function mapClassRow(row: any) {
  return {
    id: row.id,
    name: row.name,
    grade_level: row.grade_level,
    academic_year: row.academic_year,
    homeroom_teacher_id: row.homeroom_teacher_id ?? null,
    homeroom_teacher_name: row.homeroom_teacher_name ?? null,
    student_count: Number(row.student_count ?? 0),
    is_active: Boolean(row.is_active ?? 1),
    created_at: row.created_at,
  };
}

function fetchClassById(db: Database, id: string) {
  const row = db
    .query(
      `SELECT c.id, c.name, c.grade_level, c.academic_year, c.homeroom_teacher_id,
              ht.name AS homeroom_teacher_name,
              COALESCE(c.is_active, 1) AS is_active,
              c.created_at,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.is_active = 1) AS student_count
       FROM classes c
       LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
       WHERE c.id = ?`
    )
    .get(id);
  return row ? mapClassRow(row) : null;
}

function fetchTeacherById(db: Database, id: string) {
  const row = db
    .query(
      `SELECT u.id, u.email, u.name, u.phone, COALESCE(u.is_active, 1) AS is_active, u.created_at
       FROM users u
       WHERE u.id = ? AND u.role = 'TEACHER'`
    )
    .get(id) as {
    id: string;
    email: string;
    name: string;
    phone: string | null;
    is_active: number;
    created_at: string;
  } | null;

  if (!row) return null;

  const homeroomRows = db
    .query(
      `SELECT name FROM classes
       WHERE homeroom_teacher_id = ? AND COALESCE(is_active, 1) = 1
       ORDER BY grade_level ASC, name ASC`
    )
    .all(id) as { name: string }[];

  const schedCountRow = db
    .query(
      `SELECT COUNT(*) AS cnt
       FROM schedules s
       JOIN classes c ON s.class_id = c.id
       WHERE s.teacher_id = ? AND COALESCE(c.is_active, 1) = 1`
    )
    .get(id) as { cnt: number };

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone ?? null,
    is_active: Boolean(row.is_active),
    homeroom_classes: homeroomRows.map((c) => c.name),
    schedule_count: Number(schedCountRow?.cnt ?? 0),
    created_at: row.created_at,
  };
}

export function createClassRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // GET /api/classes (ADMIN & TEACHER)
  router.get("/", requireAuth(db), requireRole(Role.ADMIN, Role.TEACHER), (c) => {
    const user = c.get("user");
    const includeArchived =
      user.role === Role.ADMIN && c.req.query("include_archived") === "1";

    const where = includeArchived ? "" : "WHERE COALESCE(c.is_active, 1) = 1";
    const rows = db
      .query(
        `SELECT c.id, c.name, c.grade_level, c.academic_year, c.homeroom_teacher_id,
                ht.name AS homeroom_teacher_name,
                COALESCE(c.is_active, 1) AS is_active,
                c.created_at,
                (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.is_active = 1) AS student_count
         FROM classes c
         LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
         ${where}
         ORDER BY is_active DESC, c.grade_level ASC, c.name ASC`
      )
      .all();

    return c.json({ classes: rows.map(mapClassRow) });
  });

  // POST /api/classes (ADMIN only)
  router.post("/", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CreateClassRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.master.classInvalid",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const duplicate = db
      .query(
        `SELECT id FROM classes
         WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
           AND LOWER(TRIM(academic_year)) = LOWER(TRIM(?))
           AND COALESCE(is_active, 1) = 1
         LIMIT 1`
      )
      .get(data.name, data.academic_year);

    if (duplicate) {
      return c.json(
        {
          error: {
            code: "CLASS_ALREADY_EXISTS",
            message: "api.master.classExists",
            params: { name: data.name, year: data.academic_year },
          },
        },
        409
      );
    }

    if (data.homeroom_teacher_id) {
      const teacher = db
        .query(
          `SELECT id FROM users
           WHERE id = ? AND role = 'TEACHER' AND COALESCE(is_active, 1) = 1`
        )
        .get(data.homeroom_teacher_id);
      if (!teacher) {
        return c.json(
          {
            error: {
              code: "INVALID_TEACHER",
              message: "api.master.homeroomInvalid",
            },
          },
          400
        );
      }
    }

    const id = `cls_${crypto.randomUUID().slice(0, 10)}`;
    db.transaction(() => {
      db.run(
        `INSERT INTO classes (id, name, grade_level, academic_year, homeroom_teacher_id, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, datetime('now'))`,
        [
          id,
          data.name,
          data.grade_level,
          data.academic_year,
          data.homeroom_teacher_id ?? null,
        ]
      );
      recordAudit(db, c.get("user").id, "CLASS_CREATE", id);
    })();

    return c.json({ class: fetchClassById(db, id) }, 201);
  });

  // PATCH /api/classes/:id (ADMIN only)
  router.patch("/:id", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const id = c.req.param("id") as string;
    const existing = fetchClassById(db, id);
    if (!existing) {
      return c.json(
        { error: { code: "CLASS_NOT_FOUND", message: "api.master.classNotFound" } },
        404
      );
    }

    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdateClassRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.master.classUpdateInvalid",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const nextName = data.name ?? existing.name;
    const nextGrade = data.grade_level ?? existing.grade_level;
    const nextYear = data.academic_year ?? existing.academic_year;
    const nextHomeroom =
      data.homeroom_teacher_id !== undefined
        ? data.homeroom_teacher_id
        : existing.homeroom_teacher_id;
    const nextActive = data.is_active !== undefined ? data.is_active : existing.is_active;

    if (nextActive) {
      const dup = db
        .query(
          `SELECT id FROM classes
           WHERE id != ?
             AND LOWER(TRIM(name)) = LOWER(TRIM(?))
             AND LOWER(TRIM(academic_year)) = LOWER(TRIM(?))
             AND COALESCE(is_active, 1) = 1
           LIMIT 1`
        )
        .get(id, nextName, nextYear);
      if (dup) {
        return c.json(
          {
            error: {
              code: "CLASS_ALREADY_EXISTS",
              message: "api.master.classExists",
              params: { name: nextName, year: nextYear },
            },
          },
          409
        );
      }
    }

    if (nextHomeroom) {
      const teacher = db
        .query(
          `SELECT id FROM users
           WHERE id = ? AND role = 'TEACHER' AND COALESCE(is_active, 1) = 1`
        )
        .get(nextHomeroom);
      if (!teacher) {
        return c.json(
          {
            error: {
              code: "INVALID_TEACHER",
              message: "api.master.homeroomInvalid",
            },
          },
          400
        );
      }
    }

    db.transaction(() => {
      db.run(
        `UPDATE classes
         SET name = ?, grade_level = ?, academic_year = ?, homeroom_teacher_id = ?, is_active = ?
         WHERE id = ?`,
        [nextName, nextGrade, nextYear, nextHomeroom ?? null, nextActive ? 1 : 0, id]
      );
      recordAudit(db, c.get("user").id, "CLASS_UPDATE", id);
    })();

    return c.json({ class: fetchClassById(db, id) });
  });

  // DELETE /api/classes/:id -> Soft-archive (never hard-delete classes with history)
  router.delete("/:id", requireAuth(db), requireRole(Role.ADMIN), (c) => {
    const id = c.req.param("id") as string;
    const existing = fetchClassById(db, id);
    if (!existing) {
      return c.json(
        { error: { code: "CLASS_NOT_FOUND", message: "api.master.classNotFound" } },
        404
      );
    }

    db.transaction(() => {
      db.run("UPDATE classes SET is_active = 0 WHERE id = ?", [id]);
      recordAudit(db, c.get("user").id, "CLASS_ARCHIVE", id);
    })();
    return c.json({ ok: true, class: fetchClassById(db, id) });
  });

  return router;
}

export function createTeacherRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // GET /api/teachers (ADMIN only)
  router.get("/", requireAuth(db), requireRole(Role.ADMIN), (c) => {
    const rows = db
      .query(
        `SELECT id FROM users WHERE role = 'TEACHER' ORDER BY COALESCE(is_active, 1) DESC, name ASC`
      )
      .all() as { id: string }[];

    const teachers = rows
      .map((r) => fetchTeacherById(db, r.id))
      .filter((t): t is NonNullable<typeof t> => t !== null);

    return c.json({ teachers });
  });

  // POST /api/teachers (ADMIN only)
  router.post("/", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CreateTeacherRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.master.teacherInvalidData",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const normalizedEmail = data.email.trim().toLowerCase();

    const existingEmail = db
      .query("SELECT id FROM users WHERE LOWER(email) = ?")
      .get(normalizedEmail);
    if (existingEmail) {
      return c.json(
        {
          error: {
            code: "EMAIL_ALREADY_EXISTS",
            message: "api.master.emailExists",
            params: { email: normalizedEmail },
          },
        },
        409
      );
    }

    const temporaryPassword = data.password?.trim() || generateReadablePassword(8);
    const { hash, salt } = await hashPassword(temporaryPassword);
    const id = `usr_${crypto.randomUUID().slice(0, 12)}`;

    db.transaction(() => {
      db.run(
        `INSERT INTO users (id, email, password_hash, password_salt, name, role, phone, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'TEACHER', ?, 1, datetime('now'), datetime('now'))`,
        [id, normalizedEmail, hash, salt, data.name, data.phone?.trim() || null]
      );
      recordAudit(db, c.get("user").id, "TEACHER_CREATE", id);
    })();

    return c.json(
      {
        teacher: fetchTeacherById(db, id),
        temporary_password: temporaryPassword,
      },
      201
    );
  });

  // PATCH /api/teachers/:id (ADMIN only)
  router.patch("/:id", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const id = c.req.param("id") as string;
    const existing = fetchTeacherById(db, id);
    if (!existing) {
      return c.json(
        { error: { code: "TEACHER_NOT_FOUND", message: "api.master.teacherNotFound" } },
        404
      );
    }

    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdateTeacherRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.master.teacherUpdateInvalid",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const nextName = data.name ?? existing.name;
    const nextPhone = data.phone !== undefined ? data.phone : existing.phone;
    const nextActive = data.is_active !== undefined ? data.is_active : existing.is_active;

    db.transaction(() => {
      db.run(
        `UPDATE users
         SET name = ?, phone = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [nextName, nextPhone ?? null, nextActive ? 1 : 0, id]
      );

      recordAudit(db, c.get("user").id, "TEACHER_UPDATE", id);

      if (nextName !== existing.name) {
        db.run("UPDATE schedules SET teacher_name = ? WHERE teacher_id = ?", [
          nextName,
          id,
        ]);
      }

      if (!nextActive) {
        db.run(
          "UPDATE classes SET homeroom_teacher_id = NULL WHERE homeroom_teacher_id = ?",
          [id]
        );
        revokeAllUserSessions(db, id);
      }
    })();

    return c.json({ teacher: fetchTeacherById(db, id) });
  });

  // POST /api/teachers/:id/reset-password (ADMIN only -> auto-generate temporary password)
  router.post(
    "/:id/reset-password",
    requireAuth(db),
    requireRole(Role.ADMIN),
    async (c) => {
      const id = c.req.param("id") as string;
      const existing = fetchTeacherById(db, id);
      if (!existing) {
        return c.json(
          { error: { code: "TEACHER_NOT_FOUND", message: "api.master.teacherNotFound" } },
          404
        );
      }
      if (!existing.is_active) {
        return c.json(
          {
            error: {
              code: "TEACHER_INACTIVE",
              message:
                "api.master.teacherInactiveReset",
            },
          },
          400
        );
      }

      const temporaryPassword = generateReadablePassword(8);
      const { hash, salt } = await hashPassword(temporaryPassword);

      db.transaction(() => {
        db.run(
          `UPDATE users
           SET password_hash = ?, password_salt = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [hash, salt, id]
        );
        syncUserToBetterAuth(db, {
          id,
          email: existing.email,
          name: existing.name,
          password_hash: hash,
          password_salt: salt,
        });
        revokeAllUserSessions(db, id);
        recordAudit(db, c.get("user").id, "PASSWORD_RESET", id);
      })();

      return c.json({
        teacher: fetchTeacherById(db, id),
        temporary_password: temporaryPassword,
      });
    }
  );

  // GET /api/teachers/import/template (ADMIN only)
  router.get("/import/template", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const buffer = await buildTeacherImportTemplateBuffer();
    return c.body(buffer, 200, xlsxAttachmentHeaders("template-impor-guru-neoschola.xlsx"));
  });

  // POST /api/teachers/import (ADMIN only)
  router.post("/import", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsedBody = ImportStudentsRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: ValidationCode.importFileRequired,
          },
        },
        400
      );
    }

    const bytes = decodeBase64Xlsx(parsedBody.data.file_base64);
    if (!bytes) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.invalidFile" } },
        400
      );
    }

    let parsedRows;
    try {
      parsedRows = await parseTeacherImportXlsx(bytes);
    } catch (err: any) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: err?.message || "api.import.teacherUnreadable" } },
        400
      );
    }

    if (parsedRows.length === 0) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.noTeacherRows" } },
        400
      );
    }

    const existingUsers = db
      .query("SELECT LOWER(email) AS email FROM users")
      .all() as { email: string }[];
    const existingEmails = new Set(existingUsers.map((u) => u.email));
    const activeClasses = db
      .query("SELECT id, name FROM classes WHERE COALESCE(is_active, 1) = 1")
      .all() as { id: string; name: string }[];
    const classByName = new Map(activeClasses.map((cl) => [cl.name.trim().toLowerCase(), cl]));
    const seenEmails = new Set<string>();

    const errors: Array<{
      row: number;
      field?: string;
      message: string;
      params?: Record<string, string | number>;
    }> = [];
    const preview: GenericImportPreviewRow[] = [];
    const validRows: Array<{
      full_name: string;
      email: string;
      phone: string | null;
      homeroom_class_id: string | null;
      homeroom_class_name: string | null;
    }> = [];

    for (const r of parsedRows) {
      const name = r.full_name.trim();
      const email = r.email.trim().toLowerCase();
      const phone = r.phone.trim() || null;
      const classNameRaw = r.homeroom_class_name.trim();
      let rowHasError = false;

      if (name.length < 2) {
        errors.push({
          row: r.row,
          field: "full_name",
          message: ValidationCode.teacherNameMin,
        });
        rowHasError = true;
      }
      if (!EMAIL_REGEX.test(email)) {
        errors.push({
          row: r.row,
          field: "email",
          message: ValidationCode.teacherEmailInvalid,
        });
        rowHasError = true;
      } else if (seenEmails.has(email)) {
        errors.push({
          row: r.row,
          field: "email",
          message: "api.import.duplicateEmail",
          params: { email },
        });
        rowHasError = true;
      } else if (existingEmails.has(email)) {
        errors.push({
          row: r.row,
          field: "email",
          message: "api.import.emailAlreadyRegistered",
          params: { email },
        });
        rowHasError = true;
      }
      seenEmails.add(email);

      let homeroomClass: { id: string; name: string } | undefined;
      if (classNameRaw) {
        homeroomClass = classByName.get(classNameRaw.toLowerCase());
        if (!homeroomClass) {
          errors.push({
            row: r.row,
            field: "homeroom_class_name",
            message: "api.import.classNotFound",
            params: { name: classNameRaw },
          });
          rowHasError = true;
        }
      }

      if (rowHasError) continue;

      validRows.push({
        full_name: name,
        email,
        phone,
        homeroom_class_id: homeroomClass?.id ?? null,
        homeroom_class_name: homeroomClass?.name ?? null,
      });
      preview.push({
        row: r.row,
        primary: name,
        secondary: homeroomClass ? `${email} · Wali ${homeroomClass.name}` : email,
        action: "CREATE",
      });
    }

    const dryRun = parsedBody.data.dry_run;
    const baseResponse: GenericImportResponse = {
      dry_run: dryRun,
      total_rows: parsedRows.length,
      valid_count: validRows.length,
      imported_count: 0,
      error_count: errors.length,
      preview,
      errors,
      created_accounts: [],
    };

    if (dryRun) return c.json(baseResponse, 200);
    if (errors.length > 0) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "api.import.teacherErrors",
            params: { count: errors.length },
          },
          ...baseResponse,
        },
        400
      );
    }

    const prepared: Array<{
      id: string;
      name: string;
      email: string;
      phone: string | null;
      homeroom_class_id: string | null;
      homeroom_class_name: string | null;
      temporary_password: string;
      hash: string;
      salt: string;
    }> = [];

    for (const row of validRows) {
      const temporary_password = generateReadablePassword(8);
      const { hash, salt } = await hashPassword(temporary_password);
      prepared.push({
        id: `usr_${crypto.randomUUID().slice(0, 12)}`,
        name: row.full_name,
        email: row.email,
        phone: row.phone,
        homeroom_class_id: row.homeroom_class_id,
        homeroom_class_name: row.homeroom_class_name,
        temporary_password,
        hash,
        salt,
      });
    }

    const insertTeacherStmt = db.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, name, role, phone, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'TEACHER', ?, 1, datetime('now'), datetime('now'))
    `);
    const updateHomeroomStmt = db.prepare(`
      UPDATE classes SET homeroom_teacher_id = ? WHERE id = ?
    `);

    db.transaction(() => {
      for (const t of prepared) {
        insertTeacherStmt.run(t.id, t.email, t.hash, t.salt, t.name, t.phone);
        if (t.homeroom_class_id) {
          updateHomeroomStmt.run(t.id, t.homeroom_class_id);
        }
        recordAudit(db, c.get("user").id, "TEACHER_IMPORT", t.id);
      }
    })();

    const created_accounts: ImportAccountCredential[] = prepared.map((t) => ({
      name: t.name,
      email: t.email,
      phone: t.phone,
      temporary_password: t.temporary_password,
      context: t.homeroom_class_name ? `Wali ${t.homeroom_class_name}` : "Guru",
    }));

    return c.json(
      {
        ...baseResponse,
        imported_count: prepared.length,
        created_accounts,
      },
      201
    );
  });

  return router;
}

export function createGuardianRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // GET /api/guardians/import/template (ADMIN only)
  router.get("/import/template", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const buffer = await buildGuardianImportTemplateBuffer();
    return c.body(buffer, 200, xlsxAttachmentHeaders("template-impor-orangtua-neoschola.xlsx"));
  });

  // POST /api/guardians/import (ADMIN only)
  router.post("/import", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsedBody = ImportStudentsRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: ValidationCode.importFileRequired,
          },
        },
        400
      );
    }

    const bytes = decodeBase64Xlsx(parsedBody.data.file_base64);
    if (!bytes) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.invalidFile" } },
        400
      );
    }

    let parsedRows;
    try {
      parsedRows = await parseGuardianImportXlsx(bytes);
    } catch (err: any) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: err?.message || "api.import.guardianUnreadable" } },
        400
      );
    }

    if (parsedRows.length === 0) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.noGuardianRows" } },
        400
      );
    }

    const existingUsers = db
      .query("SELECT id, LOWER(email) AS email, role FROM users")
      .all() as { id: string; email: string; role: string }[];
    const userByEmail = new Map(existingUsers.map((u) => [u.email, u]));

    const activeStudents = db
      .query("SELECT id, nis, full_name FROM students WHERE is_active = 1")
      .all() as { id: string; nis: string; full_name: string }[];
    const studentByNis = new Map(activeStudents.map((s) => [s.nis.trim().toLowerCase(), s]));

    const existingLinks = new Set(
      (
        db.query("SELECT guardian_id, student_id FROM guardian_students").all() as {
          guardian_id: string;
          student_id: string;
        }[]
      ).map((l) => `${l.guardian_id}:${l.student_id}`)
    );

    const errors: Array<{
      row: number;
      field?: string;
      message: string;
      params?: Record<string, string | number>;
    }> = [];
    const preview: GenericImportPreviewRow[] = [];
    const validRows: Array<{
      guardian_name: string;
      guardian_email: string;
      guardian_phone: string | null;
      existing_guardian_id: string | null;
      student_id: string;
      student_name: string;
      relationship: string;
    }> = [];
    const seenPairs = new Set<string>();

    for (const r of parsedRows) {
      const name = r.guardian_name.trim();
      const email = r.guardian_email.trim().toLowerCase();
      const phone = r.guardian_phone.trim() || null;
      const nis = r.student_nis.trim();
      const relationship = r.relationship.trim() || "Wali Murid";
      let rowHasError = false;

      if (name.length < 2) {
        errors.push({ row: r.row, field: "guardian_name", message: "api.import.guardianNameMin" });
        rowHasError = true;
      }
      if (!EMAIL_REGEX.test(email)) {
        errors.push({ row: r.row, field: "guardian_email", message: "api.import.guardianEmailInvalid" });
        rowHasError = true;
      }
      const student = studentByNis.get(nis.toLowerCase());
      if (!student) {
        errors.push({
          row: r.row,
          field: "student_nis",
          message: "api.import.studentNisNotFound",
          params: { nis },
        });
        rowHasError = true;
      }

      const existingUser = userByEmail.get(email);
      if (existingUser && existingUser.role !== Role.GUARDIAN) {
        errors.push({
          row: r.row,
          field: "guardian_email",
          message: "api.import.emailNotGuardian",
          params: { email },
        });
        rowHasError = true;
      }

      if (student && existingUser && existingLinks.has(`${existingUser.id}:${student.id}`)) {
        errors.push({
          row: r.row,
          field: "student_nis",
          message: "api.import.guardianLinked",
          params: { email, nis },
        });
        rowHasError = true;
      }

      const pairKey = `${email}:${nis.toLowerCase()}`;
      if (seenPairs.has(pairKey)) {
        errors.push({
          row: r.row,
          field: "student_nis",
          message: "api.import.guardianPairDuplicate",
          params: { email, nis },
        });
        rowHasError = true;
      }
      seenPairs.add(pairKey);

      if (rowHasError || !student) continue;

      validRows.push({
        guardian_name: name,
        guardian_email: email,
        guardian_phone: phone,
        existing_guardian_id: existingUser?.id ?? null,
        student_id: student.id,
        student_name: student.full_name,
        relationship,
      });
      preview.push({
        row: r.row,
        primary: `${name} (${email})`,
        secondary: `Tautkan ke ${student.full_name} · ${relationship}`,
        action: existingUser ? "EXISTING" : "CREATE",
      });
    }

    const dryRun = parsedBody.data.dry_run;
    const baseResponse: GenericImportResponse = {
      dry_run: dryRun,
      total_rows: parsedRows.length,
      valid_count: validRows.length,
      imported_count: 0,
      error_count: errors.length,
      preview,
      errors,
      created_accounts: [],
    };

    if (dryRun) return c.json(baseResponse, 200);
    if (errors.length > 0) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "api.import.guardianErrors",
            params: { count: errors.length },
          },
          ...baseResponse,
        },
        400
      );
    }

    const newGuardiansByEmail = new Map<
      string,
      {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        temporary_password: string;
        hash: string;
        salt: string;
        students: string[];
      }
    >();

    for (const row of validRows) {
      if (row.existing_guardian_id) continue;
      let entry = newGuardiansByEmail.get(row.guardian_email);
      if (!entry) {
        const temporary_password = generateReadablePassword(8);
        const { hash, salt } = await hashPassword(temporary_password);
        entry = {
          id: `usr_${crypto.randomUUID().slice(0, 12)}`,
          name: row.guardian_name,
          email: row.guardian_email,
          phone: row.guardian_phone,
          temporary_password,
          hash,
          salt,
          students: [],
        };
        newGuardiansByEmail.set(row.guardian_email, entry);
      }
      entry.students.push(row.student_name);
    }

    const insertUserStmt = db.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, name, role, phone, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'GUARDIAN', ?, 1, datetime('now'), datetime('now'))
    `);
    const insertLinkStmt = db.prepare(`
      INSERT INTO guardian_students (id, guardian_id, student_id, relationship, is_primary, created_at)
      VALUES (?, ?, ?, ?, 0, datetime('now'))
    `);

    db.transaction(() => {
      for (const g of newGuardiansByEmail.values()) {
        insertUserStmt.run(g.id, g.email, g.hash, g.salt, g.name, g.phone);
      }
      for (const row of validRows) {
        const guardianId =
          row.existing_guardian_id ?? newGuardiansByEmail.get(row.guardian_email)!.id;
        insertLinkStmt.run(
          `gs_${crypto.randomUUID().slice(0, 12)}`,
          guardianId,
          row.student_id,
          row.relationship
        );
        recordAudit(db, c.get("user").id, "GUARDIAN_IMPORT", guardianId);
      }
    })();

    const created_accounts: ImportAccountCredential[] = Array.from(
      newGuardiansByEmail.values()
    ).map((g) => ({
      name: g.name,
      email: g.email,
      phone: g.phone,
      temporary_password: g.temporary_password,
      context: `Wali dari: ${g.students.join(", ")}`,
    }));

    return c.json(
      {
        ...baseResponse,
        imported_count: validRows.length,
        created_accounts,
      },
      201
    );
  });

  return router;
}

export function createCredentialExportRoutes(
  db: Database,
  options: { now?: () => Date } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = options.now ?? (() => new Date());

  // POST /api/credentials/export (ADMIN only -> Unduh Kredensial Excel .xlsx terproteksi formula injection)
  router.post("/export", requireAuth(db), requireRole(Role.ADMIN), async (c) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CredentialExportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.errors[0]?.message ||
              "api.master.invalidCredentials",
          },
        },
        400
      );
    }

    const { title, credentials } = parsed.data;
    const todayWib = getWibTodayString(getNow());

    const rows = credentials.map((item, idx) => ({
      no: idx + 1,
      role: item.role,
      name: item.name,
      email: item.email,
      phone: item.phone ?? "-",
      temporary_password: item.temporary_password,
      context: item.context ?? "-",
      note: "Segera ganti kata sandi setelah login pertama",
    }));

    const buffer = await buildWorkbookBuffer({
      sheetName: title?.trim() || "Kredensial Akun",
      columns: [
        { header: "No", key: "no", width: 6, alignment: "center" },
        { header: "Peran", key: "role", width: 14 },
        { header: "Nama Lengkap", key: "name", width: 24 },
        { header: "Email Login", key: "email", width: 28 },
        { header: "No HP", key: "phone", width: 18 },
        { header: "Kata Sandi Sementara", key: "temporary_password", width: 22 },
        { header: "Keterangan", key: "context", width: 28 },
        { header: "Catatan Keamanan", key: "note", width: 38 },
      ],
      rows,
    });

    return c.body(buffer, 200, {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="kredensial-neoschola-${todayWib}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
  });

  return router;
}
