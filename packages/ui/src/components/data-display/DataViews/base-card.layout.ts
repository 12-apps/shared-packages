import { BASE_CARD } from "./card-surface.metrics";

/**
 * The top margin each stacked slot needs, in spacing units.
 *
 * The overlays are absolute, so they cost the flow nothing — over MEDIA that is
 * the whole point (a checkbox on a thumbnail reads as a checkbox on a
 * thumbnail). Over TEXT it is a collision: a title-only tile started its first
 * line at the padding edge, directly under the checkbox, and rendered
 * `Selecionada` with the box sitting on the `Se`. So when nothing pictorial is
 * there to absorb them, whichever block comes first clears the band instead.
 */
export function contentGaps(opts: {
  hasMedia: boolean;
  hasBody: boolean;
  overlays: boolean;
  pad: number;
}): { body: number; caption: number } {
  const { hasMedia, hasBody, overlays, pad } = opts;
  const gap = pad * BASE_CARD.slotGapFactor;
  const clear = !hasMedia && overlays ? Math.max(0, BASE_CARD.overlayBandUnits - pad) : 0;
  return { body: hasMedia ? gap : clear, caption: hasMedia || hasBody ? gap : clear };
}
