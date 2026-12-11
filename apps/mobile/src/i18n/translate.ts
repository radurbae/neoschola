import { en } from "./messages/en";
import { id, type MessageKey, type Messages } from "./messages/id";
import { DEFAULT_LANGUAGE, type Language } from "./types";

/**
 * Inti penerjemahan tanpa dependensi React/React Native, supaya bisa dipakai
 * di komponen, helper non-UI, maupun unit test.
 */
const DICTIONARIES: Record<Language, Messages> = { id, en };

export { DICTIONARIES };

export const LANGUAGE_OPTIONS: Array<{
  language: Language;
  labelKey: MessageKey;
  hintKey: MessageKey;
}> = [
  { language: "id", labelKey: "language.option.id", hintKey: "language.option.idHint" },
  { language: "en", labelKey: "language.option.en", hintKey: "language.option.enHint" },
];

export type TranslateParams = Record<string, string | number>;

/**
 * Kunci jamak ditulis sebagai pasangan `<kunci>.one` / `<kunci>.other`.
 * Pemanggil cukup memakai kunci dasarnya bersama parameter `count`.
 */
type PluralBaseKey = MessageKey extends infer Key
  ? Key extends `${infer Base}.one`
    ? Base
    : never
  : never;
export type TranslateKey = MessageKey | PluralBaseKey;

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? match : String(value);
  });
}

/**
 * Terjemahan murni. Mendukung bentuk jamak melalui kunci `.one` / `.other`
 * saat parameter `count` diberikan, dan jatuh kembali ke bahasa acuan bila
 * kunci tidak ditemukan di bahasa target.
 */
export function translate(
  language: Language,
  key: TranslateKey,
  params?: TranslateParams
): string {
  const dictionary = DICTIONARIES[language] ?? DICTIONARIES[DEFAULT_LANGUAGE];
  let resolvedKey: string = key;

  if (params && typeof params.count === "number") {
    const pluralKey = `${key}.${params.count === 1 ? "one" : "other"}`;
    if (pluralKey in dictionary) resolvedKey = pluralKey;
  }

  const template =
    (dictionary as Record<string, string>)[resolvedKey] ??
    (DICTIONARIES[DEFAULT_LANGUAGE] as Record<string, string>)[key] ??
    key;

  return interpolate(template, params);
}

/** Subjudul varian aplikasi (dipakai di layar masuk). */
export function getVariantSubtitle(language: Language, variantId: string): string {
  const key = `variant.${variantId}.subtitle` as MessageKey;
  return (
    DICTIONARIES[language]?.[key] ??
    DICTIONARIES[DEFAULT_LANGUAGE][key] ??
    DICTIONARIES[language]["variant.all.subtitle"] ??
    DICTIONARIES[DEFAULT_LANGUAGE]["variant.all.subtitle"]
  );
}

/** Pesan saat peran akun tidak sesuai dengan varian aplikasi yang dipasang. */
export function getVariantWrongRoleMessage(
  language: Language,
  variantId: string
): string {
  const key = `variant.${variantId}.wrongRole` as MessageKey;
  return (
    DICTIONARIES[language]?.[key] ??
    DICTIONARIES[DEFAULT_LANGUAGE][key] ??
    DICTIONARIES[language]["variant.all.wrongRole"] ??
    DICTIONARIES[DEFAULT_LANGUAGE]["variant.all.wrongRole"]
  );
}

/**
 * Terjemahkan kode galat validasi dari server (mis. `validation.email.invalid`).
 * Mengembalikan `null` bila kode tidak ada di kamus, agar pemanggil bisa
 * memakai pesan asli dari server.
 */
export function translateValidationCode(
  language: Language,
  code: string,
  params?: TranslateParams
): string | null {
  const dictionary = DICTIONARIES[language] ?? DICTIONARIES[DEFAULT_LANGUAGE];
  if (!(code in dictionary)) return null;
  return interpolate((dictionary as Record<string, string>)[code], params);
}

/** Nama bahasa dalam bahasa tampilan saat ini, misal "English" atau "Bahasa Indonesia". */
export function getLanguageLabel(
  target: Language,
  displayLanguage: Language = target
): string {
  return translate(
    displayLanguage,
    target === "id" ? "language.option.id" : "language.option.en"
  );
}
