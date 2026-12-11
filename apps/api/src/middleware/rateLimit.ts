import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../app";

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  methods?: string[];
  trustProxy?: boolean;
  trustedIpHeader?: string;
}

const MAX_STORE_ENTRIES = 10_000;

function resolveClientIp(
  c: any,
  trustProxy: boolean,
  trustedIpHeader?: string
): string {
  if (!trustProxy) {
    return "direct";
  }

  const explicitHeader = trustedIpHeader?.trim().toLowerCase();
  if (explicitHeader && explicitHeader !== "x-forwarded-for") {
    // Fail closed when an explicit trusted header is configured
    return c.req.header(explicitHeader)?.trim() || "direct";
  }

  const forwardedFor = c.req.header("x-forwarded-for");
  if (forwardedFor) {
    const hops = forwardedFor
      .split(",")
      .map((part: string) => part.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1];
    }
  }

  return c.req.header("x-real-ip")?.trim() || "direct";
}

export function createRateLimiter(
  options: RateLimiterOptions
): MiddlewareHandler<AppEnv> {
  const store = new Map<string, { count: number; resetAt: number }>();

  return async (c, next) => {
    if (options.methods && !options.methods.includes(c.req.method)) {
      await next();
      return;
    }

    const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === "true";
    const trustedIpHeader =
      options.trustedIpHeader ?? process.env.TRUST_PROXY_HEADER;
    const rawIp = resolveClientIp(c, trustProxy, trustedIpHeader);
    const key = `${options.keyPrefix}:${rawIp}`;
    const now = Date.now();

    if (store.size > 2000) {
      for (const [k, entry] of store.entries()) {
        if (entry.resetAt <= now) {
          store.delete(k);
        }
      }
      // Enforce hard cap on active entries (oldest-first eviction)
      while (store.size >= MAX_STORE_ENTRIES) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
    }

    let entry = store.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 1,
        resetAt: now + options.windowMs,
      };
      store.set(key, entry);
      await next();
      return;
    }

    entry.count += 1;
    if (entry.count > options.max) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000)
      );
      c.header("Retry-After", String(retryAfterSeconds));
      return c.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "api.common.rateLimited",
          },
        },
        429
      );
    }

    await next();
  };
}
