import {
  translate,
  translateValidationCode,
  type TranslateKey,
  type TranslateParams,
} from "./translate";
import { DEFAULT_LANGUAGE, type Language } from "./types";

/**
 * Bahasa aktif untuk modul non-React (api, push, excel, pdf). `LanguageProvider`
 * memperbarui nilai ini agar pesan error dan label berkas ikut bahasa tampilan.
 */
let currentLanguage: Language = DEFAULT_LANGUAGE;

export function setRuntimeLanguage(language: Language): void {
  currentLanguage = language;
}

export function getRuntimeLanguage(): Language {
  return currentLanguage;
}

export function tr(key: TranslateKey, params?: TranslateParams): string {
  return translate(currentLanguage, key, params);
}

/** Terjemahan kode galat dari server; `null` bila kode tidak dikenal. */
export function trValidationCode(
  code: string,
  params?: TranslateParams
): string | null {
  return translateValidationCode(currentLanguage, code, params);
}
