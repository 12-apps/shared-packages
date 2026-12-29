import { parsePx } from './box-px';

/** The props that take a `BoxPx`, as the resolver names them. */
const PX_SPELLED = ['minHeight', 'maxWidth', 'top', 'right', 'bottom', 'left'] as const;
type PxSpelled = (typeof PX_SPELLED)[number];

/** `layout` with each `px(N)` written by `write`; every other value as it was. */
export function writePx<L extends Partial<Record<PxSpelled, unknown>>>(layout: L, write: (px: number) => string | number): L {
  const written = { ...layout };
  for (const key of PX_SPELLED) {
    const px = parsePx(layout[key]);
    if (px !== null) written[key] = write(px) as L[PxSpelled];
  }
  return written;
}
