import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { en } from "../src/i18n/messages/en";
import { id } from "../src/i18n/messages/id";
import {
  getLanguageLabel,
  getVariantSubtitle,
  getVariantWrongRoleMessage,
  translate,
} from "../src/i18n/translate";
import { formatLongDateWib, formatShortDateWib } from "../src/i18n/dates";

const dictionaries = { id, en };

function placeholdersOf(value: string): string[] {
  return Array.from(value.matchAll(/\{(\w+)\}/g))
    .map((match) => match[1])
    .sort();
}

function collectSourceFiles(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSourceFiles(full, files);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

describe("i18n dictionaries", () => {
  test("English covers exactly the same keys as Indonesian", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });

  test("no empty translations", () => {
    for (const [language, dictionary] of Object.entries(dictionaries)) {
      for (const [key, value] of Object.entries(dictionary)) {
        expect({ language, key, value }).toSatisfy(
          (entry: { value: string }) => entry.value.trim().length > 0
        );
      }
    }
  });

  test("interpolation placeholders match across languages", () => {
    for (const key of Object.keys(id) as Array<keyof typeof id>) {
      expect({ key, placeholders: placeholdersOf(en[key]) }).toEqual({
        key,
        placeholders: placeholdersOf(id[key]),
      });
    }
  });

  // Teks yang memang sama di kedua bahasa: nama bahasa, nama sekolah contoh,
  // label "Edit", nilai zona waktu, dan template yang hanya berisi parameter.
  const SAME_IN_BOTH_LANGUAGES = new Set<string>([
    "language.option.id",
    "language.option.en",
    "language.option.enHint",
    "variant.all.subtitle",
    "profile.school.subtitle",
    "profile.school.action",
    "profile.appInfo.subtitle",
    "profile.appInfo.timezoneValue",
    "attendance.leaveList.subtitle",
    // Label singkat yang memang sama, dan template yang hanya berisi parameter.
    "bulk.studentMeta",
    "imp.step.file",
    "imp.info",
    "imp.total",
    "imp.valid",
    "imp.email",
    "imp.password",
    "imp.csv.email",
    "thr.timeWib",
    "staffFin.metricA11y",
    "staffFin.grade.semesterLabel",
    "attStaff.confirm.sessionMeta",
    "master.alert.info",
    "master.action.edit",
    "master.schedule.meta",
    "dash.focus.meta",
    "dash.week.slotA11y",
    "dash.week.slotA11yShort",
    "dash.attention.itemA11y",
  ]);

  test("English copy is not a copy of the Indonesian source", () => {
    const identical = (Object.keys(id) as Array<keyof typeof id>).filter(
      (key) => !SAME_IN_BOTH_LANGUAGES.has(key) && id[key] === en[key]
    );
    expect(identical).toEqual([]);
  });
});

describe("translate", () => {
  test("returns the target language string", () => {
    expect(translate("id", "profile.title")).toBe("Profil");
    expect(translate("en", "profile.title")).toBe("Profile");
  });

  test("interpolates parameters and leaves unknown ones untouched", () => {
    expect(translate("en", "profile.export.done", { filename: "data.zip" })).toBe(
      "File data.zip downloaded."
    );
    expect(translate("id", "profile.export.done", {})).toBe(
      "File {filename} berhasil diunduh."
    );
  });

  test("resolves plural keys from the count parameter", () => {
    expect(translate("en", "profile.children.count", { count: 1 })).toBe(
      "1 student linked"
    );
    expect(translate("en", "profile.children.count", { count: 3 })).toBe(
      "3 students linked"
    );
    expect(translate("id", "profile.children.count", { count: 1 })).toBe(
      "1 siswa terhubung"
    );
  });

  test("labels every supported language bilingually", () => {
    expect(getLanguageLabel("en", "en")).toBe("English");
    expect(getLanguageLabel("en", "id")).toBe("English");
    expect(getLanguageLabel("id", "en")).toBe("Bahasa Indonesia");
  });
});

describe("app variants", () => {
  const variants = ["all", "guardian", "teacher", "admin", "staff"];

  test("each variant has a subtitle and wrong-role message", () => {
    for (const variant of variants) {
      expect(getVariantSubtitle("en", variant).length).toBeGreaterThan(0);
      expect(getVariantWrongRoleMessage("en", variant).length).toBeGreaterThan(0);
      expect(getVariantWrongRoleMessage("id", variant)).not.toBe(
        getVariantWrongRoleMessage("en", variant)
      );
    }
  });

  test("falls back to the default variant for unknown ids", () => {
    expect(getVariantSubtitle("en", "unknown")).toBe("SDN Nusantara Harapan");
    expect(getVariantWrongRoleMessage("en", "unknown")).toBe(
      "Account role not recognized."
    );
  });
});

describe("dates", () => {
  test("uses language-specific month names in WIB", () => {
    expect(formatShortDateWib("id", "2026-05-05")).toBe("5 Mei 2026");
    expect(formatShortDateWib("en", "2026-05-05")).toBe("5 May 2026");
  });

  test("shifts UTC timestamps into WIB again", () => {
    // 2026-05-05 18:30 UTC = 2026-05-06 01:30 WIB
    expect(formatShortDateWib("en", "2026-05-05 18:30:00")).toBe("6 May 2026");
  });

  test("can include the weekday and long month", () => {
    expect(formatLongDateWib("en", "2026-05-05", { includeDay: true })).toBe(
      "Tuesday, 5 May 2026"
    );
    expect(formatLongDateWib("id", "2026-05-05", { includeDay: true })).toBe(
      "Selasa, 5 Mei 2026"
    );
  });

  test("keeps unparseable input visible instead of crashing", () => {
    expect(formatShortDateWib("en", "")).toBe("-");
    expect(formatShortDateWib("en", "bukan-tanggal")).toBe("bukan-tanggal");
  });
});

describe("translation keys used by screens", () => {
  const root = resolve(import.meta.dir, "..");
  const files = [
    ...collectSourceFiles(join(root, "app")),
    ...collectSourceFiles(join(root, "src")),
  ].filter((file) => !file.includes(`${join("src", "i18n")}`));

  test("every literal t() key exists in the Indonesian dictionary", () => {
    const missing: Array<{ file: string; key: string }> = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\bt\(\s*"([^"$]+)"/g)) {
        const key = match[1];
        // Kunci jamak ditulis sebagai pasangan `<kunci>.one` / `<kunci>.other`.
        const isPluralBase = `${key}.one` in id && `${key}.other` in id;
        if (!(key in id) && !isPluralBase) {
          missing.push({ file: file.replace(root + "/", ""), key });
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("screens render user-facing copy through the dictionary", () => {
    for (const relative of [
      "app/login.tsx",
      "src/features/profile/ProfileScreen.tsx",
      "app/notifications.tsx",
    ]) {
      const source = readFileSync(join(root, relative), "utf8");
      expect({ relative, usesI18n: source.includes("useI18n") }).toEqual({
        relative,
        usesI18n: true,
      });
    }
  });
});
