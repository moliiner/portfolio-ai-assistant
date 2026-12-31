import type { Language } from '../../shared/languages.js';
import { en } from './en.js';
import { es } from './es.js';
import { ja } from './ja.js';
import { ko } from './ko.js';
import type { UiStrings } from './types.js';

export type { UiStrings } from './types.js';

export const STRINGS: Record<Language, UiStrings> = { en, es, ko, ja };

/** Replaces `{key}` placeholders; unknown placeholders are left as is. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
