import { recordAudit } from "../lib/audit";
import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  CreateAssignmentRequestSchema,
  CreateGradeNoteRequestSchema,
  CreateScheduleRequestSchema,
  ImportStudentsRequestSchema,
  NotificationType,
  Role,
  UpdateScheduleRequestSchema,
  ValidationCode,
  type GenericImportPreviewRow,
  type GenericImportResponse,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole, assertStudentAccess } from "../middleware/auth";
import { createNotifications, type CreateNotificationParams } from "../lib/notify";
import {
  buildScheduleImportTemplateBuffer,
  parseScheduleImportXlsx,
  XLSX_CONTENT_TYPE,
} from "../lib/excel";

export function createAcademicRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  // 1. Schedules
  const getScheduleHandler = async (c: any) => {
    const user = c.get("user");
    const studentId = c.req.query("student_id");
    const classIdQuery = c.req.query("class_id");
    const mine = c.req.query("mine");

    if (mine === "1" && (user.role === Role.TEACHER || user.role === Role.ADMIN)) {
      const orderByClause = `
        ORDER BY CASE s.day_of_week
          WHEN 'SENIN' THEN 1
          WHEN 'SELASA' THEN 2
          WHEN 'RABU' THEN 3
          WHEN 'KAMIS' THEN 4
          WHEN 'JUMAT' THEN 5
          WHEN 'SABTU' THEN 6
        END, s.start_time ASC
      `;

      if (user.role === Role.TEACHER) {
        const sql = classIdQuery
          ? `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                    s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
             FROM schedules s
             JOIN classes c ON s.class_id = c.id
             WHERE s.teacher_id = ?
               AND s.class_id = ?
               AND COALESCE(c.is_active, 1) = 1
             ${orderByClause}`
          : `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                    s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
             FROM schedules s
             JOIN classes c ON s.class_id = c.id
             WHERE s.teacher_id = ?
               AND COALESCE(c.is_active, 1) = 1
             ${orderByClause}`;

        const schedules = classIdQuery
          ? db.query(sql).all(user.id, classIdQuery)
          : db.query(sql).all(user.id);

        return c.json({ schedules });
      }

      const sql = classIdQuery
        ? `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                  s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
           FROM schedules s
           JOIN classes c ON s.class_id = c.id
           WHERE s.class_id = ?
             AND COALESCE(c.is_active, 1) = 1
           ${orderByClause}`
        : `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                  s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
           FROM schedules s
           JOIN classes c ON s.class_id = c.id
           WHERE COALESCE(c.is_active, 1) = 1
           ${orderByClause}`;

      const schedules = classIdQuery ? db.query(sql).all(classIdQuery) : db.query(sql).all();
      return c.json({ schedules });
    }

    let resolvedClassId: string | null = null;

    if (studentId) {
      const access = assertStudentAccess(db, user, studentId);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: access.reason || "api.access.studentSchedule",
            },
          },
          403
        );
      }
      const student = db
        .query("SELECT class_id FROM students WHERE id = ?")
        .get(studentId) as { class_id: string } | null;
      if (!student) {
        return c.json(
          { error: { code: "NOT_FOUND", message: "api.common.studentNotFound" } },
          404
        );
      }
      resolvedClassId = student.class_id;
    } else if (classIdQuery) {
      if (user.role === Role.GUARDIAN) {
        const guardianHasStudentInClass = db
          .query(
            `SELECT 1 FROM guardian_students gs
             JOIN students s ON gs.student_id = s.id
             WHERE gs.guardian_id = ? AND s.class_id = ?`
          )
          .get(user.id, classIdQuery);
        if (!guardianHasStudentInClass) {
          return c.json(
            {
              error: {
                code: "FORBIDDEN",
                message: "api.academic.noChildInClass",
              },
            },
            403
          );
        }
      } else if (user.role === Role.TEACHER) {
        const teacherAssignedToClass = db
          .query(
            `SELECT 1 FROM classes WHERE id = ? AND homeroom_teacher_id = ?
             UNION ALL
             SELECT 1 FROM schedules WHERE class_id = ? AND teacher_id = ?
             LIMIT 1`
          )
          .get(classIdQuery, user.id, classIdQuery, user.id);
        if (!teacherAssignedToClass) {
          return c.json(
            {
              error: {
                code: "FORBIDDEN",
                message: "api.academic.noClassAccess",
              },
            },
            403
          );
        }
      }
      resolvedClassId = classIdQuery;
    } else {
      if (user.role === Role.TEACHER) {
        const cls = db
          .query("SELECT id FROM classes WHERE homeroom_teacher_id = ?")
          .get(user.id) as { id: string } | null;
        if (cls) resolvedClassId = cls.id;
      }
    }

    if (!resolvedClassId) {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "api.academic.studentOrClassRequired",
          },
        },
        400
      );
    }

    const schedules = db
      .query(
        `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
         FROM schedules s
         LEFT JOIN classes c ON s.class_id = c.id
         WHERE s.class_id = ?
         ORDER BY CASE s.day_of_week
           WHEN 'SENIN' THEN 1
           WHEN 'SELASA' THEN 2
           WHEN 'RABU' THEN 3
           WHEN 'KAMIS' THEN 4
           WHEN 'JUMAT' THEN 5
           WHEN 'SABTU' THEN 6
         END, s.start_time ASC`
      )
      .all(resolvedClassId);

    return c.json({ schedules });
  };

  // 2. Assignments (GET)
  const getAssignmentsHandler = async (c: any) => {
    const user = c.get("user");
    const studentId = c.req.query("student_id");
    const classIdQuery = c.req.query("class_id");

    let resolvedClassId: string | null = null;

    if (studentId) {
      const access = assertStudentAccess(db, user, studentId);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: access.reason || "api.access.studentAssignment",
            },
          },
          403
        );
      }
      const student = db
        .query("SELECT class_id FROM students WHERE id = ?")
        .get(studentId) as { class_id: string } | null;
      if (!student) {
        return c.json(
          { error: { code: "NOT_FOUND", message: "api.common.studentNotFound" } },
          404
        );
      }
      resolvedClassId = student.class_id;
    } else if (classIdQuery) {
      if (user.role === Role.GUARDIAN) {
        const guardianHasStudentInClass = db
          .query(
            `SELECT 1 FROM guardian_students gs
             JOIN students s ON gs.student_id = s.id
             WHERE gs.guardian_id = ? AND s.class_id = ?`
          )
          .get(user.id, classIdQuery);
        if (!guardianHasStudentInClass) {
          return c.json(
            {
              error: {
                code: "FORBIDDEN",
                message: "api.academic.noChildInClass",
              },
            },
            403
          );
        }
      } else if (user.role === Role.TEACHER) {
        const teacherAssignedToClass = db
          .query(
            `SELECT 1 FROM classes WHERE id = ? AND homeroom_teacher_id = ?
             UNION ALL
             SELECT 1 FROM schedules WHERE class_id = ? AND teacher_id = ?
             LIMIT 1`
          )
          .get(classIdQuery, user.id, classIdQuery, user.id);
        if (!teacherAssignedToClass) {
          return c.json(
            {
              error: {
                code: "FORBIDDEN",
                message: "api.academic.noClassAccess",
              },
            },
            403
          );
        }
      }
      resolvedClassId = classIdQuery;
    } else {
      if (user.role === Role.TEACHER) {
        const cls = db
          .query("SELECT id FROM classes WHERE homeroom_teacher_id = ?")
          .get(user.id) as { id: string } | null;
        if (cls) resolvedClassId = cls.id;
      }
    }

    if (!resolvedClassId) {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "api.academic.studentOrClassRequired",
          },
        },
        400
      );
    }

    const assignments = db
      .query(
        `SELECT a.id, a.class_id, a.title, a.description, a.subject, a.due_date,
                a.assigned_by, a.created_at, u.name as assigned_by_name
         FROM assignments a
         LEFT JOIN users u ON a.assigned_by = u.id
         WHERE a.class_id = ?
         ORDER BY a.due_date DESC, a.created_at DESC`
      )
      .all(resolvedClassId);

    return c.json({ assignments });
  };

  // 3. Assignments (POST)
  const postAssignmentHandler = async (c: any) => {
    const user = c.get("user");
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CreateAssignmentRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.academic.assignmentInvalid",
          },
        },
        400
      );
    }

    const { class_id, title, description, subject, due_date } = parsed.data;

    if (user.role === Role.TEACHER) {
      const cls = db
        .query("SELECT homeroom_teacher_id FROM classes WHERE id = ?")
        .get(class_id) as { homeroom_teacher_id: string | null } | null;

      if (!cls || cls.homeroom_teacher_id !== user.id) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "api.academic.notHomeroom",
            },
          },
          403
        );
      }
    }

    const id = `asg_${crypto.randomUUID().slice(0, 10)}`;

    db.prepare(`
      INSERT INTO assignments (id, class_id, title, description, subject, due_date, assigned_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(id, class_id, title, description, subject, due_date, user.id);

    const assignment = db
      .query(
        `SELECT a.id, a.class_id, a.title, a.description, a.subject, a.due_date,
                a.assigned_by, a.created_at, u.name as assigned_by_name
         FROM assignments a
         LEFT JOIN users u ON a.assigned_by = u.id
         WHERE a.id = ?`
      )
      .get(id);

    // Kirim notifikasi ke seluruh wali murid kelas ini
    const guardians = db
      .query(
        `SELECT DISTINCT gs.guardian_id
         FROM guardian_students gs
         JOIN students s ON gs.student_id = s.id
         WHERE s.class_id = ?`
      )
      .all(class_id) as { guardian_id: string }[];

    const notifs: CreateNotificationParams[] = guardians.map((g) => ({
      userId: g.guardian_id,
      title: `Tugas Baru: ${title}`,
      body: `Tugas baru mata pelajaran ${subject} telah diberikan. Batas pengumpulan: ${due_date}.`,
      type: NotificationType.AKADEMIK,
      referenceId: id,
    }));

    if (notifs.length > 0) {
      createNotifications(db, notifs);
    }

    return c.json({ assignment }, 201);
  };

  // 3b. Assignments (DELETE)
  const deleteAssignmentHandler = async (c: any) => {
    const user = c.get("user");
    const id = c.req.param("id");

    const assignment = db
      .query("SELECT id, class_id, assigned_by FROM assignments WHERE id = ?")
      .get(id) as { id: string; class_id: string; assigned_by: string } | null;

    if (!assignment) {
      return c.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "api.academic.assignmentNotFound",
          },
        },
        404
      );
    }

    if (user.role === Role.TEACHER) {
      const cls = db
        .query("SELECT homeroom_teacher_id FROM classes WHERE id = ?")
        .get(assignment.class_id) as { homeroom_teacher_id: string | null } | null;

      const isHomeroom = cls?.homeroom_teacher_id === user.id;
      const isCreator = assignment.assigned_by === user.id;

      if (!isHomeroom && !isCreator) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "api.academic.cannotDeleteAssignment",
            },
          },
          403
        );
      }
    }

    db.prepare("DELETE FROM assignments WHERE id = ?").run(id);

    return c.json({ deleted: true, id }, 200);
  };

  // 4. Grades (GET)
  const getGradesHandler = async (c: any) => {
    const user = c.get("user");
    const studentId = c.req.query("student_id");

    if (!studentId) {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "api.academic.studentRequired",
          },
        },
        400
      );
    }

    const access = assertStudentAccess(db, user, studentId);
    if (!access.allowed) {
      return c.json(
        {
          error: {
            code: "FORBIDDEN",
            message: access.reason || "api.access.studentGrades",
          },
        },
        403
      );
    }

    const assessmentType = c.req.query("assessment_type");
    const validType =
      assessmentType === "UH" || assessmentType === "UTS" || assessmentType === "UAS"
        ? assessmentType
        : null;

    const grades = validType
      ? db
          .query(
            `SELECT gn.id, gn.student_id, gn.subject, gn.assessment_type, gn.assessment_title,
                    gn.semester, gn.academic_year, gn.score, gn.notes, gn.teacher_id,
                    gn.created_at, u.name as teacher_name
             FROM grade_notes gn
             LEFT JOIN users u ON gn.teacher_id = u.id
             WHERE gn.student_id = ? AND gn.assessment_type = ?
             ORDER BY gn.created_at DESC`
          )
          .all(studentId, validType)
      : db
          .query(
            `SELECT gn.id, gn.student_id, gn.subject, gn.assessment_type, gn.assessment_title,
                    gn.semester, gn.academic_year, gn.score, gn.notes, gn.teacher_id,
                    gn.created_at, u.name as teacher_name
             FROM grade_notes gn
             LEFT JOIN users u ON gn.teacher_id = u.id
             WHERE gn.student_id = ?
             ORDER BY gn.created_at DESC`
          )
          .all(studentId);

    return c.json({ grades });
  };

  // 5. Grades (POST)
  const postGradeHandler = async (c: any) => {
    const user = c.get("user");
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CreateGradeNoteRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.academic.gradeInvalid",
          },
        },
        400
      );
    }

    const {
      student_id,
      subject,
      assessment_type,
      assessment_title,
      semester,
      academic_year,
      score,
      notes,
    } = parsed.data;

    const access = assertStudentAccess(db, user, student_id);
    if (!access.allowed) {
      return c.json(
        {
          error: {
            code: "FORBIDDEN",
            message: access.reason || "api.access.studentGradeInput",
          },
        },
        403
      );
    }

    const id = `grd_${crypto.randomUUID().slice(0, 10)}`;

    db.prepare(`
      INSERT INTO grade_notes (id, student_id, subject, assessment_type, assessment_title, semester, academic_year, score, notes, teacher_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      id,
      student_id,
      subject,
      assessment_type || "UH",
      assessment_title?.trim() || null,
      semester,
      academic_year,
      score,
      notes || null,
      user.id
    );

    const grade_note = db
      .query(
        `SELECT gn.id, gn.student_id, gn.subject, gn.assessment_type, gn.assessment_title,
                gn.semester, gn.academic_year, gn.score, gn.notes, gn.teacher_id,
                gn.created_at, u.name as teacher_name
         FROM grade_notes gn
         LEFT JOIN users u ON gn.teacher_id = u.id
         WHERE gn.id = ?`
      )
      .get(id);

    // Kirim notifikasi ke wali murid siswa
    const guardians = db
      .query("SELECT guardian_id FROM guardian_students WHERE student_id = ?")
      .all(student_id) as { guardian_id: string }[];

    const student = db
      .query("SELECT full_name FROM students WHERE id = ?")
      .get(student_id) as { full_name: string } | null;

    const examTag = assessment_type || "UH";
    const examLabel =
      examTag === "UTS"
        ? "UTS"
        : examTag === "UAS"
        ? "UAS"
        : "Ujian Harian (UH)";

    const notifs: CreateNotificationParams[] = guardians.map((g) => ({
      userId: g.guardian_id,
      title: `Nilai ${examTag} Baru: ${subject}`,
      body: `Nilai ${examLabel} ${subject} untuk ${student?.full_name || "Siswa"} telah dicatat: ${score}.`,
      type: NotificationType.AKADEMIK,
      referenceId: id,
    }));

    if (notifs.length > 0) {
      createNotifications(db, notifs);
    }

    return c.json({ grade_note }, 201);
  };

  const fetchScheduleRow = (scheduleId: string) =>
    db
      .query(
        `SELECT s.id, s.class_id, c.name as class_name, s.day_of_week, s.start_time, s.end_time,
                s.subject, s.teacher_id, s.teacher_name, s.room, s.created_at
         FROM schedules s
         LEFT JOIN classes c ON s.class_id = c.id
         WHERE s.id = ?`
      )
      .get(scheduleId);

  const validateAndCheckScheduleConflicts = (params: {
    excludeId?: string;
    class_id: string;
    day_of_week: string;
    start_time: string;
    end_time: string;
    teacher_id: string | null;
    teacher_name?: string | null;
  }):
    | { ok: true; resolvedTeacherName: string }
    | {
        ok: false;
        status: 400 | 404 | 409;
        code: string;
        message: string;
        params?: Record<string, string | number>;
      } => {
    const classRow = db
      .query(
        `SELECT id, name FROM classes WHERE id = ? AND COALESCE(is_active, 1) = 1`
      )
      .get(params.class_id) as { id: string; name: string } | null;

    if (!classRow) {
      return {
        ok: false,
        status: 404,
        code: "CLASS_NOT_FOUND",
        message: "api.academic.classNotFound",
      };
    }

    let resolvedTeacherName = params.teacher_name?.trim() || "";
    if (params.teacher_id) {
      const teacherRow = db
        .query(
          `SELECT id, name FROM users
           WHERE id = ? AND role = 'TEACHER' AND COALESCE(is_active, 1) = 1`
        )
        .get(params.teacher_id) as { id: string; name: string } | null;

      if (!teacherRow) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_TEACHER",
          message: "api.academic.teacherInvalid",
        };
      }
      resolvedTeacherName = teacherRow.name;
    }

    if (!resolvedTeacherName) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_ERROR",
        message: "api.academic.teacherOrNameRequired",
      };
    }

    const excludeClause = params.excludeId ? "AND id != ?" : "";
    const classConflictArgs = params.excludeId
      ? [params.class_id, params.day_of_week, params.end_time, params.start_time, params.excludeId]
      : [params.class_id, params.day_of_week, params.end_time, params.start_time];

    const classConflict = db
      .query(
        `SELECT id, subject, start_time, end_time FROM schedules
         WHERE class_id = ? AND day_of_week = ?
           AND start_time < ? AND end_time > ?
           ${excludeClause}
         LIMIT 1`
      )
      .get(...classConflictArgs) as {
      id: string;
      subject: string;
      start_time: string;
      end_time: string;
    } | null;

    if (classConflict) {
      return {
        ok: false,
        status: 409,
        code: "SCHEDULE_CONFLICT",
        message: "api.academic.classConflict",
        params: {
          className: classRow.name,
          subject: classConflict.subject,
          start: classConflict.start_time,
          end: classConflict.end_time,
        },
      };
    }

    if (params.teacher_id) {
      const teacherConflictArgs = params.excludeId
        ? [params.teacher_id, params.day_of_week, params.end_time, params.start_time, params.excludeId]
        : [params.teacher_id, params.day_of_week, params.end_time, params.start_time];

      const teacherConflict = db
        .query(
          `SELECT s.id, c.name AS class_name, s.subject, s.start_time, s.end_time
           FROM schedules s
           JOIN classes c ON s.class_id = c.id
           WHERE s.teacher_id = ? AND s.day_of_week = ?
             AND COALESCE(c.is_active, 1) = 1
             AND s.start_time < ? AND s.end_time > ?
             ${params.excludeId ? "AND s.id != ?" : ""}
           LIMIT 1`
        )
        .get(...teacherConflictArgs) as {
        id: string;
        class_name: string;
        subject: string;
        start_time: string;
        end_time: string;
      } | null;

      if (teacherConflict) {
        return {
          ok: false,
          status: 409,
          code: "TEACHER_SCHEDULE_CONFLICT",
          message: "api.academic.teacherConflict",
          params: {
            subject: teacherConflict.subject,
            className: teacherConflict.class_name,
            start: teacherConflict.start_time,
            end: teacherConflict.end_time,
          },
        };
      }
    }

    return { ok: true, resolvedTeacherName };
  };

  const postScheduleHandler = async (c: any) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = CreateScheduleRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.academic.scheduleInvalid",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const check = validateAndCheckScheduleConflicts({
      class_id: data.class_id,
      day_of_week: data.day_of_week,
      start_time: data.start_time,
      end_time: data.end_time,
      teacher_id: data.teacher_id ?? null,
      teacher_name: data.teacher_name,
    });

    if (!check.ok) {
      return c.json({ error: { code: check.code, message: check.message } }, check.status);
    }

    const id = `sch_${crypto.randomUUID().slice(0, 10)}`;
    db.transaction(() => {
      db.run(
        `INSERT INTO schedules (id, class_id, day_of_week, start_time, end_time, subject, teacher_id, teacher_name, room, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          id,
          data.class_id,
          data.day_of_week,
          data.start_time,
          data.end_time,
          data.subject,
          data.teacher_id ?? null,
          check.resolvedTeacherName,
          data.room,
        ]
      );
      recordAudit(db, c.get("user").id, "SCHEDULE_CREATE", id);
    })();

    return c.json({ schedule: fetchScheduleRow(id) }, 201);
  };

  const patchScheduleHandler = async (c: any) => {
    const id = c.req.param("id");
    const existing = fetchScheduleRow(id) as any;
    if (!existing) {
      return c.json(
        { error: { code: "NOT_FOUND", message: "api.academic.scheduleNotFound" } },
        404
      );
    }

    const rawBody = await c.req.json().catch(() => null);
    const parsed = UpdateScheduleRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "api.academic.scheduleUpdateInvalid",
          },
        },
        400
      );
    }

    const data = parsed.data;
    const nextClassId = data.class_id ?? existing.class_id;
    const nextDay = data.day_of_week ?? existing.day_of_week;
    const nextStart = data.start_time ?? existing.start_time;
    const nextEnd = data.end_time ?? existing.end_time;
    if (nextEnd <= nextStart) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: ValidationCode.timeOrder,
          },
        },
        400
      );
    }

    const nextTeacherId =
      data.teacher_id !== undefined ? data.teacher_id : existing.teacher_id;
    const nextTeacherName =
      data.teacher_name !== undefined ? data.teacher_name : existing.teacher_name;

    const check = validateAndCheckScheduleConflicts({
      excludeId: id,
      class_id: nextClassId,
      day_of_week: nextDay,
      start_time: nextStart,
      end_time: nextEnd,
      teacher_id: nextTeacherId ?? null,
      teacher_name: nextTeacherName,
    });

    if (!check.ok) {
      return c.json({ error: { code: check.code, message: check.message } }, check.status);
    }

    db.transaction(() => {
      db.run(
        `UPDATE schedules
         SET class_id = ?, day_of_week = ?, start_time = ?, end_time = ?,
             subject = ?, teacher_id = ?, teacher_name = ?, room = ?
         WHERE id = ?`,
        [
          nextClassId,
          nextDay,
          nextStart,
          nextEnd,
          data.subject ?? existing.subject,
          nextTeacherId ?? null,
          check.resolvedTeacherName,
          data.room ?? existing.room,
          id,
        ]
      );
      recordAudit(db, c.get("user").id, "SCHEDULE_UPDATE", id);
    })();

    return c.json({ schedule: fetchScheduleRow(id) });
  };

  const deleteScheduleHandler = (c: any) => {
    const id = c.req.param("id");
    const existing = fetchScheduleRow(id);
    if (!existing) {
      return c.json(
        { error: { code: "NOT_FOUND", message: "api.academic.scheduleNotFound" } },
        404
      );
    }

    const hasAttendance = db
      .query("SELECT 1 FROM session_attendances WHERE schedule_id = ? LIMIT 1")
      .get(id);
    if (hasAttendance) {
      return c.json(
        {
          error: {
            code: "SCHEDULE_HAS_ATTENDANCE",
            message:
              "Jadwal yang sudah memiliki riwayat presensi tidak dapat dihapus.",
          },
        },
        409
      );
    }

    db.transaction(() => {
      db.run("DELETE FROM schedules WHERE id = ?", [id]);
      recordAudit(db, c.get("user").id, "SCHEDULE_DELETE", id);
    })();
    return c.json({ ok: true });
  };

  // Support both direct mount and sub-app path prefixes
  router.get("/schedule", requireAuth(db), getScheduleHandler);
  router.get("/api/academic/schedule", requireAuth(db), getScheduleHandler);

  router.post(
    "/schedules",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postScheduleHandler
  );
  router.post(
    "/api/academic/schedules",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postScheduleHandler
  );

  router.patch(
    "/schedules/:id",
    requireAuth(db),
    requireRole(Role.ADMIN),
    patchScheduleHandler
  );
  router.patch(
    "/api/academic/schedules/:id",
    requireAuth(db),
    requireRole(Role.ADMIN),
    patchScheduleHandler
  );

  router.delete(
    "/schedules/:id",
    requireAuth(db),
    requireRole(Role.ADMIN),
    deleteScheduleHandler
  );
  router.delete(
    "/api/academic/schedules/:id",
    requireAuth(db),
    requireRole(Role.ADMIN),
    deleteScheduleHandler
  );

  router.get("/assignments", requireAuth(db), getAssignmentsHandler);
  router.get("/api/academic/assignments", requireAuth(db), getAssignmentsHandler);

  router.post(
    "/assignments",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    postAssignmentHandler
  );
  router.post(
    "/api/academic/assignments",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    postAssignmentHandler
  );

  router.delete(
    "/assignments/:id",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    deleteAssignmentHandler
  );
  router.delete(
    "/api/academic/assignments/:id",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    deleteAssignmentHandler
  );

  router.get("/grades", requireAuth(db), getGradesHandler);
  router.get("/api/academic/grades", requireAuth(db), getGradesHandler);

  router.post(
    "/grades",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    postGradeHandler
  );
  router.post(
    "/api/academic/grades",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    postGradeHandler
  );

  const getScheduleImportTemplateHandler = async (c: any) => {
    const buffer = await buildScheduleImportTemplateBuffer();
    return c.body(buffer, 200, {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": 'attachment; filename="template-impor-jadwal-neoschola.xlsx"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
  };

  const postScheduleImportHandler = async (c: any) => {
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

    let bytes: Uint8Array;
    try {
      const cleaned = parsedBody.data.file_base64
        .replace(/^data:[^;]+;base64,/, "")
        .trim();
      const buf = Buffer.from(cleaned, "base64");
      if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
        throw new Error("invalid");
      }
      bytes = new Uint8Array(buf);
    } catch {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.invalidFile" } },
        400
      );
    }

    let parsedRows;
    try {
      parsedRows = await parseScheduleImportXlsx(bytes);
    } catch (err: any) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: err?.message || "api.import.scheduleUnreadable" } },
        400
      );
    }

    if (parsedRows.length === 0) {
      return c.json(
        { error: { code: "VALIDATION_ERROR", message: "api.import.noScheduleRows" } },
        400
      );
    }

    const activeClasses = db
      .query("SELECT id, name FROM classes WHERE COALESCE(is_active, 1) = 1")
      .all() as { id: string; name: string }[];
    const classByName = new Map(activeClasses.map((cl) => [cl.name.trim().toLowerCase(), cl]));

    const activeTeachers = db
      .query("SELECT id, name, email FROM users WHERE role = 'TEACHER' AND COALESCE(is_active, 1) = 1")
      .all() as { id: string; name: string; email: string }[];
    const teacherByEmail = new Map(activeTeachers.map((t) => [t.email.trim().toLowerCase(), t]));
    const teacherByName = new Map(activeTeachers.map((t) => [t.name.trim().toLowerCase(), t]));

    const VALID_DAYS = new Set(["SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU"]);
    const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

    const errors: Array<{
      row: number;
      field?: string;
      message: string;
      params?: Record<string, string | number>;
    }> = [];
    const preview: GenericImportPreviewRow[] = [];
    const validRows: Array<{
      class_id: string;
      class_name: string;
      day_of_week: string;
      start_time: string;
      end_time: string;
      subject: string;
      teacher_id: string;
      teacher_name: string;
      room: string;
    }> = [];

    for (const r of parsedRows) {
      const classNameRaw = r.class_name.trim();
      const dayRaw = r.day_of_week.trim().toUpperCase();
      const start = r.start_time.trim();
      const end = r.end_time.trim();
      const subject = r.subject.trim();
      const teacherIdent = r.teacher_identifier.trim();
      const room = r.room.trim() || "-";
      let rowHasError = false;

      const cls = classByName.get(classNameRaw.toLowerCase());
      if (!cls) {
        errors.push({
          row: r.row,
          field: "class_name",
          message: "api.import.classNotFound",
          params: { name: classNameRaw },
        });
        rowHasError = true;
      }
      if (!VALID_DAYS.has(dayRaw)) {
        errors.push({
          row: r.row,
          field: "day_of_week",
          message: "api.import.dayInvalid",
          params: { day: r.day_of_week },
        });
        rowHasError = true;
      }
      if (!TIME_REGEX.test(start) || !TIME_REGEX.test(end) || start >= end) {
        errors.push({
          row: r.row,
          field: "start_time",
          message: "api.import.timeRangeInvalid",
        });
        rowHasError = true;
      }
      if (subject.length < 2) {
        errors.push({
          row: r.row,
          field: "subject",
          message: ValidationCode.subjectMin,
        });
        rowHasError = true;
      }

      const teacher =
        teacherByEmail.get(teacherIdent.toLowerCase()) ??
        teacherByName.get(teacherIdent.toLowerCase());
      if (!teacher) {
        errors.push({
          row: r.row,
          field: "teacher_identifier",
          message: "api.import.teacherNotFound",
          params: { name: teacherIdent },
        });
        rowHasError = true;
      }

      if (rowHasError || !cls || !teacher) continue;

      validRows.push({
        class_id: cls.id,
        class_name: cls.name,
        day_of_week: dayRaw,
        start_time: start,
        end_time: end,
        subject,
        teacher_id: teacher.id,
        teacher_name: teacher.name,
        room,
      });
      preview.push({
        row: r.row,
        primary: `${cls.name} · ${subject}`,
        secondary: `${dayRaw} ${start}-${end} WIB · ${teacher.name}`,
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
            message: "api.import.scheduleErrors",
            params: { count: errors.length },
          },
          ...baseResponse,
        },
        400
      );
    }

    const insertStmt = db.prepare(`
      INSERT INTO schedules (id, class_id, day_of_week, start_time, end_time, subject, teacher_id, teacher_name, room, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    db.transaction(() => {
      for (const row of validRows) {
        const id = `sch_${crypto.randomUUID().slice(0, 12)}`;
        insertStmt.run(
          id,
          row.class_id,
          row.day_of_week,
          row.start_time,
          row.end_time,
          row.subject,
          row.teacher_id,
          row.teacher_name,
          row.room
        );
        recordAudit(db, c.get("user").id, "SCHEDULE_IMPORT", id);
      }
    })();

    return c.json(
      {
        ...baseResponse,
        imported_count: validRows.length,
      },
      201
    );
  };

  router.get(
    "/schedule/import/template",
    requireAuth(db),
    requireRole(Role.ADMIN),
    getScheduleImportTemplateHandler
  );
  router.get(
    "/api/academic/schedule/import/template",
    requireAuth(db),
    requireRole(Role.ADMIN),
    getScheduleImportTemplateHandler
  );
  router.post(
    "/schedule/import",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postScheduleImportHandler
  );
  router.post(
    "/api/academic/schedule/import",
    requireAuth(db),
    requireRole(Role.ADMIN),
    postScheduleImportHandler
  );

  return router;
}
