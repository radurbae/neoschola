import type { Context, Next } from "hono";
import type { Database } from "bun:sqlite";
import { getBetterAuth, revokeAllUserSessions } from "../lib/betterAuth";
import { Role, type User } from "@neoschola/shared";

export type AuthContext = Context<{
  Variables: {
    user: User;
    sessionId?: string;
  };
}>;

export function requireAuth(db: Database) {
  return async (c: AuthContext, next: Next) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "api.auth.sessionInvalid",
          },
        },
        401
      );
    }

    const auth = getBetterAuth(db);
    const sessionData = await auth.api
      .getSession({ headers: new Headers({ Authorization: authHeader }) })
      .catch(() => null);

    if (!sessionData?.user?.id || !sessionData?.session?.id) {
      return c.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "api.auth.tokenExpired",
          },
        },
        401
      );
    }

    const userRow = db
      .query(
        "SELECT id, email, name, role, phone, avatar_url, COALESCE(is_active, 1) AS is_active, created_at, updated_at FROM users WHERE id = ?"
      )
      .get(sessionData.user.id) as (Omit<User, "is_active"> & { is_active: number }) | null;

    if (!userRow) {
      return c.json(
        {
          error: {
            code: "USER_NOT_FOUND",
            message: "api.auth.userMissing",
          },
        },
        401
      );
    }

    if (userRow.is_active === 0) {
      revokeAllUserSessions(db, userRow.id);
      return c.json(
        {
          error: {
            code: "ACCOUNT_INACTIVE",
            message: "api.auth.accountDisabled",
          },
        },
        401
      );
    }

    const user: User = {
      ...userRow,
      is_active: Boolean(userRow.is_active),
    };

    c.set("user", user);
    c.set("sessionId", sessionData.session.id);
    await next();
  };
}

export function requireRole(...roles: Role[]) {
  return async (c: AuthContext, next: Next) => {
    const user = c.get("user");
    if (!user || !roles.includes(user.role)) {
      return c.json(
        {
          error: {
            code: "FORBIDDEN_ROLE",
            message: "api.auth.forbidden",
          },
        },
        403
      );
    }
    await next();
  };
}

export function assertStudentAccess(
  db: Database,
  user: User,
  studentId: string
): { allowed: boolean; reason?: string } {
  if (user.role === Role.ADMIN) {
    return { allowed: true };
  }

  if (user.role === Role.GUARDIAN) {
    const row = db
      .query(
        "SELECT 1 FROM guardian_students WHERE guardian_id = ? AND student_id = ?"
      )
      .get(user.id, studentId);
    if (!row) {
      return {
        allowed: false,
        reason: "api.access.guardianOwnChild",
      };
    }
    return { allowed: true };
  }

  if (user.role === Role.TEACHER) {
    const student = db
      .query("SELECT class_id FROM students WHERE id = ?")
      .get(studentId) as { class_id: string } | null;

    if (!student) {
      return { allowed: false, reason: "api.common.studentNotFound" };
    }

    const classRow = db
      .query("SELECT 1 FROM classes WHERE id = ? AND homeroom_teacher_id = ?")
      .get(student.class_id, user.id);

    if (!classRow) {
      return {
        allowed: false,
        reason: "api.access.homeroomClassesOnly",
      };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: "api.access.unknownRole" };
}
