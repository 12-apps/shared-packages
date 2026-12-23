import * as React from 'react';

import {
  drawOrder,
  extent,
  geometryCache,
  hitRegion,
  projectionAt,
  type DrawnRegion,
  type PlaneBox,
  type PlanePoint,
  type Projection,
} from './RegionMap.helpers';
import type { RegionMapProps } from './RegionMap.types';
import { centreOf, reachBox, viewWithin } from './RegionMap.view';

// What both `RegionMap` renderers draw from, derived from the props: no DOM here.

/** What the drawing needs, derived from the props. */
export interface RegionModel {
  /** The square shown, or null when there is nothing to centre on. */
  view: PlaneBox | null;
  /** The projection drawn with, or null when there is nothing to centre on. */
  projection: Projection | null;
  drawn: DrawnRegion[];
  /** Radii drawn, in metres; empty without circles. */
  radii: number[];
  outermostMetres: number | null;
}

/** A tap reaches an area this close: a share of the view (~8 px on a phone). */
const TOLERANCE_SHARE = 1 / 45;

/** Which area a finger on this point of the plane means: the smallest within a few pixels. */
export function regionNear(drawn: readonly DrawnRegion[], point: PlanePoint, view: PlaneBox): string | null {
  return hitRegion(
    drawn.map((d) => ({ id: d.id, geometry: d.geometry })),
    point,
    view.spanX * TOLERANCE_SHARE,
  );
}

/** The projection and geometry cache for a centre, or nulls without one. */
function useGeometry(origin: { latitude: number; longitude: number } | null): {
  projection: Projection | null;
  geometryOf: ReturnType<typeof geometryCache> | null;
} {
  const lat = origin?.latitude ?? null;
  const lng = origin?.longitude ?? null;
  return React.useMemo(() => {
    if (lat === null || lng === null) return { projection: null, geometryOf: null };
    const projection = projectionAt({ latitude: lat, longitude: lng });
    return { projection, geometryOf: geometryCache(projection) };
  }, [lat, lng]);
}

/**
 * The projection, the view and the areas in draw order.
 *
 * Geometry is projected once per `rings` identity and centre
 * (`geometryCache`), so a toggle — which changes `excluded`, not `rings` —
 * re-projects nothing.
 */
export function useRegionModel({
  regions,
  center,
  circles = [],
  reach,
  viewport,
}: Pick<RegionMapProps, 'regions' | 'center' | 'circles' | 'reach' | 'viewport'>): RegionModel {
  const { projection, geometryOf } = useGeometry(center ?? centreOf(regions));
  const radii = circles.map((c) => c.radiusMetres);
  const outermostMetres = extent(radii)?.max ?? null;
  const view =
    projection === null || geometryOf === null
      ? null
      : viewport ?? viewWithin(outermostMetres, reachBox(reach, projection), () =>
          regions.map((r) => geometryOf(r.rings).bounds),
        );
  const drawn = geometryOf && view ? drawOrder(regions, geometryOf, view) : [];
  return { view, projection, drawn, radii, outermostMetres };
}
