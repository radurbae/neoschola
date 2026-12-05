import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { Role } from "@neoschola/shared";
import type { AppEnv } from "../app";
import { requireAuth, requireRole } from "../middleware/auth";

export function createAuditRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  router.use("*", async (c, next) => { c.header("Cache-Control", "private, no-store"); await next(); });
  router.get("/", requireAuth(db), requireRole(Role.ADMIN), (c) => {
    const logs = db.query("SELECT id, actor_id, action, target_id, created_at FROM audit_logs ORDER BY created_at DESC, rowid DESC LIMIT 500").all();
    return c.json({ logs });
  });
  return router;
}
