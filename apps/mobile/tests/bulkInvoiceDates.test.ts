import { describe, expect, it } from "bun:test";
import { isoDateToLocal, isoMonthToLocal, localDateToIso, localMonthToIso } from "../src/features/staff/bulkInvoiceDates";

describe("bulk invoice local dates", () => {
  it("converts local display formats to API formats", () => {
    expect(localMonthToIso("12/2026")).toBe("2026-12");
    expect(localDateToIso("10/01/2027")).toBe("2027-01-10");
    expect(isoMonthToLocal("2026-12")).toBe("12/2026");
    expect(isoDateToLocal("2027-01-10")).toBe("10/01/2027");
    expect(localDateToIso("29/02/2024")).toBe("2024-02-29");
  });
  it("rejects invalid formats and impossible calendar dates", () => {
    expect(() => localMonthToIso("2026-12")).toThrow("BB/TTTT");
    expect(() => localMonthToIso("13/2026")).toThrow("BB/TTTT");
    expect(() => localDateToIso("2027-01-10")).toThrow("HH/BB/TTTT");
    expect(() => localDateToIso("29/02/2025")).toThrow("kalender");
    expect(() => localDateToIso("31/04/2026")).toThrow("kalender");
  });
});
