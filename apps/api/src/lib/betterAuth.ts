import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import type { Database } from "bun:sqlite";
import { getJwtSecret, hashPassword, verifyPassword } from "./auth";

const SESSION_EXPIRES_IN_SECONDS = 7 * 86400; // 7 days
const SESSION_UPDATE_AGE_SECONDS = 86400; // 1 day

function encodePassword(salt: string, hash: string): string {
  return `${salt}:${hash}`;
}

function decodePassword(stored: string): { salt: string; hash: string } | null {
  const sep = stored.indexOf(":");
  if (sep <= 0 || sep === stored.length - 1) return null;
  return {
    salt: stored.slice(0, sep),
    hash: stored.slice(sep + 1),
  };
}

function createBetterAuthInstance(db: Database) {
  return betterAuth({
    database: db,
    secret: getJwtSecret(),
    baseURL:
      process.env.BETTER_AUTH_URL ||
      process.env.API_BASE_URL ||
      "http://localhost:3001",
    basePath: "/api/auth",
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      password: {
        hash: async (password: string) => {
          const { hash, salt } = await hashPassword(password);
          return encodePassword(salt, hash);
        },
        verify: async ({ hash, password }: { hash: string; password: string }) => {
          const decoded = decodePassword(hash);
          if (!decoded) return false;
          return verifyPassword(password, decoded.hash, decoded.salt);
        },
      },
    },
    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
    },
    plugins: [bearer()],
    logger: {
      level: "error",
    },
  });
}

export type BetterAuthInstance = ReturnType<typeof createBetterAuthInstance>;

const authCache = new WeakMap<Database, BetterAuthInstance>();

export function getBetterAuth(db: Database): BetterAuthInstance {
  let instance = authCache.get(db);
  if (!instance) {
    instance = createBetterAuthInstance(db);
    authCache.set(db, instance);
  }
  return instance;
}

export interface SyncableUserRow {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  password_hash: string;
  password_salt: string;
}

/**
 * Keeps Better Auth's `user` and credential `account` rows synced with NeoSchola's
 * canonical `users` table (preserving existing IDs, FKs, PBKDF2 hashes, and Excel imports).
 */
export function syncUserToBetterAuth(db: Database, user: SyncableUserRow): void {
  const normalizedEmail = user.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const encodedPassword = encodePassword(user.password_salt, user.password_hash);
  const accountRowId = `cred_${user.id}`;

  db.run(
    `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
     VALUES (?, ?, ?, 1, ?, ?, ?)
     ON CONFLICT("id") DO UPDATE SET
       "name" = excluded."name",
       "email" = excluded."email",
       "image" = excluded."image",
       "updatedAt" = excluded."updatedAt"`,
    [user.id, user.name, normalizedEmail, user.avatar_url ?? null, now, now]
  );

  db.run(
    `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
     VALUES (?, ?, 'credential', ?, ?, ?, ?)
     ON CONFLICT("id") DO UPDATE SET
       "password" = excluded."password",
       "updatedAt" = excluded."updatedAt"`,
    [accountRowId, user.id, user.id, encodedPassword, now, now]
  );
}

export function revokeAllUserSessions(db: Database, userId: string): void {
  db.run(`DELETE FROM "session" WHERE "userId" = ?`, [userId]);
}

export function revokeOtherUserSessions(
  db: Database,
  userId: string,
  keepSessionId?: string | null
): void {
  if (!keepSessionId) {
    revokeAllUserSessions(db, userId);
    return;
  }
  db.run(`DELETE FROM "session" WHERE "userId" = ? AND "id" != ?`, [
    userId,
    keepSessionId,
  ]);
}

/**
 * Creates a real Better Auth DB session for an existing user in `users`.
 * Used by tests instead of forging stateless JWTs.
 */
export function createSessionTokenForUser(db: Database, userId: string): string {
  const row = db
    .query(
      `SELECT id, email, name, avatar_url, password_hash, password_salt
       FROM users
       WHERE id = ?`
    )
    .get(userId) as SyncableUserRow | null;

  const now = new Date().toISOString();
  if (row) {
    syncUserToBetterAuth(db, row);
  } else {
    db.run(
      `INSERT OR IGNORE INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
       VALUES (?, ?, ?, 1, NULL, ?, ?)`,
      [userId, userId, `${userId}@neoschola.test`, now, now]
    );
  }

  const sessionId = crypto.randomUUID();
  const token = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
  const expiresAt = new Date(
    Date.now() + SESSION_EXPIRES_IN_SECONDS * 1000
  ).toISOString();

  db.run(
    `INSERT INTO "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId")
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sessionId, expiresAt, token, now, now, userId]
  );

  return token;
}
