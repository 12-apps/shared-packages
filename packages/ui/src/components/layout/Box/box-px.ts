/**
 * An offset or a `minHeight` that was MEASURED in px, or handed over in px by
 * the host: `'px(56.5)'`, `'px(-16)'`. The web writes that very px, where a
 * plain number is design px and follows the type scale; native draws the same
 * number as dp. A length someone designed stays a plain number.
 */
export type BoxPx = `px(${number})`;

/** `T` once no value of it is spelled `px(N)`. */
export type WithoutPx<T> = { [K in keyof T]: Exclude<T[K], BoxPx> };

/** The props that take a {@link BoxPx}, as the resolver names them. */
const PX_SPELLED = ['minHeight', 'top', 'right', 'bottom', 'left'] as const;
type PxSpelled = (typeof PX_SPELLED)[number];

const PX = /^px\((.+)\)$/u;

/** The number a `px(N)` spells, or `null` for any other value. */
export function parsePx(value: unknown): number | null {
  const spelled = typeof value === 'string' ? PX.exec(value)?.[1] : undefined;
  if (spelled === undefined) return null;
  const px = Number(spelled);
  return Number.isFinite(px) ? px : null;
}

/** `value` without its `px(N)` spelling, as native draws it. */
export function pxAsDp<V>(value: V): Exclude<V, BoxPx> | number {
  return parsePx(value) ?? (value as Exclude<V, BoxPx>);
}

/** `layout` with each `px(N)` written by `write`; every other value as it was. */
export function writePx<L extends Partial<Record<PxSpelled, unknown>>>(layout: L, write: (px: number) => string | number): L {
  const written = { ...layout };
  for (const key of PX_SPELLED) {
    const px = parsePx(layout[key]);
    if (px !== null) written[key] = write(px) as L[PxSpelled];
  }
  return written;
}
