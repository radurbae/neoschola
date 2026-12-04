import { describe, test, expect, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isAllowedHttpUrl } from "@neoschola/shared";

// Mock react-native sebelum memuat helper mobile agar uji non-web berjalan di Bun
mock.module("react-native", () => ({
  Platform: { OS: "ios" },
}));

const {
  downloadBinaryFile,
  pickXlsxFileAsBase64,
  EXCEL_WEB_ONLY_DOWNLOAD_MESSAGE,
  EXCEL_WEB_ONLY_UPLOAD_MESSAGE,
} = await import("../src/lib/excelFile");
const api = await import("../src/lib/api");

describe("Batch 2 Mobile Security & Fallback Unit Tests", () => {
  test("TIKET-02: Mode demo di login.tsx bersifat opt-in (=== 'true')", () => {
    const loginSource = readFileSync(
      resolve(import.meta.dir, "../app/login.tsx"),
      "utf8"
    );
    expect(loginSource).toMatch(/process\.env\.EXPO_PUBLIC_DEMO_MODE\s*===\s*"true"/);
    expect(loginSource).not.toMatch(/!==[\s\r\n]*"false"/);
    expect(loginSource).toContain('? "neoschola123"');
  });

  test("TIKET-07: isAllowedHttpUrl hanya mengizinkan http:// dan https://", () => {
    expect(isAllowedHttpUrl("https://example.com/bukti.png")).toBe(true);
    expect(isAllowedHttpUrl("http://localhost:3001/file.pdf")).toBe(true);
    expect(isAllowedHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isAllowedHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedHttpUrl("")).toBe(false);
  });

  test("TIKET-08: downloadBinaryFile dan pickXlsxFileAsBase64 aman pada non-web tanpa unhandled error", async () => {
    const dlResult = downloadBinaryFile(new Uint8Array([1, 2, 3]), "rekap.xlsx");
    expect(dlResult.ok).toBe(false);
    expect(dlResult.message).toBe(EXCEL_WEB_ONLY_DOWNLOAD_MESSAGE);

    const pickResult = await pickXlsxFileAsBase64();
    expect(pickResult.ok).toBe(false);
    if (!pickResult.ok) {
      expect(pickResult.message).toBe(EXCEL_WEB_ONLY_UPLOAD_MESSAGE);
    }
  });

  test("TIKET-08: request API saat token null tidak menembak fetch jaringan (0 request 401)", async () => {
    const originalFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response("{}", { status: 401 });
    }) as any;

    try {
      api.setAuthToken(null);
      await expect(api.getStudents()).rejects.toMatchObject({
        status: 401,
        code: "UNAUTHORIZED",
      });
      await expect(api.getInvoices()).rejects.toMatchObject({
        status: 401,
        code: "UNAUTHORIZED",
      });
      expect(fetchCalls).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
