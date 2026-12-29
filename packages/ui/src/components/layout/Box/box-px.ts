/**
 * An offset or a size (`width`, `height`, `minWidth`, `minHeight`, `maxWidth`)
 * that was MEASURED in px, or handed over in px by the host, or a small mark
 * drawn in px: `'px(56.5)'`, `'px(-16)'`. The web writes that very px, where a
 * plain number is design px and follows the type scale; native draws the same
 * number as dp. A length someone designed stays a plain number.
 */
export type BoxPx = `px(${number})`;

/** `T` once no value of it is spelled `px(N)`. */
export type WithoutPx<T> = { [K in keyof T]: Exclude<T[K], BoxPx> };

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
