import type { Database } from "bun:sqlite";
import * as webpush from "web-push";

export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    const hosts = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", "notify.windows.com"];
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch { return false; }
}

export function queuePush(db: Database, notificationId: string, userId: string, send = webpush.sendNotification): void {
  const config = pushConfig();
  if (!config) return;
  setTimeout(() => {
    try {
      if (!db.query("SELECT 1 FROM notifications WHERE id = ? AND user_id = ?").get(notificationId, userId)) return;
      const rows = db.query("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?").all(userId) as { endpoint: string; p256dh: string; auth: string }[];
      for (const row of rows) {
        if (!isPushEndpoint(row.endpoint)) continue;
        send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify({ title: "NeoSchola", body: "Ada pemberitahuan baru. Buka NeoSchola untuk melihatnya." }),
          { vapidDetails: config, TTL: 300 }).catch((error: { statusCode?: number }) => {
            if (error.statusCode === 404 || error.statusCode === 410) {
              try { db.run("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", [row.endpoint, userId]); } catch {}
            }
          });
      }
    } catch {}
  }, 0);
}
