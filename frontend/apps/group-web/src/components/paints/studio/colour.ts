/**
 * colour.ts — small colour maths for the Shade Studio.
 *
 * - readableTextColour: dark or light label text, whichever has more contrast
 *   (WCAG contrast ratio), so the label is readable on every shade.
 * - matchingShades: the closest shades by how the eye sees colour (CIE Lab).
 */

import type { Shade } from './shades';

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export const LABEL_DARK = '#1B1A17';
export const LABEL_LIGHT = '#FFFFFF';

/** Text colour for words printed ON the shade. */
export function readableTextColour(hex: string): string {
  return contrastRatio(hex, LABEL_DARK) >= contrastRatio(hex, LABEL_LIGHT) ? LABEL_DARK : LABEL_LIGHT;
}

/** True for very light shades that need a thin outline to stay visible on white. */
export function isVeryLight(hex: string): boolean {
  return luminance(hex) > 0.82;
}

// ---- CIE Lab (D65) for "looks similar" ------------------------------------
function toLab(hex: string): [number, number, number] {
  const lin = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const [r, g, b] = lin;
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

export function colourDistance(a: string, b: string): number {
  const [l1, a1, b1] = toLab(a);
  const [l2, a2, b2] = toLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** The `count` shades that look closest to `shade` (never the shade itself). */
export function matchingShades(shade: Shade, all: Shade[], count = 6): Shade[] {
  return all
    .filter((s) => s.code !== shade.code)
    .map((s) => ({ s, d: colourDistance(shade.hex, s.hex) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, count)
    .map((x) => x.s);
}
