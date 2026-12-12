/**
 * Colour helpers to keep a configurable brand colour WCAG AA compliant:
 * text placed on the primary colour switches between white and near-black,
 * whichever contrasts more.
 */

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return 1;
  const [hi, lo] = [relativeLuminance(ra), relativeLuminance(rb)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

export const LIGHT_TEXT = '#ffffff';
/**
 * Pure black, not a softer near-black: with white and black as the two options,
 * every background reaches at least ~4.58:1 with one of them (AA for body text).
 * A near-black such as #111827 drops to 4.49:1 on mid grey (#808080).
 */
export const DARK_TEXT = '#000000';

/** Text colour for content drawn on `background`: whichever of white / near-black contrasts more. */
export function readableTextOn(background: string): string {
  return contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT)
    ? LIGHT_TEXT
    : DARK_TEXT;
}

/**
 * Colour for UI accents (focus rings, borders) on `surface`: the brand colour
 * if it reaches the 3:1 non-text contrast minimum, otherwise `fallback`.
 */
export function accentOn(surface: string, primary: string, fallback: string): string {
  return contrastRatio(primary, surface) >= 3 ? primary : fallback;
}
