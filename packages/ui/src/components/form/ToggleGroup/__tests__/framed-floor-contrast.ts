import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';

/** `ink` as it is painted on `ground`: its own alpha composited over it, opaque. */
const paintedOn = (ink: string, ground: string): string => blend(ground, ink, decomposeColor(ink).values[3] ?? 1);

/** The contrast of `ink` painted on `ground`, itself painted on what is `under` it. */
export function contrastOf(ink: string, ground: string, under: string = ground): number {
  const solid = paintedOn(ground, under);
  return getContrastRatio(paintedOn(ink, solid), solid);
}
