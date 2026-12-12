import { DEFAULT_LANGUAGE, normalizeLanguage, type Language } from '../shared/languages.js';

export interface LanguageSources {
  /** `data-lang` on the script tag; "auto" or empty means "detect". */
  dataLang?: string | null;
  /** `<html lang>` of the host page. */
  htmlLang?: string | null;
  /** `navigator.languages` (or `[navigator.language]`). */
  browserLanguages?: readonly string[];
}

/**
 * UI language, by priority: data-lang → <html lang> → browser languages → English.
 * Each source is skipped if missing or unsupported (e.g. `data-lang="fr"`).
 */
export function resolveLanguage(sources: LanguageSources): Language {
  const dataLang = sources.dataLang?.trim().toLowerCase();
  const candidates = [
    dataLang === 'auto' ? undefined : dataLang,
    sources.htmlLang,
    ...(sources.browserLanguages ?? []),
  ];
  for (const candidate of candidates) {
    const lang = normalizeLanguage(candidate);
    if (lang) return lang;
  }
  return DEFAULT_LANGUAGE;
}
