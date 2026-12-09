import { rgb, type Color } from "pdf-lib";

/** PDF user space is 1/72 of an inch, so a millimetre is this many points. */
const PT_PER_MM = 72 / 25.4;

/** Millimetres to points, the unit every other measure in this package takes. */
export function mm(value: number): number {
  return value * PT_PER_MM;
}

/** A page size, in points: `[width, height]`. */
export type PageSize = readonly [width: number, height: number];

/** The common paper sizes, portrait, in points. */
export const PAGE_SIZES = Object.freeze({
  A3: [841.89, 1190.55] as PageSize,
  A4: [595.28, 841.89] as PageSize,
  A5: [419.53, 595.28] as PageSize,
  A6: [297.64, 419.53] as PageSize,
  LETTER: [612, 792] as PageSize,
  LEGAL: [612, 1008] as PageSize,
});

export type PageSizeName = keyof typeof PAGE_SIZES;

/** The blank band kept on each side of a page, in points. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** A colour as `#rgb` or `#rrggbb`. */
export type HexColor = `#${string}`;

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The pdf-lib colour for a hex string; throws on anything that is not one. */
export function toColor(hex: HexColor): Color {
  if (!HEX.test(hex)) throw new TypeError(`Not a #rgb or #rrggbb colour: ${hex}`);
  const digits = hex.length === 4 ? [...hex.slice(1)].map((d) => d + d).join("") : hex.slice(1);
  const channel = (at: number): number => Number.parseInt(digits.slice(at, at + 2), 16) / 255;
  return rgb(channel(0), channel(2), channel(4));
}

export function resolveSize(size: PageSizeName | PageSize | undefined): PageSize {
  if (size === undefined) return PAGE_SIZES.A4;
  const found = typeof size === "string" ? PAGE_SIZES[size] : size;
  if (!found) throw new TypeError(`Unknown page size: ${String(size)}`);
  const [width, height] = found;
  if (!(width > 0 && height > 0)) throw new RangeError("A page size needs a positive width and height.");
  return found;
}

export function resolveMargins(margins: number | Partial<Margins> | undefined): Margins {
  const fallback = mm(15);
  if (typeof margins === "number") return { top: margins, right: margins, bottom: margins, left: margins };
  return {
    top: margins?.top ?? fallback,
    right: margins?.right ?? fallback,
    bottom: margins?.bottom ?? fallback,
    left: margins?.left ?? fallback,
  };
}
