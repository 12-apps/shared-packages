import React from 'react';

import type { DrawnRegion, PlaneBox } from './RegionMap.helpers';
import { regionNear, useRegionModel, type RegionModel } from './RegionMap.model';
import type { RegionMapProps } from './RegionMap.types';

/** What the drawing needs, derived from the props. */
export interface RegionMapModel extends RegionModel {
  /** The tap handlers for the drawing's `<svg>`. */
  onPointerDown: (event: React.PointerEvent<SVGSVGElement>) => void;
  onClick: (event: React.MouseEvent<SVGSVGElement>) => void;
}

/** The click, in the drawing's own coordinates — or null where it cannot be read. */
function svgPoint(event: React.MouseEvent<SVGSVGElement>): { x: number; y: number } | null {
  const svg = event.currentTarget;
  const matrix = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (!matrix || typeof DOMPoint === 'undefined') return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
}

/** Which area a click or tap means — see `useRegionMap`. */
function tappedRegion(
  event: React.MouseEvent<SVGSVGElement>,
  pointer: string,
  drawn: readonly DrawnRegion[],
  view: PlaneBox,
): string | null {
  const targetId = (event.target as Element).getAttribute('data-region-id');
  if (pointer === 'mouse' && targetId) return targetId;
  const point = svgPoint(event);
  if (point === null) return targetId;
  return regionNear(drawn, point, view);
}

/**
 * `useRegionModel`, and the tap handlers.
 *
 * A MOUSE click on a path is that path's area: a pointer is precise. Any
 * other tap — a finger, a pen — goes to `hitRegion`: the smallest area within
 * a few pixels, so a sliver beside a big area is reachable from the map.
 */
export function useRegionMap({
  onToggle,
  ...props
}: Pick<RegionMapProps, 'regions' | 'center' | 'circles' | 'reach' | 'viewport' | 'onToggle'>): RegionMapModel {
  const model = useRegionModel(props);
  const { view, drawn } = model;
  const pointerType = React.useRef<string>('mouse');

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>): void => {
    pointerType.current = event.pointerType || 'mouse';
  };

  const onClick = (event: React.MouseEvent<SVGSVGElement>): void => {
    if (!onToggle || view === null) return;
    const hit = tappedRegion(event, pointerType.current, drawn, view);
    if (hit) onToggle(hit);
  };

  return { ...model, onPointerDown, onClick };
}
