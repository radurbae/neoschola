import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { signJwt } from "../src/lib/auth";

describe("Better Auth Sessions & Revocation", () => {
  let db: ReturnType<typeof createDatabase>;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = createDatabase({ inMemory: true });
    ensureSchema(db);
    await seedDatabase(db, { force: true });
    app = createApp(db, {
      loginRateLimit: { windowMs: 60_000, max: 100 },
      writeRateLimit: { windowMs: 60_000, max: 500 },
    });
  });

  afterEach(() => {
    db.close();
  });

  async function login(email: string, password: string) {
    return app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  }

  it("supports case-insensitive email login and creates a DB-backed Better Auth session", async () => {
    const res = await login("WALI.BUDI@NEOSCHOLA.DEMO", "neoschola123");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(typeof data.token).toBe("string");
    expect(data.user.id).toBe("usr_budi");

    const sessionRow = db
      .query(`SELECT id, userId FROM "session" WHERE "userId" = ?`)
      .get("usr_budi") as { id: string; userId: string } | null;
    expect(sessionRow?.userId).toBe("usr_budi");

    const meRes = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    expect(meRes.status).toBe(200);
    const me = await meRes.json();
    expect(me.user.id).toBe("usr_budi");
  });

  it("revokes the session immediately on POST /api/auth/logout", async () => {
    const loginRes = await login("wali.budi@neoschola.demo", "neoschola123");
    const { token } = await loginRes.json();

    const logoutRes = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meAfterLogout.status).toBe(401);
  });

  it("revokes other sessions on change-password while keeping the active session alive", async () => {
    const login1 = await (await login("wali.budi@neoschola.demo", "neoschola123")).json();
    const login2 = await (await login("wali.budi@neoschola.demo", "neoschola123")).json();

    const changeRes = await app.request("/api/auth/change-password", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${login1.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        current_password: "neoschola123",
        new_password: "NewPassword2026!",
      }),
    });
    expect(changeRes.status).toBe(200);

    // Current session stays valid
    const me1 = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${login1.token}` },
    });
    expect(me1.status).toBe(200);

    // Other device session is revoked
    const me2 = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${login2.token}` },
    });
    expect(me2.status).toBe(401);

    // Old password rejected, new password accepted
    expect((await login("wali.budi@neoschola.demo", "neoschola123")).status).toBe(401);
    expect((await login("wali.budi@neoschola.demo", "NewPassword2026!")).status).toBe(200);
  });

  it("revokes all target sessions on admin reset-password (case-insensitive email)", async () => {
    const adminLogin = await (await login("admin.tu@neoschola.demo", "neoschola123")).json();
    const teacherLogin = await (await login("guru.ani@neoschola.demo", "neoschola123")).json();

    const resetRes = await app.request("/api/auth/reset-password", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminLogin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: "GURU.ANI@NEOSCHOLA.DEMO",
        new_password: "ResetPassword2026!",
      }),
    });
    expect(resetRes.status).toBe(200);

    const teacherMe = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${teacherLogin.token}` },
    });
    expect(teacherMe.status).toBe(401);

    expect((await login("guru.ani@neoschola.demo", "ResetPassword2026!")).status).toBe(200);
  });

  it("revokes all sessions on teacher deactivation and teacher reset-password", async () => {
    const adminLogin = await (await login("admin.tu@neoschola.demo", "neoschola123")).json();
    const teacherLogin = await (await login("guru.ani@neoschola.demo", "neoschola123")).json();

    // Teacher password reset revokes existing session
    const resetRes = await app.request("/api/teachers/usr_ani/reset-password", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    expect(resetRes.status).toBe(200);
    const { temporary_password } = await resetRes.json();

    expect(
      (
        await app.request("/api/auth/me", {
          headers: { Authorization: `Bearer ${teacherLogin.token}` },
        })
      ).status
    ).toBe(401);

    // Login with new temporary password succeeds
    const teacherLogin2 = await (
      await login("guru.ani@neoschola.demo", temporary_password)
    ).json();
    expect(teacherLogin2.token).toBeTruthy();

    // Deactivating teacher revokes active session
    const deactivateRes = await app.request("/api/teachers/usr_ani", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminLogin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ is_active: false }),
    });
    expect(deactivateRes.status).toBe(200);

    const remainingSessions = db
      .query(`SELECT COUNT(*) AS count FROM "session" WHERE "userId" = ?`)
      .get("usr_ani") as { count: number };
    expect(remainingSessions.count).toBe(0);

    expect(
      (
        await app.request("/api/auth/me", {
          headers: { Authorization: `Bearer ${teacherLogin2.token}` },
        })
      ).status
    ).toBe(401);
  });

  it("rejects forged stateless JWTs not backed by a Better Auth session", async () => {
    const legacyJwt = await signJwt({
      sub: "usr_budi",
      email: "wali.budi@neoschola.demo",
      role: "GUARDIAN",
    });

    const meRes = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${legacyJwt}` },
    });
    expect(meRes.status).toBe(401);
  });
});
