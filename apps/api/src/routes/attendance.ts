import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  AttendanceStatus,
  BulkAttendanceRequestSchema,
  NotificationType,
  Role,
  type AbsentStudentContact,
  type SessionAttendanceWindow,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole, assertStudentAccess } from "../middleware/auth";
import { createNotifications, type CreateNotificationParams } from "../lib/notify";
import { buildStaffAttendanceSummary } from "../lib/attendanceTrend";
import { buildWorkbookBuffer, XLSX_CONTENT_TYPE } from "../lib/excel";

const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

interface ScheduleRow {
  id: string;
  class_id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  subject: string;
  teacher_id: string | null;
  teacher_name: string;
  room: string;
}

const SESSION_ROLLUP_PRIORITY: Record<string, number> = {
  ALPA: 0,
  SAKIT: 1,
  IZIN: 2,
  HADIR: 3,
};

const WIB_DAYS = [
  "MINGGU",
  "SENIN",
  "SELASA",
  "RABU",
  "KAMIS",
  "JUMAT",
  "SABTU",
] as const;

const DAY_LABELS: Record<string, string> = {
  MINGGU: "Minggu",
  SENIN: "Senin",
  SELASA: "Selasa",
  RABU: "Rabu",
  KAMIS: "Kamis",
  JUMAT: "Jumat",
  SABTU: "Sabtu",
};

function getWibDateTimeParts(now: Date): {
  current_date_wib: string;
  current_day_of_week: string;
  current_time_wib: string;
  nowMinutes: number;
} {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  const hh = wib.getUTCHours();
  const mm = wib.getUTCMinutes();
  return {
    current_date_wib: `${y}-${m}-${d}`,
    current_day_of_week: WIB_DAYS[wib.getUTCDay()] ?? "MINGGU",
    current_time_wib: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
    nowMinutes: hh * 60 + mm,
  };
}

function parseTimeToMinutes(timeStr: string): number {
  const [hhStr, mmStr] = timeStr.split(":");
  return Number(hhStr) * 60 + Number(mmStr);
}

function evaluateSessionWindow(
  schedule: Pick<ScheduleRow, "day_of_week" | "start_time" | "end_time" | "subject">,
  targetDate: string,
  now: Date
): SessionAttendanceWindow {
  const { current_date_wib, current_day_of_week, current_time_wib, nowMinutes } =
    getWibDateTimeParts(now);
  const startMinutes = parseTimeToMinutes(schedule.start_time);
  const endMinutes = parseTimeToMinutes(schedule.end_time);
  const dayLabel = DAY_LABELS[schedule.day_of_week] || schedule.day_of_week;

  const base = {
    day_of_week: schedule.day_of_week,
    current_day_of_week,
    start_time: schedule.start_time,
    end_time: schedule.end_time,
    current_time_wib,
    current_date_wib,
  };

  if (targetDate !== current_date_wib || schedule.day_of_week !== current_day_of_week) {
    return {
      ...base,
      status: "WRONG_DAY",
      can_submit: false,
      reason: `Presensi ${schedule.subject} hanya terbuka pada hari ${dayLabel} pukul ${schedule.start_time} - ${schedule.end_time} WIB.`,
    };
  }

  if (nowMinutes < startMinutes) {
    return {
      ...base,
      status: "NOT_STARTED",
      can_submit: false,
      reason: `Jam pelajaran ${schedule.subject} belum dimulai. Presensi dibuka pukul ${schedule.start_time} - ${schedule.end_time} WIB.`,
    };
  }

  if (nowMinutes >= endMinutes) {
    return {
      ...base,
      status: "CLOSED",
      can_submit: false,
      reason: `Jam pelajaran ${schedule.subject} telah selesai (${schedule.end_time} WIB). Pengisian presensi sudah ditutup.`,
    };
  }

  return {
    ...base,
    status: "OPEN",
    can_submit: true,
    reason: `Pengisian presensi sedang dibuka hingga pukul ${schedule.end_time} WIB.`,
  };
}

function authorizeScheduleSession(
  db: Database,
  user: { id: string; role: Role; name?: string },
  scheduleId: string
):
  | { ok: true; schedule: ScheduleRow }
  | { ok: false; status: 403 | 404; code: string; message: string } {
  const row = db
    .query(
      `SELECT s.id, s.class_id, s.day_of_week, s.start_time, s.end_time,
              s.subject, s.teacher_id, s.teacher_name, s.room
       FROM schedules s
       WHERE s.id = ?`
    )
    .get(scheduleId) as ScheduleRow | null;

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "Jadwal pelajaran tidak ditemukan.",
    };
  }

  const matchesTeacherName =
    !row.teacher_id &&
    Boolean(row.teacher_name) &&
    Boolean(user.name) &&
    row.teacher_name!.trim().toLowerCase() === user.name!.trim().toLowerCase();

  if (user.role === Role.TEACHER && row.teacher_id !== user.id && !matchesTeacherName) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya guru pengampu mata pelajaran ini yang berhak mengakses atau mengisi presensi.",
    };
  }

  return { ok: true, schedule: row };
}

export function createAttendanceRoutes(
  db: Database,
  options: { now?: () => Date } = {}
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = options.now ?? (() => new Date());

  const getAttendanceHandler = async (c: any) => {
    const user = c.get("user");
    const studentId = c.req.query("student_id");
    const month = c.req.query("month");
    const from = c.req.query("from");
    const to = c.req.query("to");

    if (user.role === Role.GUARDIAN && !studentId) {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Parameter student_id wajib disertakan untuk wali murid.",
          },
        },
        400
      );
    }

    if (studentId) {
      const access = assertStudentAccess(db, user, studentId);
      if (!access.allowed) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: access.reason || "Anda tidak memiliki akses ke data presensi siswa ini.",
            },
          },
          403
        );
      }
    }

    if (month !== undefined && !MONTH_PARAM_REGEX.test(month)) {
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

    let sql = `
      SELECT a.id, a.student_id, a.class_id, a.date, a.status, a.check_in_time, a.check_out_time,
             a.notes, a.recorded_by, a.created_at, s.full_name as student_name, c.name as class_name
      FROM attendances a
      JOIN students s ON a.student_id = s.id
      JOIN classes c ON a.class_id = c.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (studentId) {
      sql += " AND a.student_id = ?";
      params.push(studentId);
    } else if (user.role === Role.TEACHER) {
      sql += " AND a.class_id IN (SELECT id FROM classes WHERE homeroom_teacher_id = ?)";
      params.push(user.id);
    }

    if (month) {
      sql += " AND strftime('%Y-%m', a.date) = ?";
      params.push(month);
    }
    if (from) {
      sql += " AND a.date >= ?";
      params.push(from);
    }
    if (to) {
      sql += " AND a.date <= ?";
      params.push(to);
    }

    sql += " ORDER BY a.date DESC, a.created_at DESC";

    const items = db.query(sql).all(...params);
    if (studentId) {
      let sessionSql = `
        SELECT sa.id, sa.schedule_id, sa.student_id, sa.class_id, sa.date,
               sa.status, sa.notes, sa.recorded_by,
               sc.subject, sc.start_time, sc.end_time, sc.teacher_name
        FROM session_attendances sa
        JOIN schedules sc ON sa.schedule_id = sc.id
        WHERE sa.student_id = ?
      `;
      const sessionParams: any[] = [studentId];

      if (month) {
        sessionSql += " AND strftime('%Y-%m', sa.date) = ?";
        sessionParams.push(month);
      }
      if (from) {
        sessionSql += " AND sa.date >= ?";
        sessionParams.push(from);
      }
      if (to) {
        sessionSql += " AND sa.date <= ?";
        sessionParams.push(to);
      }

      sessionSql += " ORDER BY sa.date DESC, sc.start_time ASC";

      if (!month && !from && !to) {
        sessionSql += " LIMIT 100";
      }

      const session_items = db.query(sessionSql).all(...sessionParams);
      return c.json({ items, session_items });
    }
    return c.json({ items });
  };

  const getClassAttendanceHandler = async (c: any) => {
    const user = c.get("user");
    const classId = c.req.query("class_id");
    const dateParam = c.req.query("date");
    const scheduleId = c.req.query("schedule_id");

    const now = getNow();
    const todayStr = getWibDateTimeParts(now).current_date_wib;
    const date = dateParam || todayStr;

    if (scheduleId) {
      const authResult = authorizeScheduleSession(db, user, scheduleId);
      if (!authResult.ok) {
        return c.json(
          {
            error: {
              code: authResult.code,
              message: authResult.message,
            },
          },
          authResult.status
        );
      }

      const schedule = authResult.schedule;
      const effectiveClassId = schedule.class_id;
      const session_window = evaluateSessionWindow(schedule, date, now);

      const items = db
        .query(
          `SELECT s.id as student_id, s.nis, s.full_name as student_name,
                  sa.id as attendance_id,
                  ? as schedule_id,
                  COALESCE(sa.status, lr.leave_type) as status,
                  NULL as check_in_time,
                  NULL as check_out_time,
                  CASE
                    WHEN sa.status = 'HADIR' THEN sa.notes
                    ELSE COALESCE(NULLIF(TRIM(sa.notes), ''), lr.reason)
                  END as notes,
                  lr.id as approved_leave_id,
                  lr.leave_type as approved_leave_type,
                  lr.reason as approved_leave_reason
           FROM students s
           LEFT JOIN session_attendances sa ON s.id = sa.student_id AND sa.schedule_id = ? AND sa.date = ?
           LEFT JOIN leave_requests lr ON lr.id = (
             SELECT lr2.id
             FROM leave_requests lr2
             WHERE lr2.student_id = s.id
               AND lr2.status = 'APPROVED'
               AND lr2.start_date <= ?
               AND lr2.end_date >= ?
             ORDER BY lr2.reviewed_at DESC, lr2.created_at DESC, lr2.rowid DESC
             LIMIT 1
           )
           WHERE s.class_id = ? AND s.is_active = 1
           ORDER BY s.full_name ASC`
        )
        .all(scheduleId, scheduleId, date, date, date, effectiveClassId);

      return c.json({
        class_id: effectiveClassId,
        date,
        schedule,
        session_window,
        items,
      });
    }

    if (!classId) {
      return c.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Parameter class_id wajib disertakan.",
          },
        },
        400
      );
    }

    if (user.role === Role.TEACHER) {
      const cls = db
        .query("SELECT homeroom_teacher_id FROM classes WHERE id = ?")
        .get(classId) as { homeroom_teacher_id: string | null } | null;

      if (!cls || cls.homeroom_teacher_id !== user.id) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "Anda bukan wali kelas dari kelas ini.",
            },
          },
          403
        );
      }
    }

    const items = db
      .query(
        `SELECT s.id as student_id, s.nis, s.full_name as student_name,
                a.id as attendance_id,
                COALESCE(a.status, lr.leave_type) as status,
                a.check_in_time, a.check_out_time,
                CASE
                  WHEN a.status = 'HADIR' THEN a.notes
                  ELSE COALESCE(NULLIF(TRIM(a.notes), ''), lr.reason)
                END as notes,
                lr.id as approved_leave_id,
                lr.leave_type as approved_leave_type,
                lr.reason as approved_leave_reason
         FROM students s
         LEFT JOIN attendances a ON s.id = a.student_id AND a.date = ?
         LEFT JOIN leave_requests lr ON lr.id = (
           SELECT lr2.id
           FROM leave_requests lr2
           WHERE lr2.student_id = s.id
             AND lr2.status = 'APPROVED'
             AND lr2.start_date <= ?
             AND lr2.end_date >= ?
           ORDER BY lr2.reviewed_at DESC, lr2.created_at DESC, lr2.rowid DESC
           LIMIT 1
         )
         WHERE s.class_id = ? AND s.is_active = 1
         ORDER BY s.full_name ASC`
      )
      .all(date, date, date, classId);

    return c.json({
      class_id: classId,
      date,
      items,
    });
  };

  const postBulkAttendanceHandler = async (c: any) => {
    const user = c.get("user");
    const rawBody = await c.req.json().catch(() => null);
    const parsed = BulkAttendanceRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Format data presensi massal tidak valid.",
          },
        },
        400
      );
    }

    const { date, attendances, schedule_id } = parsed.data;
    const notifyGuardians = parsed.data.notify_guardians ?? true;

    if (!schedule_id) {
      return c.json(
        {
          error: {
            code: "SUBJECT_TEACHER_ONLY",
            message:
              "Presensi hanya dapat diisi oleh guru pengampu berdasarkan jam pelajaran (schedule_id wajib disertakan).",
          },
        },
        403
      );
    }

    const authResult = authorizeScheduleSession(db, user, schedule_id);
    if (!authResult.ok) {
      return c.json(
        {
          error: {
            code: authResult.code,
            message: authResult.message,
          },
        },
        authResult.status
      );
    }

    const authorizedSchedule = authResult.schedule;
    const sessionWindow = evaluateSessionWindow(authorizedSchedule, date, getNow());
    if (!sessionWindow.can_submit) {
      return c.json(
        {
          error: {
            code: "ATTENDANCE_WINDOW_CLOSED",
            message: sessionWindow.reason,
          },
          session_window: sessionWindow,
        },
        403
      );
    }

    const targetClassId = authorizedSchedule.class_id;

    // Validasi atomik: seluruh student_id harus siswa aktif di kelas jadwal terkait
    const requestedStudentIds = Array.from(
      new Set(attendances.map((item) => item.student_id))
    );
    if (requestedStudentIds.length > 0) {
      const placeholders = requestedStudentIds.map(() => "?").join(", ");
      const validStudents = db
        .query(
          `SELECT id FROM students WHERE class_id = ? AND is_active = 1 AND id IN (${placeholders})`
        )
        .all(targetClassId, ...requestedStudentIds) as { id: string }[];
      const validSet = new Set(validStudents.map((s) => s.id));
      const unauthorizedIds = requestedStudentIds.filter((id) => !validSet.has(id));
      if (unauthorizedIds.length > 0) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN_STUDENT_ACCESS",
              message:
                "Terdapat siswa di luar kelas jadwal pelajaran ini atau siswa tidak aktif.",
            },
          },
          403
        );
      }
    }

    const upsertDailyStmt = db.prepare(`
      INSERT INTO attendances (id, student_id, class_id, date, status, notes, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, date) DO UPDATE SET
        status = excluded.status,
        notes = excluded.notes,
        recorded_by = excluded.recorded_by
    `);

    const upsertSessionStmt = db.prepare(`
      INSERT INTO session_attendances (id, schedule_id, student_id, class_id, date, status, notes, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(schedule_id, student_id, date) DO UPDATE SET
        status = excluded.status,
        notes = excluded.notes,
        recorded_by = excluded.recorded_by
    `);

    const queryStudentSessionStatuses = db.prepare(`
      SELECT status, notes
      FROM session_attendances
      WHERE student_id = ? AND date = ?
    `);

    const notifications: CreateNotificationParams[] = [];
    const absentContactsRaw: AbsentStudentContact[] = [];

    const runBulk = db.transaction(() => {
      for (const item of attendances) {
        const trimmedNotes = item.notes?.trim() ? item.notes.trim() : null;

        if (authorizedSchedule && schedule_id) {
          const sessionId = `satt_${crypto.randomUUID().slice(0, 10)}`;
          upsertSessionStmt.run(
            sessionId,
            schedule_id,
            item.student_id,
            targetClassId,
            date,
            item.status,
            trimmedNotes,
            user.id
          );

          // Auto-roll-up ke rekap harian TU (ALPA > SAKIT > IZIN > HADIR)
          const sessionRows = queryStudentSessionStatuses.all(item.student_id, date) as {
            status: string;
            notes: string | null;
          }[];

          let rolledUp = { status: item.status as string, notes: trimmedNotes };
          if (sessionRows.length > 0) {
            const sorted = [...sessionRows].sort((a, b) => {
              const rankDiff =
                (SESSION_ROLLUP_PRIORITY[a.status] ?? 9) -
                (SESSION_ROLLUP_PRIORITY[b.status] ?? 9);
              if (rankDiff !== 0) return rankDiff;
              const aHasNotes = a.notes && a.notes.trim() ? 0 : 1;
              const bHasNotes = b.notes && b.notes.trim() ? 0 : 1;
              return aHasNotes - bHasNotes;
            });
            rolledUp = {
              status: sorted[0].status,
              notes: sorted[0].notes?.trim() ? sorted[0].notes.trim() : null,
            };
          }

          const dailyId = `att_${crypto.randomUUID().slice(0, 10)}`;
          upsertDailyStmt.run(
            dailyId,
            item.student_id,
            targetClassId,
            date,
            rolledUp.status,
            rolledUp.notes,
            user.id
          );
        } else {
          const id = `att_${crypto.randomUUID().slice(0, 10)}`;
          upsertDailyStmt.run(
            id,
            item.student_id,
            targetClassId,
            date,
            item.status,
            trimmedNotes,
            user.id
          );
        }

        if (item.status !== "HADIR") {
          const student = db
            .query("SELECT full_name FROM students WHERE id = ?")
            .get(item.student_id) as { full_name: string } | null;

          const guardians = db
            .query(
              `SELECT u.id, u.name, u.phone
               FROM guardian_students gs
               JOIN users u ON gs.guardian_id = u.id
               WHERE gs.student_id = ?
               ORDER BY gs.is_primary DESC, u.name ASC`
            )
            .all(item.student_id) as {
              id: string;
              name: string;
              phone: string | null;
            }[];

          absentContactsRaw.push({
            student_id: item.student_id,
            student_name: student?.full_name || "Siswa",
            status: item.status as AttendanceStatus,
            notes: trimmedNotes,
            guardians: guardians.map((g) => ({
              id: g.id,
              name: g.name,
              phone: g.phone ?? null,
            })),
          });

          if (notifyGuardians) {
            let formattedDate = date;
            try {
              formattedDate = new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                day: "numeric",
                month: "short",
                year: "numeric",
              }).format(new Date(`${date}T00:00:00+07:00`));
            } catch {
              formattedDate = date;
            }

            const studentName = student?.full_name || "Siswa";
            const notesPart = trimmedNotes ? ` (${trimmedNotes})` : "";
            const sessionPart = authorizedSchedule
              ? ` pada pelajaran ${authorizedSchedule.subject} (${authorizedSchedule.start_time} - ${authorizedSchedule.end_time} WIB),`
              : "";

            let title = "Pemberitahuan Presensi";
            let body = `Presensi ${studentName}${sessionPart ? sessionPart : " pada tanggal"} ${formattedDate}: ${item.status}${notesPart}.`;

            if (item.status === AttendanceStatus.ALPA) {
              title = "Pemberitahuan Ketidakhadiran";
              body = authorizedSchedule
                ? `Ananda ${studentName} tercatat tidak hadir (Alpa) pada pelajaran ${authorizedSchedule.subject} (${authorizedSchedule.start_time} - ${authorizedSchedule.end_time} WIB), ${formattedDate}${notesPart}. Mohon konfirmasi atau kirim keterangan izin melalui aplikasi NeoSchola.`
                : `Ananda ${studentName} tercatat tidak hadir (Alpa) pada ${formattedDate}${notesPart}. Mohon konfirmasi atau kirim keterangan izin melalui aplikasi NeoSchola.`;
            } else if (item.status === AttendanceStatus.SAKIT) {
              title = "Pemberitahuan Presensi (Sakit)";
              body = authorizedSchedule
                ? `Ananda ${studentName} tercatat Sakit pada pelajaran ${authorizedSchedule.subject} (${authorizedSchedule.start_time} - ${authorizedSchedule.end_time} WIB), ${formattedDate}${notesPart}. Semoga ananda lekas sembuh.`
                : `Ananda ${studentName} tercatat Sakit pada ${formattedDate}${notesPart}. Semoga ananda lekas sembuh.`;
            } else if (item.status === AttendanceStatus.IZIN) {
              title = "Pemberitahuan Presensi (Izin)";
              body = authorizedSchedule
                ? `Ananda ${studentName} tercatat Izin pada pelajaran ${authorizedSchedule.subject} (${authorizedSchedule.start_time} - ${authorizedSchedule.end_time} WIB), ${formattedDate}${notesPart}. Terima kasih atas pemberitahuannya.`
                : `Ananda ${studentName} tercatat Izin pada ${formattedDate}${notesPart}. Terima kasih atas pemberitahuannya.`;
            }

            for (const g of guardians) {
              notifications.push({
                userId: g.id,
                title,
                body,
                type: NotificationType.PRESENSI,
                referenceId: item.student_id,
              });
            }
          }
        }
      }
    });

    runBulk();

    if (notifications.length > 0) {
      createNotifications(db, notifications);
    }

    const statusOrder: Record<string, number> = {
      ALPA: 0,
      SAKIT: 1,
      IZIN: 2,
      HADIR: 3,
    };
    const absentContacts = [...absentContactsRaw].sort(
      (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
    );

    return c.json({
      success: true,
      recorded_count: attendances.length,
      notified_count: notifications.length,
      absent_contacts: absentContacts,
    });
  };

  const getAttendanceSummaryHandler = async (c: any) => {
    const user = c.get("user");
    const todayWib = getWibDateTimeParts(getNow()).current_date_wib;

    let totalStudents = 0;
    let rows: { date: string; status: string }[] = [];

    if (user.role === Role.TEACHER) {
      const studentCount = db
        .query(
          `SELECT COUNT(*) as count
           FROM students s
           JOIN classes c ON s.class_id = c.id
           WHERE s.is_active = 1 AND c.homeroom_teacher_id = ?`
        )
        .get(user.id) as { count: number };
      totalStudents = studentCount.count;

      rows = db
        .query(
          `SELECT a.date, a.status
           FROM attendances a
           JOIN classes c ON a.class_id = c.id
           WHERE c.homeroom_teacher_id = ?
           ORDER BY a.date ASC`
        )
        .all(user.id) as { date: string; status: string }[];
    } else {
      // ADMIN
      const studentCount = db
        .query(
          `SELECT COUNT(*) as count
           FROM students s
           WHERE s.is_active = 1`
        )
        .get() as { count: number };
      totalStudents = studentCount.count;

      rows = db
        .query(
          `SELECT a.date, a.status
           FROM attendances a
           ORDER BY a.date ASC`
        )
        .all() as { date: string; status: string }[];
    }

    const summary = buildStaffAttendanceSummary(rows, totalStudents, todayWib);
    return c.json(summary);
  };

  const getAttendanceExportHandler = async (c: any) => {
    const user = c.get("user");
    const monthParam = c.req.query("month");
    const classIdParam = c.req.query("class_id");

    const defaultMonth = getWibDateTimeParts(getNow()).current_date_wib.slice(0, 7);
    const month = monthParam ? String(monthParam).trim() : defaultMonth;

    if (!MONTH_PARAM_REGEX.test(month)) {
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

    if (user.role === Role.TEACHER && classIdParam) {
      const cls = db
        .query("SELECT id, homeroom_teacher_id FROM classes WHERE id = ?")
        .get(classIdParam) as { id: string; homeroom_teacher_id: string | null } | null;

      if (!cls || cls.homeroom_teacher_id !== user.id) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "Anda bukan wali kelas dari kelas ini.",
            },
          },
          403
        );
      }
    }

    const whereClauses = ["s.is_active = 1"];
    const params: any[] = [month];

    if (classIdParam) {
      whereClauses.push("s.class_id = ?");
      params.push(classIdParam);
    } else if (user.role === Role.TEACHER) {
      whereClauses.push("c.homeroom_teacher_id = ?");
      params.push(user.id);
    }

    const sql = `
      SELECT
        s.nis,
        s.nisn,
        s.full_name,
        c.name AS class_name,
        COALESCE(SUM(CASE WHEN a.status = 'HADIR' THEN 1 ELSE 0 END), 0) AS hadir,
        COALESCE(SUM(CASE WHEN a.status = 'SAKIT' THEN 1 ELSE 0 END), 0) AS sakit,
        COALESCE(SUM(CASE WHEN a.status = 'IZIN' THEN 1 ELSE 0 END), 0) AS izin,
        COALESCE(SUM(CASE WHEN a.status = 'ALPA' THEN 1 ELSE 0 END), 0) AS alpa
      FROM students s
      JOIN classes c ON s.class_id = c.id
      LEFT JOIN attendances a
        ON a.student_id = s.id AND strftime('%Y-%m', a.date) = ?
      WHERE ${whereClauses.join(" AND ")}
      GROUP BY s.id, s.nis, s.nisn, s.full_name, c.name
      ORDER BY c.name ASC, s.full_name ASC
    `;

    const rawRows = db.query(sql).all(...params) as {
      nis: string;
      nisn: string;
      full_name: string;
      class_name: string;
      hadir: number;
      sakit: number;
      izin: number;
      alpa: number;
    }[];

    let sumHadir = 0;
    let sumSakit = 0;
    let sumIzin = 0;
    let sumAlpa = 0;

    const exportRows = rawRows.map((r) => {
      const hadir = Number(r.hadir) || 0;
      const sakit = Number(r.sakit) || 0;
      const izin = Number(r.izin) || 0;
      const alpa = Number(r.alpa) || 0;
      const total = hadir + sakit + izin + alpa;
      const pct = total > 0 ? Math.round((hadir / total) * 1000) / 10 : 0;

      sumHadir += hadir;
      sumSakit += sakit;
      sumIzin += izin;
      sumAlpa += alpa;

      return {
        nis: r.nis,
        nisn: r.nisn,
        full_name: r.full_name,
        class_name: r.class_name,
        hadir,
        sakit,
        izin,
        alpa,
        total_hari: total,
        kehadiran_pct: pct,
      };
    });

    const grandTotal = sumHadir + sumSakit + sumIzin + sumAlpa;
    const grandPct =
      grandTotal > 0 ? Math.round((sumHadir / grandTotal) * 1000) / 10 : 0;

    const buffer = await buildWorkbookBuffer({
      sheetName: `Presensi ${month}`,
      columns: [
        { header: "NIS", key: "nis", width: 14 },
        { header: "NISN", key: "nisn", width: 16 },
        { header: "Nama Siswa", key: "full_name", width: 26 },
        { header: "Kelas", key: "class_name", width: 14 },
        { header: "Hadir", key: "hadir", width: 10, numFmt: "#,##0" },
        { header: "Sakit", key: "sakit", width: 10, numFmt: "#,##0" },
        { header: "Izin", key: "izin", width: 10, numFmt: "#,##0" },
        { header: "Alpa", key: "alpa", width: 10, numFmt: "#,##0" },
        { header: "Total Hari", key: "total_hari", width: 12, numFmt: "#,##0" },
        { header: "Kehadiran (%)", key: "kehadiran_pct", width: 15, numFmt: "0.0" },
      ],
      rows: exportRows,
      summaryRow: {
        nis: "TOTAL",
        nisn: "",
        full_name: `${exportRows.length} Siswa`,
        class_name: "",
        hadir: sumHadir,
        sakit: sumSakit,
        izin: sumIzin,
        alpa: sumAlpa,
        total_hari: grandTotal,
        kehadiran_pct: grandPct,
      },
    });

    return c.body(buffer, 200, {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="rekap-presensi-${month}.xlsx"`,
    });
  };

  // Support both direct mount and sub-app path prefixes
  router.get("/", requireAuth(db), getAttendanceHandler);
  router.get("/api/attendance", requireAuth(db), getAttendanceHandler);

  router.get(
    "/export",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getAttendanceExportHandler
  );
  router.get(
    "/api/attendance/export",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getAttendanceExportHandler
  );

  router.get(
    "/summary",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getAttendanceSummaryHandler
  );
  router.get(
    "/api/attendance/summary",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getAttendanceSummaryHandler
  );

  router.get(
    "/class",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getClassAttendanceHandler
  );
  router.get(
    "/api/attendance/class",
    requireAuth(db),
    requireRole(Role.TEACHER, Role.ADMIN),
    getClassAttendanceHandler
  );

  router.post(
    "/bulk",
    requireAuth(db),
    requireRole(Role.TEACHER),
    postBulkAttendanceHandler
  );
  router.post(
    "/api/attendance/bulk",
    requireAuth(db),
    requireRole(Role.TEACHER),
    postBulkAttendanceHandler
  );

  return router;
}
