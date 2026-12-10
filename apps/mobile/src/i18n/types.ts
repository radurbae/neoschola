export type Language = "id" | "en";

export const SUPPORTED_LANGUAGES: readonly Language[] = ["id", "en"];

export const DEFAULT_LANGUAGE: Language = "id";

export function isLanguage(value: unknown): value is Language {
  return value === "id" || value === "en";
}
