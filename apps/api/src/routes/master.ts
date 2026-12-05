import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  CreateClassRequestSchema,
  CreateTeacherRequestSchema,
  CredentialExportRequestSchema,
  Role,
  UpdateClassRequestSchema,
  UpdateTeacherRequestSchema,
  getWibTodayString,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole } from "../middleware/auth";
import { generateReadablePassword, hashPassword } from "../lib/auth";
import { buildWorkbookBuffer, XLSX_CONTENT_TYPE } from "../lib/excel";
import { recordAudit } from "../lib/audit";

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
            message: parsed.error.errors[0]?.message || "Data kelas tidak valid.",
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
            message: `Kelas '${data.name}' untuk tahun ajaran ${data.academic_year} sudah terdaftar.`,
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
              message: "Wali kelas harus merupakan akun guru aktif yang valid.",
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
        { error: { code: "CLASS_NOT_FOUND", message: "Kelas tidak ditemukan." } },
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
            message: parsed.error.errors[0]?.message || "Data pembaruan kelas tidak valid.",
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
              message: `Kelas '${nextName}' untuk tahun ajaran ${nextYear} sudah ada.`,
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
              message: "Wali kelas harus merupakan akun guru aktif yang valid.",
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
        { error: { code: "CLASS_NOT_FOUND", message: "Kelas tidak ditemukan." } },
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
            message: parsed.error.errors[0]?.message || "Data akun guru tidak valid.",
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
            message: `Email '${normalizedEmail}' sudah terdaftar di sistem.`,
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
        { error: { code: "TEACHER_NOT_FOUND", message: "Akun guru tidak ditemukan." } },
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
            message: parsed.error.errors[0]?.message || "Data pembaruan guru tidak valid.",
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
          { error: { code: "TEACHER_NOT_FOUND", message: "Akun guru tidak ditemukan." } },
          404
        );
      }
      if (!existing.is_active) {
        return c.json(
          {
            error: {
              code: "TEACHER_INACTIVE",
              message:
                "Akun guru sedang dinonaktifkan. Aktifkan akun terlebih dahulu sebelum mengatur ulang kata sandi.",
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
        recordAudit(db, c.get("user").id, "PASSWORD_RESET", id);
      })();

      return c.json({
        teacher: fetchTeacherById(db, id),
        temporary_password: temporaryPassword,
      });
    }
  );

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
              "Daftar kredensial untuk diekspor tidak valid.",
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
