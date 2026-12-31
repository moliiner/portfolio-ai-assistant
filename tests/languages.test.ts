import { describe, expect, it } from 'vitest';
import { isSupportedLanguage, normalizeLanguage } from '../src/shared/languages.js';

describe('normalizeLanguage', () => {
  it.each([
    ['es-ES', 'es'],
    ['ko_KR', 'ko'],
    ['ja-JP', 'ja'],
    ['EN', 'en'],
    ['  en-us ', 'en'],
  ])('maps %s to %s', (input, expected) => {
    expect(normalizeLanguage(input)).toBe(expected);
  });

  it.each([['fr-FR'], [''], [null], [undefined]])('returns undefined for %s', (input) => {
    expect(normalizeLanguage(input)).toBeUndefined();
  });
});

describe('isSupportedLanguage', () => {
  it('accepts only exact supported codes', () => {
    expect(isSupportedLanguage('ko')).toBe(true);
    expect(isSupportedLanguage('ko-KR')).toBe(false);
    expect(isSupportedLanguage(42)).toBe(false);
  });
});
