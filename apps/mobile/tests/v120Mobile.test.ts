import { describe, test, expect, mock } from "bun:test";
import {
  isAllowedAttachmentRef,
  getWibTodayString,
  getWibYearMonthString,
  getWibNextMonthTenthString,
} from "@neoschola/shared";

mock.module("react-native", () => ({
  Platform: { OS: "ios" },
}));

const {
  pickAttachmentFile,
  getAttachmentWebOnlyMessage,
} = await import("../src/lib/attachmentFile");
const api = await import("../src/lib/api");

describe("NeoSchola v1.2.0 Mobile & Shared Helpers Tests", () => {
  test("isAllowedAttachmentRef mengizinkan /api/attachments/:id dan URL http(s)://, menolak skema berbahaya", () => {
    expect(isAllowedAttachmentRef("/api/attachments/att_abc123456")).toBe(true);
    expect(isAllowedAttachmentRef("https://example.com/dokumen.pdf")).toBe(true);
    expect(isAllowedAttachmentRef("/api/attachments/../secret")).toBe(false);
    expect(isAllowedAttachmentRef("javascript:alert(1)")).toBe(false);
    expect(isAllowedAttachmentRef("data:text/html,xss")).toBe(false);
  });

  test("Temuan #1: fetchAuthenticatedAttachment menolak URL eksternal agar JWT tidak bocor", async () => {
    const originalFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    }) as any;

    try {
      api.setAuthToken("secret-jwt-token");
      await expect(
        api.fetchAuthenticatedAttachment("https://evil.example/steal-jwt.png")
      ).rejects.toMatchObject({
        code: "INVALID_ATTACHMENT_PATH",
        status: 400,
      });
      expect(fetchCalled).toBe(false);
    } finally {
      api.setAuthToken(null);
      globalThis.fetch = originalFetch;
    }
  });

  test("native school export does not request the archive", async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => { called = true; return new Response(); }) as any;
    try {
      await expect(api.downloadSchoolExport()).rejects.toThrow("browser Web");
      expect(called).toBe(false);
    } finally { globalThis.fetch = originalFetch; }
  });

  test("WIB date helpers menjaga konsistensi tanggal Asia/Jakarta pada jam 00:15 WIB (17:15 UTC)", () => {
    const earlyMorningWib = new Date("2026-12-05T17:15:00Z"); // 2026-12-06 00:15 WIB
    expect(getWibTodayString(earlyMorningWib)).toBe("2026-12-06");
    expect(getWibYearMonthString(earlyMorningWib)).toBe("2026-12");
    expect(getWibNextMonthTenthString(earlyMorningWib)).toBe("2027-01-10");
  });

  test("pickAttachmentFile aman pada non-web tanpa unhandled exception", async () => {
    const res = await pickAttachmentFile();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toBe(getAttachmentWebOnlyMessage());
    }
  });
});
