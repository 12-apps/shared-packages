/**
 * Whether a range's presets fit one line as equal parts (ADR 0190), shared by
 * the web row (`data-views-preset-chips.tsx`) and the native one.
 */

/**
 * Whether `count` equal parts, each as wide as the widest label, fit `width`
 * with `gap` between them. Unmeasured (`null`: the server, jsdom, a native
 * row before its first layout) counts as fitting, so the row renders the
 * buttons it always rendered.
 */
export function presetsFitOneLine(width: number | null, widest: number, count: number, gap: number): boolean {
  if (width === null) return true;
  return widest * count + gap * (count - 1) <= width;
}
