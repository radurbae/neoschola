import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";
import { storageGet, storageGetSync, storageSet } from "../lib/storage";
import {
  formatLongDateWib,
  formatMonthYearWib,
  formatShortDateWib,
  getShortWeekdays,
} from "./dates";
import type { MessageKey } from "./messages/id";
import { setRuntimeLanguage } from "./runtime";
import {
  getLanguageLabel,
  getVariantSubtitle,
  getVariantWrongRoleMessage,
  LANGUAGE_OPTIONS,
  translate,
  type TranslateKey,
  type TranslateParams,
} from "./translate";
import { DEFAULT_LANGUAGE, isLanguage, SUPPORTED_LANGUAGES, type Language } from "./types";

export type { Language };
export {
  DEFAULT_LANGUAGE,
  getLanguageLabel,
  getVariantSubtitle,
  getVariantWrongRoleMessage,
  isLanguage,
  LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
  translate,
};
export type { MessageKey, TranslateKey, TranslateParams };
export { formatLongDateWib, formatMonthYearWib, formatShortDateWib, getShortWeekdays };

export const LANGUAGE_STORAGE_KEY = "neoschola_language";

function applyDocumentLanguage(language: Language) {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  document.documentElement.lang = language;
}

interface I18nContextValue {
  language: Language;
  isLanguageReady: boolean;
  setLanguage: (language: Language) => void;
  t: (key: TranslateKey, params?: TranslateParams) => string;
  formatShortDate: (dateStr: string, opts?: { includeDay?: boolean }) => string;
  formatLongDate: (dateStr: string, opts?: { includeDay?: boolean }) => string;
  formatMonthYear: (monthStr: string) => string;
  shortWeekdays: string[];
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Baca nilai tersimpan secara sinkron (Web) agar tidak ada kedipan bahasa.
  const [language, setLanguageState] = useState<Language>(() => {
    const cached = storageGetSync(LANGUAGE_STORAGE_KEY);
    return isLanguage(cached) ? cached : DEFAULT_LANGUAGE;
  });
  const [isLanguageReady, setIsLanguageReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    storageGet(LANGUAGE_STORAGE_KEY)
      .then((saved) => {
        if (!mounted) return;
        if (isLanguage(saved)) setLanguageState(saved);
      })
      .finally(() => {
        if (mounted) setIsLanguageReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    applyDocumentLanguage(language);
    setRuntimeLanguage(language);
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    if (!isLanguage(next)) return;
    setLanguageState(next);
    void storageSet(LANGUAGE_STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const t = (key: TranslateKey, params?: TranslateParams) =>
      translate(language, key, params);
    return {
      language,
      isLanguageReady,
      setLanguage,
      t,
      formatShortDate: (dateStr: string, opts?: { includeDay?: boolean }) =>
        formatShortDateWib(language, dateStr, opts),
      formatLongDate: (dateStr: string, opts?: { includeDay?: boolean }) =>
        formatLongDateWib(language, dateStr, opts),
      formatMonthYear: (monthStr: string) =>
        formatMonthYearWib(language, monthStr),
      shortWeekdays: getShortWeekdays(language),
    };
  }, [language, isLanguageReady, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within a LanguageProvider");
  }
  return context;
}
