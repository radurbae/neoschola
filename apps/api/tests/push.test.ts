import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import * as webpush from "web-push";
import { createECDH, randomBytes } from "node:crypto";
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
const device = createECDH("prime256v1");
device.generateKeys();
const subscription = { endpoint, keys: { p256dh: device.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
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
      { ...subscription, keys: { ...subscription.keys, p256dh: "A".repeat(87) } },
    ]) {
      expect((await app.request("/api/push/subscriptions", { method: "POST", headers: headers(a), body: JSON.stringify(value) })).status).toBe(400);
    }
  });
  it("requires the owner to release an endpoint before switching accounts", async () => {
    const post = (token: string) => app.request("/api/push/subscriptions", { method: "POST", headers: headers(token), body: JSON.stringify(subscription) });
    const del = (token: string) => app.request("/api/push/subscriptions", { method: "DELETE", headers: headers(token), body: JSON.stringify({ endpoint }) });
    expect((await post(a)).status).toBe(200);
    expect((await del(b)).status).toBe(200);
    expect(db.query("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toEqual({ user_id: "usr_budi" });
    expect((await post(a)).status).toBe(200);
    expect((await post(b)).status).toBe(409);
    await del(a);
    expect((await post(b)).status).toBe(200);
    expect(db.query("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toEqual({ user_id: "usr_siti" });
    await del(b);
    expect(db.query("SELECT * FROM push_subscriptions WHERE endpoint = ?").get(endpoint)).toBeNull();
  });
  it("treats equivalent and legacy endpoint URLs as the same device", async () => {
    const variant = "https://FCM.GOOGLEAPIS.COM:443/fcm/send/../send/test";
    const post = (token: string, url: string) => app.request("/api/push/subscriptions", { method: "POST", headers: headers(token), body: JSON.stringify({ ...subscription, endpoint: url }) });
    const del = (token: string, url: string) => app.request("/api/push/subscriptions", { method: "DELETE", headers: headers(token), body: JSON.stringify({ endpoint: url }) });
    db.run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)", [variant, "usr_budi", subscription.keys.p256dh, subscription.keys.auth]);
    expect((await post(b, endpoint)).status).toBe(409);
    expect((await post(a, endpoint)).status).toBe(200);
    expect((await post(b, variant)).status).toBe(409);
    await del(a, variant);
    expect((await post(b, endpoint)).status).toBe(200);
    await del(b, variant);
  });
  it("ignores fragments for endpoint ownership and legacy deletion", async () => {
    const post = (token: string, url: string) => app.request("/api/push/subscriptions", { method: "POST", headers: headers(token), body: JSON.stringify({ ...subscription, endpoint: url }) });
    const del = (token: string, url: string) => app.request("/api/push/subscriptions", { method: "DELETE", headers: headers(token), body: JSON.stringify({ endpoint: url }) });
    db.run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)", [`${endpoint}#legacy`, "usr_budi", subscription.keys.p256dh, subscription.keys.auth]);
    expect((await post(b, `${endpoint}#other`)).status).toBe(409);
    await del(a, endpoint);
    expect((await post(b, `${endpoint}#new`)).status).toBe(200);
    expect(db.query("SELECT endpoint FROM push_subscriptions WHERE user_id = ?").get("usr_siti")).toEqual({ endpoint });
    expect((await post(a, `${endpoint}#another`)).status).toBe(409);
    await del(b, `${endpoint}#different`);
    expect(db.query("SELECT endpoint FROM push_subscriptions WHERE user_id = ?").get("usr_siti")).toBeNull();
  });
  it("limits legacy deliveries, passes a network timeout, and bounds scheduled notifications", async () => {
    for (let i = 0; i < 7; i++) db.run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)", [`${endpoint}legacy${i}`, "usr_budi", subscription.keys.p256dh, subscription.keys.auth]);
    db.run("INSERT INTO notifications (id, user_id, title, body, type) VALUES (?, ?, ?, ?, ?)", ["legacy", "usr_budi", "a", "b", "PENGUMUMAN"]);
    let calls = 0;
    const timeouts: (number | undefined)[] = [];
    const send = ((_sub: unknown, _payload: unknown, options: { timeout?: number }) => { calls++; timeouts.push(options.timeout); return Promise.resolve({}); }) as typeof webpush.sendNotification;
    queuePush(db, "legacy", "usr_budi", send);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).toBe(5);
    expect(timeouts.every((timeout) => typeof timeout === "number" && timeout > 0)).toBe(true);
    calls = 0;
    const timer = spyOn(globalThis, "setTimeout");
    for (let i = 0; i < 101; i++) queuePush(db, "legacy", "usr_budi", send);
    expect(timer).toHaveBeenCalledTimes(100);
    timer.mockRestore();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(calls).toBeLessThanOrEqual(500);
    db.run("DELETE FROM push_subscriptions WHERE user_id = ?", ["usr_budi"]);
  });
  it("caps devices without breaking existing registrations and expires stale devices", async () => {
    const post = (i: number) => app.request("/api/push/subscriptions", { method: "POST", headers: headers(a), body: JSON.stringify({ ...subscription, endpoint: `${endpoint}${i}` }) });
    for (let i = 0; i < 5; i++) expect((await post(i)).status).toBe(200);
    expect((await post(5)).status).toBe(409);
    expect((await post(0)).status).toBe(200);
    db.run("UPDATE push_subscriptions SET created_at = datetime('now', '-91 days') WHERE endpoint = ?", [`${endpoint}1`]);
    expect((await post(5)).status).toBe(200);
    db.run("DELETE FROM push_subscriptions WHERE user_id = ?", ["usr_budi"]);
  });
  it("bounds simultaneous deliveries", async () => {
    for (let i = 0; i < 5; i++) db.run("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)", [`${endpoint}${i}`, "usr_budi", subscription.keys.p256dh, subscription.keys.auth]);
    db.run("INSERT INTO notifications (id, user_id, title, body, type) VALUES (?, ?, ?, ?, ?)", ["bounded", "usr_budi", "a", "b", "PENGUMUMAN"]);
    let active = 0, peak = 0;
    const releases: (() => void)[] = [];
    const send = (() => { active++; peak = Math.max(peak, active); return new Promise((resolve) => releases.push(() => { active--; resolve({}); })); }) as typeof webpush.sendNotification;
    queuePush(db, "bounded", "usr_budi", send);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(active).toBe(4);
    releases.splice(0).forEach((release) => release());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(peak).toBe(4);
    expect(active).toBe(1);
    releases.splice(0).forEach((release) => release());
    await new Promise((resolve) => setTimeout(resolve, 0));
    db.run("DELETE FROM push_subscriptions WHERE user_id = ?", ["usr_budi"]);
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
