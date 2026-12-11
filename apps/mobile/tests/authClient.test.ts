import { afterEach, describe, expect, it, mock } from "bun:test";

mock.module("react-native", () => ({
  Platform: { OS: "ios" },
}));

const {
  changePassword,
  getMe,
  login,
  setAuthToken,
  setUnauthorizedHandler,
} = await import("../src/lib/api");

describe("Mobile API client 401 unauthorized handler", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
    setUnauthorizedHandler(null);
  });

  it("triggers unauthorizedHandler on 401 for protected endpoints", async () => {
    let triggered = 0;
    setAuthToken("expired-token");
    setUnauthorizedHandler(() => {
      triggered += 1;
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: "UNAUTHORIZED", message: "Sesi berakhir" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      )) as unknown as typeof fetch;

    await expect(getMe()).rejects.toThrow("Sesi berakhir");
    expect(triggered).toBe(1);
  });

  it("does not trigger unauthorizedHandler on 401 for login or change-password", async () => {
    let triggered = 0;
    setAuthToken("valid-token");
    setUnauthorizedHandler(() => {
      triggered += 1;
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: "INVALID_CREDENTIALS", message: "Password salah" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      )) as unknown as typeof fetch;

    await expect(
      login({ email: "wali.budi@neoschola.demo", password: "wrongpassword" })
    ).rejects.toThrow("Password salah");
    await expect(
      changePassword({
        current_password: "wrongpassword",
        new_password: "NewPassword2026!",
      })
    ).rejects.toThrow("Password salah");
    expect(triggered).toBe(0);
  });
});
