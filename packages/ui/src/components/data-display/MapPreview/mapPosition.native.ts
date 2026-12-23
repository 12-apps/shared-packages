import type { LatLng } from './MapPreview.types';
import { toNativeDimension } from '../../layout/Spacer/Spacer.native';
import { DEFAULT_MAP_HEIGHT } from './MapPreview.metrics';

const HALF_TURN = 180;
const TURN = 360;
const POLE = 90;

const wrap = (degrees: number): number =>
  Math.abs(degrees) <= HALF_TURN ? degrees : ((((degrees + HALF_TURN) % TURN) + TURN) % TURN) - HALF_TURN;

/** A place on the globe: a drag stops at the poles and comes round the 180 meridian. */
export const onGlobe = ({ lat, lng }: LatLng): LatLng => ({
  lat: Math.max(-POLE, Math.min(POLE, lat)),
  lng: wrap(lng),
});

/** The degrees east from one longitude to another, the short way round. */
export const degreesEast = (from: number, to: number): number => wrap(to - from);

/** The map's height in dp, or a share of its parent's. `vh` reads the window; the rest is the web's own length. */
export function mapHeight(height: string | undefined, windowHeight: number): number | `${number}%` {
  const inWindow = height === undefined ? null : /^(\d+(?:\.\d+)?)vh$/.exec(height);
  if (inWindow) return (Number(inWindow[1]) * windowHeight) / 100;
  const dimension = toNativeDimension(height);
  return dimension === undefined || dimension === 'auto' ? DEFAULT_MAP_HEIGHT : dimension;
}
