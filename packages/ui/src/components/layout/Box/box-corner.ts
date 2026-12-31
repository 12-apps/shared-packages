/**
 * A corner a number of px cannot say, on the layout `Box` and `Stack`:
 *
 * - `'1.5x'`: a multiple of the theme radius (`theme.shape.borderRadius`; on
 *   native `theme.radius.md`), as `sx={{ borderRadius: 1.5 }}`;
 * - `'50%'`: a percentage of the box, as CSS reads it;
 * - `'rem(12)'`: design px that follow the type scale, as
 *   `sx={{ borderRadius: sxRem(12) }}`; native draws 12dp.
 */
export type BoxCorner = `${number}x` | `${number}%` | `rem(${number})`;

export interface ParsedCorner {
  unit: 'x' | '%' | 'rem';
  value: number;
}

const CORNER = /^(?:rem\((.+)\)|(.+)(x|%))$/u;

/** A `gap` in design px that follow the type scale, `'rem(20)'`, as `sx={{ gap: sxRem(20) }}`; native draws 20dp. */
export type BoxRemGap = `rem(${number})`;

/** The corner a `radius` spells, or `null`: a number, a scale step, or a value no corner can be. */
export function parseCorner(radius: unknown): ParsedCorner | null {
  if (typeof radius !== 'string') return null;
  const match = CORNER.exec(radius);
  if (match === null) return null;
  const value = Number(match[1] ?? match[2]);
  if (!Number.isFinite(value) || value < 0) return null;
  return { unit: (match[3] as 'x' | '%' | undefined) ?? 'rem', value };
}

/** The design px a `rem(N)` spells, or `null` for any other value: how a padding says a rem length. */
export function parseRem(value: unknown): number | null {
  const parsed = parseCorner(value);
  return parsed?.unit === 'rem' ? parsed.value : null;
}
