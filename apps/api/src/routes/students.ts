import { recordAudit } from "../lib/audit";
import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import {
  Role,
  ImportStudentsRequestSchema,
  type ImportStudentsResponse,
  type StudentImportCredential,
  type StudentImportPreviewRow,
  type StudentImportRowError,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole, assertStudentAccess } from "../middleware/auth";
import { generateReadablePassword, hashPassword } from "../lib/auth";
import { buildStudentImportTemplateBuffer, parseStudentImportXlsx, XLSX_CONTENT_TYPE } from "../lib/excel";
import { buildStudentAttendanceTrends } from "../lib/attendanceTrend";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const EMAIL_SCHEMA = z.string().email();

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function decodeBase64Xlsx(rawBase64: string): Uint8Array {
  const stripped = rawBase64
    .trim()
    .replace(/^data:[^;]+;base64,/i, "")
    .replace(/\s+/g, "");

  if (!stripped || stripped.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    throw new Error("api.import.base64Invalid");
  }

  const decoded = Buffer.from(stripped, "base64");
  if (decoded.byteLength === 0) {
    throw new Error("api.import.emptyFile");
  }
  if (decoded.byteLength > MAX_IMPORT_BYTES) {
    throw new Error("api.import.fileTooLarge");
  }
  return new Uint8Array(decoded);
}

export function createStudentRoutes(
  db: Database,
  options: { now?: () => Date } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = options.now ?? (() => new Date());

  const getStudentsHandler = async (c: any) => {
    const user = c.get("user");
    let rows: any[] = [];

    if (user.role === Role.GUARDIAN) {
      rows = db
        .query(
          `SELECT s.id, s.nis, s.nisn, s.full_name, s.nickname, s.class_id, c.name as class_name,
                  c.homeroom_teacher_id, ht.name as homeroom_teacher_name,
                  s.gender, s.birth_date, s.is_active, s.created_at
           FROM students s
           JOIN guardian_students gs ON s.id = gs.student_id
           LEFT JOIN classes c ON s.class_id = c.id
           LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
           WHERE gs.guardian_id = ?
           ORDER BY s.full_name ASC`
        )
        .all(user.id);
    } else if (user.role === Role.TEACHER) {
      rows = db
        .query(
          `SELECT s.id, s.nis, s.nisn, s.full_name, s.nickname, s.class_id, c.name as class_name,
                  c.homeroom_teacher_id, ht.name as homeroom_teacher_name,
                  s.gender, s.birth_date, s.is_active, s.created_at
           FROM students s
           JOIN classes c ON s.class_id = c.id
           LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
           WHERE c.homeroom_teacher_id = ?
           ORDER BY s.full_name ASC`
        )
        .all(user.id);
    } else {
      // ADMIN
      rows = db
        .query(
          `SELECT s.id, s.nis, s.nisn, s.full_name, s.nickname, s.class_id, c.name as class_name,
                  c.homeroom_teacher_id, ht.name as homeroom_teacher_name,
                  s.gender, s.birth_date, s.is_active, s.created_at
           FROM students s
           LEFT JOIN classes c ON s.class_id = c.id
           LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
           ORDER BY s.full_name ASC`
        )
        .all();
    }

    const students = rows.map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
    }));

    return c.json({ students });
  };

  const getStudentDashboardHandler = async (c: any) => {
    const user = c.get("user");
    const studentId = c.req.param("id");

    const access = assertStudentAccess(db, user, studentId);
    if (!access.allowed) {
      return c.json(
        {
          error: {
            code: "FORBIDDEN",
            message: access.reason || "api.student.noAccess",
          },
        },
        403
      );
    }

    const studentRow = db
      .query(
        `SELECT s.id, s.nis, s.nisn, s.full_name, s.nickname, s.class_id, c.name as class_name,
                c.homeroom_teacher_id, ht.name as homeroom_teacher_name,
                s.gender, s.birth_date, s.is_active, s.created_at
         FROM students s
         LEFT JOIN classes c ON s.class_id = c.id
         LEFT JOIN users ht ON c.homeroom_teacher_id = ht.id
         WHERE s.id = ?`
      )
      .get(studentId) as any | null;

    if (!studentRow) {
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

    const student = {
      ...studentRow,
      is_active: Boolean(studentRow.is_active),
    };

    // Hari ini (WIB / YYYY-MM-DD)
    const now = getNow();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);

    // 1. Attendance Today
    const attToday = db
      .query(
        `SELECT status, check_in_time, check_out_time
         FROM attendances
         WHERE student_id = ? AND date = ?`
      )
      .get(studentId, today) as {
      status: string;
      check_in_time: string | null;
      check_out_time: string | null;
    } | null;

    const attendance_today = attToday
      ? {
          status: attToday.status,
          check_in_time: attToday.check_in_time ?? null,
          check_out_time: attToday.check_out_time ?? null,
        }
      : null;

    // 2. Attendance Summary
    const attCounts = db
      .query(
        `SELECT status, COUNT(*) as count
         FROM attendances
         WHERE student_id = ?
         GROUP BY status`
      )
      .all(studentId) as { status: string; count: number }[];

    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;

    for (const ac of attCounts) {
      if (ac.status === "HADIR") hadir = ac.count;
      else if (ac.status === "SAKIT") sakit = ac.count;
      else if (ac.status === "IZIN") izin = ac.count;
      else if (ac.status === "ALPA") alpa = ac.count;
    }

    const totalAttendance = hadir + sakit + izin + alpa;
    const percentage =
      totalAttendance > 0 ? Math.round((hadir / totalAttendance) * 1000) / 10 : 100.0;

    // Attendance Trends
    const attRows = db
      .query(
        `SELECT date, status
         FROM attendances
         WHERE student_id = ?
         ORDER BY date ASC`
      )
      .all(studentId) as { date: string; status: string }[];
    const attendance_trends = buildStudentAttendanceTrends(attRows, today);

    // 3. Schedules Today
    const dayOfWeekMap: Record<number, string> = {
      1: "SENIN",
      2: "SELASA",
      3: "RABU",
      4: "KAMIS",
      5: "JUMAT",
      6: "SABTU",
      0: "SENIN", // Default Senin jika Minggu agar demo tetap informatif
    };
    const dayIndex = new Date(now.getTime() + 7 * 3600_000).getUTCDay();
    const dayName = dayOfWeekMap[dayIndex] || "SENIN";

    const schedules_today = db
      .query(
        `SELECT id, class_id, day_of_week, start_time, end_time, subject, teacher_name, room, created_at
         FROM schedules
         WHERE class_id = ? AND day_of_week = ?
         ORDER BY start_time ASC`
      )
      .all(student.class_id, dayName);

    // 4. Assignments Active
    let assignments_active = db
      .query(
        `SELECT a.id, a.class_id, a.title, a.description, a.subject, a.due_date, a.assigned_by, a.created_at,
                u.name as assigned_by_name
         FROM assignments a
         LEFT JOIN users u ON a.assigned_by = u.id
         WHERE a.class_id = ? AND a.due_date >= ?
         ORDER BY a.due_date ASC`
      )
      .all(student.class_id, today) as any[];

    if (assignments_active.length === 0) {
      assignments_active = db
        .query(
          `SELECT a.id, a.class_id, a.title, a.description, a.subject, a.due_date, a.assigned_by, a.created_at,
                  u.name as assigned_by_name
           FROM assignments a
           LEFT JOIN users u ON a.assigned_by = u.id
           WHERE a.class_id = ?
           ORDER BY a.due_date DESC
           LIMIT 5`
        )
        .all(student.class_id) as any[];
    }

    // 5. Unread Announcements Count
    const unreadAnnouncements = db
      .query(
        `SELECT COUNT(*) as count
         FROM announcements a
         WHERE (a.class_id IS NULL OR a.class_id = ?)
           AND (a.target_role IN ('ALL', ?))
           AND NOT EXISTS (
             SELECT 1 FROM announcement_reads ar
             WHERE ar.announcement_id = a.id AND ar.user_id = ?
           )`
      )
      .get(student.class_id, user.role, user.id) as { count: number };

    // 6. Unpaid Invoices Count (hidden from TEACHER per financial isolation policy)
    const unpaidInvoicesCount =
      user.role === Role.TEACHER
        ? undefined
        : (
            db
              .query(
                `SELECT COUNT(*) as count
                 FROM invoices
                 WHERE student_id = ? AND status IN ('UNPAID', 'OVERDUE')`
              )
              .get(studentId) as { count: number }
          ).count;

    return c.json({
      student,
      attendance_today,
      attendance_summary: {
        hadir,
        sakit,
        izin,
        alpa,
        percentage,
      },
      attendance_trends,
      schedules_today,
      assignments_active,
      unread_announcements_count: unreadAnnouncements.count,
      ...(unpaidInvoicesCount !== undefined
        ? { unpaid_invoices_count: unpaidInvoicesCount }
        : {}),
    });
  };

  const getImportTemplateHandler = async (c: any) => {
    const buffer = await buildStudentImportTemplateBuffer();
    return c.body(buffer, 200, {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition":
        'attachment; filename="template-impor-siswa-neoschola.xlsx"',
    });
  };

  const postImportStudentsHandler = async (c: any) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "api.common.invalidJson",
          },
        },
        400
      );
    }

    const parsedBody = ImportStudentsRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsedBody.error.errors[0]?.message ||
              "api.import.studentPayloadInvalid",
          },
        },
        400
      );
    }

    let fileBytes: Uint8Array;
    try {
      fileBytes = decodeBase64Xlsx(parsedBody.data.file_base64);
    } catch (err: any) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: err?.message || "api.import.base64Invalid",
          },
        },
        400
      );
    }

    let parsedRows;
    try {
      parsedRows = await parseStudentImportXlsx(fileBytes);
    } catch (err: any) {
      return c.json(
        {
          error: {
            code: "INVALID_EXCEL_FILE",
            message: err?.message || "api.import.unreadable",
          },
        },
        400
      );
    }

    if (parsedRows.length === 0) {
      return c.json(
        {
          error: {
            code: "EMPTY_IMPORT_FILE",
            message: "api.import.noStudentRows",
          },
        },
        400
      );
    }

    const classRows = db
      .query("SELECT id, name FROM classes")
      .all() as { id: string; name: string }[];
    const classMap = new Map<string, { id: string; name: string }>();
    for (const cls of classRows) {
      classMap.set(cls.name.trim().toLowerCase(), cls);
    }
    for (const cls of classRows) {
      const lower = cls.name.trim().toLowerCase();
      if (lower.startsWith("kelas ")) {
        const shortName = lower.slice(6).trim();
        if (shortName && !classMap.has(shortName)) {
          classMap.set(shortName, cls);
        }
      }
    }

    const existingNis = new Set(
      (db.query("SELECT nis FROM students").all() as { nis: string }[]).map((r) =>
        r.nis.trim()
      )
    );
    const existingNisn = new Set(
      (db.query("SELECT nisn FROM students").all() as { nisn: string }[]).map((r) =>
        r.nisn.trim()
      )
    );
    const existingUsersByEmail = new Map<
      string,
      { id: string; email: string; name: string; role: Role; phone: string | null }
    >();
    const userRows = db
      .query("SELECT id, email, name, role, phone FROM users")
      .all() as {
      id: string;
      email: string;
      name: string;
      role: Role;
      phone: string | null;
    }[];
    for (const u of userRows) {
      existingUsersByEmail.set(u.email.trim().toLowerCase(), u);
    }

    const seenNis = new Set<string>();
    const seenNisn = new Set<string>();
    const errors: StudentImportRowError[] = [];
    const preview: StudentImportPreviewRow[] = [];

    interface ValidatedImportRow {
      row: number;
      nis: string;
      nisn: string;
      full_name: string;
      nickname: string;
      class_id: string;
      class_name: string;
      gender: "L" | "P";
      birth_date: string;
      guardian_name: string;
      guardian_email: string;
      guardian_phone: string | null;
      relationship: string;
      existing_guardian_id: string | null;
    }

    const validRows: ValidatedImportRow[] = [];

    for (const raw of parsedRows) {
      const rowErrors: StudentImportRowError[] = [];
      const nis = raw.nis.trim();
      const nisn = raw.nisn.trim();
      const fullName = raw.full_name.trim();
      const nickname = raw.nickname.trim() || fullName.split(/\s+/)[0] || fullName;
      const classInput = raw.class_name.trim();
      const gender = raw.gender.trim().toUpperCase();
      const birthDate = raw.birth_date.trim();
      const guardianName = raw.guardian_name.trim();
      const guardianEmail = raw.guardian_email.trim().toLowerCase();
      const guardianPhone = raw.guardian_phone.trim() || null;
      const relationship = raw.relationship.trim() || "Wali Murid";

      const pushErr = (
        field: string,
        message: string,
        params?: Record<string, string | number>
      ) => {
        rowErrors.push({
          row: raw.row,
          nis: nis || undefined,
          full_name: fullName || undefined,
          field,
          message,
          params,
        });
      };

      if (!nis) {
        pushErr("nis", "api.import.nisRequired");
      } else {
        if (existingNis.has(nis)) {
          pushErr("nis", "api.import.nisExists", { value: nis });
        } else if (seenNis.has(nis)) {
          pushErr("nis", "api.import.nisDuplicate", { value: nis });
        }
        seenNis.add(nis);
      }

      if (!nisn) {
        pushErr("nisn", "api.import.nisnRequired");
      } else {
        if (existingNisn.has(nisn)) {
          pushErr("nisn", "api.import.nisnExists", { value: nisn });
        } else if (seenNisn.has(nisn)) {
          pushErr("nisn", "api.import.nisnDuplicate", { value: nisn });
        }
        seenNisn.add(nisn);
      }

      if (fullName.length < 2) {
        pushErr("full_name", "api.import.fullNameRequired");
      }

      const matchedClass = classInput ? classMap.get(classInput.toLowerCase()) : undefined;
      if (!classInput) {
        pushErr("class_name", "api.import.classNameRequired");
      } else if (!matchedClass) {
        pushErr("class_name", "api.import.classNotFound", { name: classInput });
      }

      if (gender !== "L" && gender !== "P") {
        pushErr("gender", "api.import.genderInvalid");
      }

      if (!isValidIsoDate(birthDate)) {
        pushErr("birth_date", "api.import.birthDateInvalid");
      }

      if (!guardianName) {
        pushErr("guardian_name", "api.import.guardianNameRequired");
      }

      let existingGuardianId: string | null = null;
      if (!guardianEmail || !EMAIL_SCHEMA.safeParse(guardianEmail).success) {
        pushErr("guardian_email", "api.import.guardianEmailInvalid");
      } else {
        const existingUser = existingUsersByEmail.get(guardianEmail);
        if (existingUser) {
          if (existingUser.role !== Role.GUARDIAN) {
            pushErr("guardian_email", "api.import.emailWrongRole", {
              email: guardianEmail,
              role: existingUser.role,
            });
          } else {
            existingGuardianId = existingUser.id;
          }
        }
      }

      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        continue;
      }

      const resolvedClass = matchedClass!;
      preview.push({
        row: raw.row,
        nis,
        nisn,
        full_name: fullName,
        class_name: resolvedClass.name,
        guardian_name: guardianName,
        guardian_email: guardianEmail,
        guardian_phone: guardianPhone,
        guardian_action: existingGuardianId ? "EXISTING" : "CREATE",
      });

      validRows.push({
        row: raw.row,
        nis,
        nisn,
        full_name: fullName,
        nickname,
        class_id: resolvedClass.id,
        class_name: resolvedClass.name,
        gender: gender as "L" | "P",
        birth_date: birthDate,
        guardian_name: guardianName,
        guardian_email: guardianEmail,
        guardian_phone: guardianPhone,
        relationship,
        existing_guardian_id: existingGuardianId,
      });
    }

    const dryRun = parsedBody.data.dry_run;
    const baseResponse: ImportStudentsResponse = {
      dry_run: dryRun,
      total_rows: parsedRows.length,
      valid_count: validRows.length,
      imported_count: 0,
      error_count: errors.length,
      preview,
      errors,
      created_guardians: [],
    };

    if (dryRun) {
      return c.json(baseResponse, 200);
    }

    if (errors.length > 0) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "api.import.studentErrors",
            params: { count: errors.length },
          },
          ...baseResponse,
        },
        400
      );
    }

    // Siapkan hash password akun wali baru di luar transaksi SQLite (WebCrypto async)
    interface PreparedNewGuardian {
      id: string;
      email: string;
      name: string;
      phone: string | null;
      temporary_password: string;
      password_hash: string;
      password_salt: string;
      student_names: string[];
    }

    const newGuardiansByEmail = new Map<string, PreparedNewGuardian>();
    for (const row of validRows) {
      if (row.existing_guardian_id) continue;
      let entry = newGuardiansByEmail.get(row.guardian_email);
      if (!entry) {
        const tempPassword = generateReadablePassword(8);
        const { hash, salt } = await hashPassword(tempPassword);
        entry = {
          id: `usr_${crypto.randomUUID().slice(0, 12)}`,
          email: row.guardian_email,
          name: row.guardian_name,
          phone: row.guardian_phone,
          temporary_password: tempPassword,
          password_hash: hash,
          password_salt: salt,
          student_names: [],
        };
        newGuardiansByEmail.set(row.guardian_email, entry);
      }
      entry.student_names.push(row.full_name);
    }

    const insertUserStmt = db.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, name, role, phone, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'GUARDIAN', ?, datetime('now'), datetime('now'))
    `);
    const insertStudentStmt = db.prepare(`
      INSERT INTO students (id, nis, nisn, full_name, nickname, class_id, gender, birth_date, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
    `);
    const insertGuardianStudentStmt = db.prepare(`
      INSERT INTO guardian_students (id, guardian_id, student_id, relationship, is_primary, created_at)
      VALUES (?, ?, ?, ?, 1, datetime('now'))
    `);

    const commitImport = db.transaction(() => {
      for (const guardian of newGuardiansByEmail.values()) {
        insertUserStmt.run(
          guardian.id,
          guardian.email,
          guardian.password_hash,
          guardian.password_salt,
          guardian.name,
          guardian.phone
        );
      }

      for (const row of validRows) {
        const studentId = `std_${crypto.randomUUID().slice(0, 12)}`;
        const guardianId =
          row.existing_guardian_id ?? newGuardiansByEmail.get(row.guardian_email)!.id;

        insertStudentStmt.run(
          studentId,
          row.nis,
          row.nisn,
          row.full_name,
          row.nickname,
          row.class_id,
          row.gender,
          row.birth_date
        );

        recordAudit(db, c.get("user").id, "STUDENT_IMPORT", studentId);

        insertGuardianStudentStmt.run(
          `gs_${crypto.randomUUID().slice(0, 12)}`,
          guardianId,
          studentId,
          row.relationship
        );
      }
    });

    commitImport();

    const createdGuardians: StudentImportCredential[] = Array.from(
      newGuardiansByEmail.values()
    ).map((g) => ({
      guardian_name: g.name,
      guardian_email: g.email,
      guardian_phone: g.phone,
      temporary_password: g.temporary_password,
      student_names: g.student_names,
    }));

    return c.json(
      {
        ...baseResponse,
        imported_count: validRows.length,
        created_guardians: createdGuardians,
      },
      201
    );
  };

  // Support both direct mount and sub-app path prefixes
  router.get("/", requireAuth(db), getStudentsHandler);
  router.get("/api/students", requireAuth(db), getStudentsHandler);

  router.get(
    "/import/template",
    requireAuth(db),
    requireRole(Role.ADMIN),
    getImportTemplateHandler
  );
  router.get(
    "/api/students/import/template",
    requireAuth(db),
    requireRole(Role.ADMIN),
    getImportTemplateHandler
  );

  router.post(
    "/import",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postImportStudentsHandler
  );
  router.post(
    "/api/students/import",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postImportStudentsHandler
  );

  router.get("/:id/dashboard", requireAuth(db), getStudentDashboardHandler);
  router.get("/api/students/:id/dashboard", requireAuth(db), getStudentDashboardHandler);

  return router;
}
