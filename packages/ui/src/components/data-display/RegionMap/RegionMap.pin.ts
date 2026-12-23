import { METRES_PER_DEGREE, type PlaneBox, type PlanePoint, type Projection } from './RegionMap.helpers';
import type { RegionMapCenter, RegionMapCopy, RegionMapDot, RegionMapGhost, RegionMapPin } from './RegionMap.types';

// The movable centre's arithmetic, read by both `RegionMap` renderers.

/** The movable centre and what is drawn with it, as the drawing receives it. */
export interface Moving {
  center: RegionMapCenter;
  pin?: RegionMapPin;
  ghost?: RegionMapGhost;
  dots?: readonly RegionMapDot[];
  copy: RegionMapCopy;
}

/** The flat projection's inverse around `center` — it is linear. */
export function latLngAt(center: RegionMapCenter, point: PlanePoint): RegionMapCenter {
  const kx = METRES_PER_DEGREE * Math.cos((center.latitude * Math.PI) / 180);
  return { latitude: center.latitude - point.y / METRES_PER_DEGREE, longitude: center.longitude + point.x / kx };
}

/** A point of the plane as fractions of the view (0..1 across, 0..1 down). */
export function fractionOf(view: PlaneBox, point: PlanePoint): PlanePoint {
  return { x: (point.x - view.minX) / view.spanX, y: (point.y - view.minY) / view.spanY };
}

/** Keep a fraction inside the view, a hair in from its edge (the mock's clamp). */
const clampFraction = (value: number): number => Math.min(0.995, Math.max(0.005, value));

/** The point at these fractions of the view, kept inside it. */
export function pointWithin(view: PlaneBox, at: PlanePoint): PlanePoint {
  return { x: view.minX + clampFraction(at.x) * view.spanX, y: view.minY + clampFraction(at.y) * view.spanY };
}

/** Arrow keys, as metres east and north per press. */
export const ARROWS: Record<string, readonly [east: number, north: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** One arrow key: 50 m unless the host says otherwise. */
const DEFAULT_STEP_METRES = 50;

/** Where one arrow key puts the pin, kept inside the view by the same clamp a drag gets. */
export function nudged(
  { pin, center, projection, view }: { pin: RegionMapPin; center: RegionMapCenter; projection: Projection; view: PlaneBox },
  [east, north]: readonly [east: number, north: number],
): RegionMapCenter {
  const step = pin.stepMetres ?? DEFAULT_STEP_METRES;
  const plane = projection.project([pin.at.latitude, pin.at.longitude]);
  return latLngAt(center, pointWithin(view, fractionOf(view, { x: plane.x + east * step, y: plane.y - north * step })));
}

/** Nice lengths a scale bar may take, in metres. */
const SCALE_STEPS = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

/** The longest nice length that fits in a quarter of the drawing's width. */
export function scaleMetres(view: PlaneBox): number {
  const quarter = view.spanX / 4;
  return SCALE_STEPS.filter((step) => step <= quarter).at(-1) ?? SCALE_STEPS[0]!;
}
