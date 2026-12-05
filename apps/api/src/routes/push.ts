import { Hono } from "hono";
import { ECDH } from "node:crypto";
import { z } from "zod";
import type { Database } from "bun:sqlite";
import type { AppEnv } from "../app";
import { requireAuth } from "../middleware/auth";
import { isPushEndpoint, pushConfig } from "../lib/push";

function canonicalEndpoint(value: string): string {
  const url = new URL(value);
  url.hash = "";
  return url.href;
}

function validKey(value: string, length: number): boolean {
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.length !== length || bytes.toString("base64url") !== value) return false;
    if (length === 65) ECDH.convertKey(bytes, "prime256v1");
    return true;
  } catch { return false; }
}

const subscription = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/).refine((v) => validKey(v, 65)),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/).refine((v) => validKey(v, 16)),
  }),
});

export function createPushRoutes(db: Database): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  router.use("*", requireAuth(db));
  router.get("/key", (c) => c.json({ publicKey: pushConfig()?.publicKey ?? null }));
  router.post("/subscriptions", async (c) => {
    const parsed = subscription.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: { code: "INVALID_SUBSCRIPTION", message: "Langganan notifikasi tidak valid." } }, 400);
    if (!pushConfig()) return c.json({ error: { code: "PUSH_UNAVAILABLE", message: "Notifikasi push belum tersedia." } }, 503);
    const endpoint = canonicalEndpoint(parsed.data.endpoint);
    const { keys } = parsed.data;
    const userId = c.get("user").id;
    const result = db.transaction(() => {
      db.run("DELETE FROM push_subscriptions WHERE created_at < datetime('now', '-90 days')");
      const matches = (db.query("SELECT endpoint, user_id FROM push_subscriptions").all() as { endpoint: string; user_id: string }[])
        .filter((row) => { try { return canonicalEndpoint(row.endpoint) === endpoint; } catch { return false; } });
      if (matches.some((row) => row.user_id !== userId)) return "conflict";
      const owner = matches[0];
      const count = db.query("SELECT count(*) AS count FROM push_subscriptions WHERE user_id = ?").get(userId) as { count: number };
      if (!owner && count.count >= 5) return "limit";
      for (const row of matches) if (row.endpoint !== endpoint) db.run("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", [row.endpoint, userId]);
      db.run(`INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, created_at = datetime('now')`,
        [endpoint, userId, keys.p256dh, keys.auth]);
      return "ok";
    })();
    if (result !== "ok") return c.json({ error: { code: result === "conflict" ? "PUSH_ENDPOINT_OWNED" : "PUSH_DEVICE_LIMIT", message: result === "conflict" ? "Perangkat masih terdaftar pada akun lain." : "Batas perangkat notifikasi tercapai." } }, 409);
    return c.json({ success: true });
  });
  router.delete("/subscriptions", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body.endpoint !== "string" || !isPushEndpoint(body.endpoint)) {
      return c.json({ error: { code: "INVALID_SUBSCRIPTION", message: "Langganan notifikasi tidak valid." } }, 400);
    }
    const endpoint = canonicalEndpoint(body.endpoint);
    const userId = c.get("user").id;
    const rows = db.query("SELECT endpoint FROM push_subscriptions WHERE user_id = ?").all(userId) as { endpoint: string }[];
    for (const row of rows) {
      try { if (canonicalEndpoint(row.endpoint) === endpoint) db.run("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", [row.endpoint, userId]); } catch {}
    }
    return c.json({ success: true });
  });
  return router;
}
