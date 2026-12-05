import { describe, expect, test } from "bun:test";
import { announcementShareUrl } from "../src/lib/announcementShare";

describe("announcement sharing", () => {
  test("opens a WhatsApp draft with a limited summary", () => {
    const url = new URL(announcementShareUrl("DARURAT", "5 Des 2026, 14.00 WIB"));
    expect(url.origin + url.pathname).toBe("https://wa.me/");
    expect(url.searchParams.get("text")).toBe(
      "Pengumuman DARURAT diterbitkan 5 Des 2026, 14.00 WIB. Buka NeoSchola untuk membaca selengkapnya.",
    );
  });
});
