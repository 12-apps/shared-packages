import { type Absolutes, absoluteAway, inkOn, nearestToward, worstRatio } from './hold-contrast';
import { surfaceAround, type SurfaceKeys, type Surfaced } from './page-around';

/** What a part draws round itself, and each fill it lays inside that, see-through or not. */
export interface Frame {
  edge: string;
  fills: readonly string[];
}

/**
 * THE EDGE OF A PART THAT LAYS A FILL OF ITS OWN ON A GRADIENT CARD (FUT-8028).
 *
 * Its edge or its fill shows where it ends: one that reads `min` on the Card is enough. Where the Card's stops moved
 * and left neither, and the edge reads less than on those stops as typed, the edge moves away from the fill to the
 * nearest step that reads again. Everywhere else it is as typed.
 */
export const framedEdge = (around: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }, { edge, fills }: Frame, min: number, ends: Absolutes): string => {
  const surface = surfaceAround(around);
  const [paper] = fills;
  if (!surface || paper === undefined) return edge;
  // The edge lies on the part's own fill, and is seen against the Card beside it.
  const edgeReads = (color: string, fill: string, ground: string): number => worstRatio(inkOn(color, inkOn(fill, ground)), [ground], min);
  const pairs = surface.grounds.flatMap((ground, i) => fills.map((fill) => ({ fill, ground, typed: surface.typedOn[i] ?? ground })));
  const lost = pairs.filter(({ fill, ground, typed }) => {
    const now = edgeReads(edge, fill, ground);
    return now < min && worstRatio(fill, [ground], min) < min && now < edgeReads(edge, fill, typed);
  });
  if (lost.length === 0) return edge;
  const away = absoluteAway(inkOn(paper, surface.grounds[0] ?? paper), ends);
  return nearestToward(edge, away, (next) => lost.every(({ fill, ground }) => edgeReads(next, fill, ground) >= min));
};
