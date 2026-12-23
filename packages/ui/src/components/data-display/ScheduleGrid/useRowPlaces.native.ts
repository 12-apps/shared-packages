import * as React from 'react';
import type { Insets, View } from 'react-native';

import type { TouchPoint } from '../../../platform/long-press-drag.native';

type Box = Pick<ReturnType<View['getBoundingClientRect']>, 'left' | 'right' | 'top' | 'bottom'>;

/** How a line's days lie across it, in px of this device. */
export interface DayTracks {
  dayCount: number;
  gap: number;
  /** The last column, or 0. */
  total: number;
  /** The names beside them and the gap after: a day scrolled under those is not under the finger. */
  names: number;
}

/** Where the lines of days are now, for a finger that no element under it can answer for. */
export interface RowPlaces {
  /** A person's line of days; returns how to forget it. */
  add: (view: React.RefObject<View | null>, rowId: string) => () => void;
  /** The cell under `point`, or nothing: between two, over the total, or outside `frame`, the names and the days that show. */
  at: (point: TouchPoint, frame: View | null, tracks: DayTracks) => { rowId: string; day: number } | null;
}

/** A touch counts from the page's corner and a box from the window's: the same but in a browser that has scrolled. */
const page = globalThis as { scrollX?: number; scrollY?: number };

const inWindow = ({ x, y }: TouchPoint): TouchPoint => ({ x: x - (page.scrollX ?? 0), y: y - (page.scrollY ?? 0) });

const holds = (box: Box, { x, y }: TouchPoint): boolean => x >= box.left && x < box.right && y >= box.top && y < box.bottom;

/** Whether `point` is on `view` where it is now, or as near as its press reaches. */
export function isOn(view: View, reach: Required<Insets>, point: TouchPoint): boolean {
  const { left, right, top, bottom } = view.getBoundingClientRect();
  const box = { left: left - reach.left, right: right + reach.right, top: top - reach.top, bottom: bottom + reach.bottom };
  return holds(box, inWindow(point));
}

/** The day `x` px into a line `width` wide; nothing in a gap or past the days. */
export function dayAt(x: number, width: number, { dayCount, gap, total }: Omit<DayTracks, 'names'>): number | null {
  const step = (width - (total ? total + gap : 0) + gap) / dayCount;
  const day = Math.floor(x / step);
  return day >= 0 && day < dayCount && x - day * step < step - gap ? day : null;
}

type Lines = Map<React.RefObject<View | null>, string>;

/** The line `point` is on, and its box. */
function lineAt(lines: Lines, point: TouchPoint): { rowId: string; box: Box } | null {
  for (const [view, rowId] of lines) {
    const box = view.current?.getBoundingClientRect();
    if (box && holds(box, point)) return { rowId, box };
  }
  return null;
}

function createRowPlaces(): RowPlaces {
  const lines: Lines = new Map();
  return {
    add: (view, rowId) => {
      lines.set(view, rowId);
      return () => void lines.delete(view);
    },
    at: (touched, frame, tracks) => {
      const point = inWindow(touched);
      const shown = frame?.getBoundingClientRect();
      if (!shown || !holds(shown, point) || point.x < shown.left + tracks.names) return null;
      const line = lineAt(lines, point);
      if (!line) return null;
      const day = dayAt(point.x - line.box.left, line.box.right - line.box.left, tracks);
      return day === null ? null : { rowId: line.rowId, day };
    },
  };
}

export function useRowPlaces(): RowPlaces {
  const [places] = React.useState(createRowPlaces);
  return places;
}
