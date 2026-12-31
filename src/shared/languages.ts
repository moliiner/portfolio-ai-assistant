/**
 * Languages supported by the assistant (UI texts and suggested questions).
 * The model itself answers in whatever language the visitor writes in;
 * this list only governs the widget UI and the `lang` hint sent to the API.
 */
export const SUPPORTED_LANGUAGES = ['en', 'es', 'ko', 'ja'] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/**
 * Maps a BCP 47 tag such as "es-ES", "ko_KR" or "EN" to a supported language.
 * Returns `undefined` when the primary subtag is not supported, so callers can
 * fall through to the next source in their detection chain.
 */
export function normalizeLanguage(tag: string | null | undefined): Language | undefined {
  if (!tag) return undefined;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(primary) ? primary : undefined;
}
