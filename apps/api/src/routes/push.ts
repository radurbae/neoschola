import { Hono } from "hono";
import { z } from "zod";
import type { Database } from "bun:sqlite";
import type { AppEnv } from "../app";
import { requireAuth } from "../middleware/auth";
import { isPushEndpoint, pushConfig } from "../lib/push";

const subscription = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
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
    const { endpoint, keys } = parsed.data;
    db.run(`INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [endpoint, c.get("user").id, keys.p256dh, keys.auth]);
    return c.json({ success: true });
  });
  router.delete("/subscriptions", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body.endpoint !== "string" || !isPushEndpoint(body.endpoint)) {
      return c.json({ error: { code: "INVALID_SUBSCRIPTION", message: "Langganan notifikasi tidak valid." } }, 400);
    }
    db.run("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", [body.endpoint, c.get("user").id]);
    return c.json({ success: true });
  });
  return router;
}
