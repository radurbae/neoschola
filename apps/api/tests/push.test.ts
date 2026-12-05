import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import * as webpush from "web-push";
import { createDatabase } from "../src/db/client";
import { ensureSchema } from "../src/db/schema";
import { seedDatabase } from "../src/db/seed";
import { createApp } from "../src/app";
import { signJwt } from "../src/lib/auth";
import { createNotification } from "../src/lib/notify";
import { queuePush } from "../src/lib/push";

const db = createDatabase({ inMemory: true });
const keys = webpush.generateVAPIDKeys();
const previous = [process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY, process.env.VAPID_SUBJECT];
let app: ReturnType<typeof createApp>;
let a: string, b: string;
const endpoint = "https://fcm.googleapis.com/fcm/send/test";
const subscription = { endpoint, keys: { p256dh: "A".repeat(87), auth: "A".repeat(22) } };
const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

beforeAll(async () => {
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = "mailto:test@example.com";
  ensureSchema(db);
  await seedDatabase(db, { force: true });
  app = createApp(db);
  a = await signJwt({ sub: "usr_budi", email: "a@example.com", role: "GUARDIAN" });
  b = await signJwt({ sub: "usr_siti", email: "b@example.com", role: "GUARDIAN" });
});
afterAll(() => {
  ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].forEach((key, i) => {
    if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i];
  });
  db.close();
});

describe("Web push subscriptions", () => {
  it("requires auth and rejects non-provider URLs and malformed keys", async () => {
    expect((await app.request("/api/push/key")).status).toBe(401);
    for (const value of [
      { ...subscription, endpoint: "https://localhost/private" },
      { ...subscription, endpoint: "https://fcm.googleapis.com.evil.example/test" },
      { ...subscription, endpoint: "http://fcm.googleapis.com/test" },
      { ...subscription, keys: { ...subscription.keys, auth: "bad" } },
    ]) {
      expect((await app.request("/api/push/subscriptions", { method: "POST", headers: headers(a), body: JSON.stringify(value) })).status).toBe(400);
    }
  });
  it("limits deletion to the owner and transfers an endpoint when another user subscribes", async () => {
    const post = (token: string) => app.request("/api/push/subscriptions", { method: "POST", headers: headers(token), body: JSON.stringify(subscription) });
    const del = (token: string) => app.request("/api/push/subscriptions", { method: "DELETE", headers: headers(token), body: JSON.stringify({ endpoint }) });
    expect((await post(a)).status).toBe(200);
    expect((await del(b)).status).toBe(200);
    expect(db.query("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toEqual({ user_id: "usr_budi" });
    expect((await post(b)).status).toBe(200);
    expect(db.query("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toEqual({ user_id: "usr_siti" });
    await del(b);
    expect(db.query("SELECT * FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toBeNull();
  });
  it("does not retain a notification when its transaction rolls back", async () => {
    expect(() => db.transaction(() => {
      createNotification(db, { userId: "usr_budi", title: "Private", body: "Private", type: "PENGUMUMAN" });
      throw new Error("rollback");
    })()).toThrow("rollback");
    expect(db.query("SELECT id FROM notifications WHERE title = 'Private'").get()).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  it("sends generic content only after a committed notification", async () => {
    db.run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)", [endpoint, "usr_budi", subscription.keys.p256dh, subscription.keys.auth]);
    const delivered: string[] = [];
    const send = ((_sub: unknown, payload: string) => { delivered.push(payload); return Promise.resolve({}); }) as typeof webpush.sendNotification;
    const insert = db.prepare("INSERT INTO notifications (id, user_id, title, body, type) VALUES (?, ?, ?, ?, ?)");
    expect(() => db.transaction(() => {
      insert.run("rollback", "usr_budi", "Sensitive", "Secret", "PENGUMUMAN");
      queuePush(db, "rollback", "usr_budi", send);
      throw new Error("rollback");
    })()).toThrow();
    insert.run("committed", "usr_budi", "Sensitive", "Secret", "PENGUMUMAN");
    queuePush(db, "committed", "usr_budi", send);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).not.toContain("Sensitive");
    expect(delivered[0]).not.toContain("Secret");
    db.run("DELETE FROM push_subscriptions WHERE endpoint = ?", [endpoint]);
  });

});
