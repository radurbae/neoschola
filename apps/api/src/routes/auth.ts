import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import {
  AdminResetPasswordRequestSchema,
  ChangePasswordRequestSchema,
  LoginRequestSchema,
  Role,
} from "@neoschola/shared";
import type { AppEnv } from "../app";
import { getSchoolConfig } from "../db/schema";
import { hashPassword, verifyPassword, signJwt } from "../lib/auth";
import { requireAuth, requireRole } from "../middleware/auth";
import { recordAudit } from "../lib/audit";

export function createAuthRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  const loginHandler = async (c: any) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = LoginRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Format data login tidak valid.",
          },
        },
        400
      );
    }

    const { email, password } = parsed.data;

    const user = db
      .query(
        `SELECT id, email, password_hash, password_salt, name, role, phone, avatar_url,
                COALESCE(is_active, 1) AS is_active, created_at, updated_at
         FROM users
         WHERE email = ?`
      )
      .get(email) as {
      id: string;
      email: string;
      password_hash: string;
      password_salt: string;
      name: string;
      role: Role;
      phone: string | null;
      avatar_url: string | null;
      is_active: number;
      created_at: string;
      updated_at: string;
    } | null;

    if (!user) {
      return c.json(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Email atau kata sandi tidak cocok.",
          },
        },
        401
      );
    }

    const isMatch = await verifyPassword(password, user.password_hash, user.password_salt);
    if (!isMatch) {
      return c.json(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Email atau kata sandi tidak cocok.",
          },
        },
        401
      );
    }

    if (user.is_active === 0) {
      return c.json(
        {
          error: {
            code: "ACCOUNT_INACTIVE",
            message: "Akun Anda sedang dinonaktifkan oleh admin sekolah.",
          },
        },
        403
      );
    }

    const token = await signJwt({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const userProfile = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      phone: user.phone ?? null,
      avatar_url: user.avatar_url ?? null,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };

    return c.json({
      token,
      user: userProfile,
    });
  };

  const meHandler = async (c: any) => {
    const user = c.get("user");

    if (user.role === Role.GUARDIAN) {
      const studentRows = db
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
        .all(user.id) as any[];

      const students = studentRows.map((s) => ({
        ...s,
        is_active: Boolean(s.is_active),
      }));

      return c.json({
        user,
        students,
        school: getSchoolConfig(db),
      });
    }

    if (user.role === Role.TEACHER) {
      const classes = db
        .query(
          `SELECT id, name, grade_level, academic_year, homeroom_teacher_id, created_at
           FROM classes
           WHERE COALESCE(is_active, 1) = 1
             AND (homeroom_teacher_id = ?
                  OR id IN (SELECT DISTINCT class_id FROM schedules WHERE teacher_id = ?))
           ORDER BY grade_level ASC, name ASC`
        )
        .all(user.id, user.id);

      return c.json({
        user,
        classes,
        school: getSchoolConfig(db),
      });
    }

    if (user.role === Role.ADMIN) {
      const classes = db
        .query(
          `SELECT id, name, grade_level, academic_year, homeroom_teacher_id, created_at
           FROM classes
           WHERE COALESCE(is_active, 1) = 1
           ORDER BY grade_level ASC, name ASC`
        )
        .all();

      return c.json({
        user,
        classes,
        school: getSchoolConfig(db),
      });
    }

    return c.json({ user, school: getSchoolConfig(db) });
  };

  const changePasswordHandler = async (c: any) => {
    const authUser = c.get("user");
    const rawBody = await c.req.json().catch(() => null);
    const parsed = ChangePasswordRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.errors[0]?.message ||
              "Format perubahan kata sandi tidak valid.",
          },
        },
        400
      );
    }

    const { current_password, new_password } = parsed.data;
    if (current_password === new_password) {
      return c.json(
        {
          error: {
            code: "SAME_PASSWORD",
            message: "Kata sandi baru tidak boleh sama dengan kata sandi saat ini.",
          },
        },
        400
      );
    }

    const record = db
      .query(
        "SELECT id, password_hash, password_salt FROM users WHERE id = ?"
      )
      .get(authUser.id) as {
      id: string;
      password_hash: string;
      password_salt: string;
    } | null;

    if (!record) {
      return c.json(
        {
          error: {
            code: "USER_NOT_FOUND",
            message: "Akun pengguna tidak ditemukan.",
          },
        },
        404
      );
    }

    const isMatch = await verifyPassword(
      current_password,
      record.password_hash,
      record.password_salt
    );
    if (!isMatch) {
      return c.json(
        {
          error: {
            code: "INVALID_CURRENT_PASSWORD",
            message: "Kata sandi saat ini tidak cocok.",
          },
        },
        401
      );
    }

    const { hash, salt } = await hashPassword(new_password);
    db.transaction(() => {
      db.query(
        `UPDATE users
         SET password_hash = ?, password_salt = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(hash, salt, authUser.id);
      recordAudit(db, authUser.id, "PASSWORD_CHANGE", authUser.id);
    })();

    return c.json({
      ok: true,
      message: "Kata sandi berhasil diperbarui.",
    });
  };

  const adminResetPasswordHandler = async (c: any) => {
    const rawBody = await c.req.json().catch(() => null);
    const parsed = AdminResetPasswordRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.errors[0]?.message ||
              "Format reset kata sandi tidak valid.",
          },
        },
        400
      );
    }

    const { user_id, email, new_password } = parsed.data;
    const target = user_id
      ? (db
          .query("SELECT id, email, name, role FROM users WHERE id = ?")
          .get(user_id) as {
          id: string;
          email: string;
          name: string;
          role: Role;
        } | null)
      : (db
          .query("SELECT id, email, name, role FROM users WHERE email = ?")
          .get(email!) as {
          id: string;
          email: string;
          name: string;
          role: Role;
        } | null);

    if (!target) {
      return c.json(
        {
          error: {
            code: "USER_NOT_FOUND",
            message: "Akun pengguna target tidak ditemukan.",
          },
        },
        404
      );
    }

    const { hash, salt } = await hashPassword(new_password);
    db.transaction(() => {
      db.query(
        `UPDATE users
         SET password_hash = ?, password_salt = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(hash, salt, target.id);
      recordAudit(db, c.get("user").id, "PASSWORD_RESET", target.id);
    })();

    return c.json({
      ok: true,
      user: target,
      message: `Kata sandi untuk ${target.name} berhasil diatur ulang.`,
    });
  };

  // Support both direct mount and sub-app path prefixes
  router.post("/login", loginHandler);
  router.post("/api/auth/login", loginHandler);

  router.get("/me", requireAuth(db), meHandler);
  router.get("/api/auth/me", requireAuth(db), meHandler);

  router.post("/change-password", requireAuth(db), changePasswordHandler);
  router.post("/api/auth/change-password", requireAuth(db), changePasswordHandler);

  router.post(
    "/reset-password",
    requireAuth(db),
    requireRole(Role.ADMIN),
    adminResetPasswordHandler
  );
  router.post(
    "/api/auth/reset-password",
    requireAuth(db),
    requireRole(Role.ADMIN),
    adminResetPasswordHandler
  );

  return router;
}
