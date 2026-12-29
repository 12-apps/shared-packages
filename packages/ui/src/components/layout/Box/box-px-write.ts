import { parsePx } from './box-px';

/** `layout` with each `px(N)` written by `write`; every other value as it was. Which props take one is their type's to say. */
export const writePx = <L extends object>(layout: L, write: (px: number) => string | number): L =>
  Object.fromEntries(
    Object.entries(layout).map(([key, value]) => {
      const px = parsePx(value);
      return [key, px === null ? value : write(px)];
    }),
  ) as L;
