import { describe, expect, test, mock } from "bun:test";
mock.module("react-native", () => ({ Platform: { OS: "ios" } }));
const { enablePush } = await import("../src/lib/push");
const { setAuthToken } = await import("../src/lib/api");

describe("push worker readiness", () => {
  for (const existing of [false, true]) test(existing ? "uses an active worker with an existing subscription" : "waits for first activation before subscribing", async () => {
    const old = Object.fromEntries(["window", "navigator", "Notification", "fetch"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    let activate!: (value: any) => void;
    const ready = new Promise((resolve) => { activate = resolve; });
    let subscribed = 0;
    const subscription = { toJSON: () => ({ endpoint: "test" }), unsubscribe: async () => true };
    const registration = { pushManager: { getSubscription: async () => existing ? subscription : null, subscribe: async () => { subscribed++; return subscription; } } };
    Object.defineProperty(globalThis, "window", { configurable: true, value: { PushManager: {}, Notification: {} } });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { serviceWorker: { register: async () => registration, ready } } });
    Object.defineProperty(globalThis, "Notification", { configurable: true, value: { requestPermission: async () => "granted" } });
    Object.defineProperty(globalThis, "fetch", { configurable: true, value: async (url: string) => new Response(JSON.stringify(url.includes("/key") ? { publicKey: "AQ" } : { success: true }), { headers: { "content-type": "application/json" } }) });
    setAuthToken("test");
    try {
      const task = enablePush();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(subscribed).toBe(0);
      activate(registration);
      await task;
      expect(subscribed).toBe(existing ? 0 : 1);
    } finally {
      setAuthToken(null);
      for (const [key, descriptor] of Object.entries(old)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete (globalThis as any)[key];
      }
    }
  });
});
