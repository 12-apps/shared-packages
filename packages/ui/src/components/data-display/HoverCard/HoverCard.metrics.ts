import type { HoverCardAnimation, HoverCardPlacement, HoverCardVariant } from './HoverCard.base';
import type { Align, Side } from '../../../platform/side-placement';

/** The card's numbers, read by both builds. Lengths in design px, spacings in theme units. */

/** The edge the card sits on, ignoring the `-start`/`-end` alignment suffix. */
export const sideOf = (placement: HoverCardPlacement): Side => {
  if (placement.startsWith('top')) return 'top';
  if (placement.startsWith('left')) return 'left';
  if (placement.startsWith('right')) return 'right';
  return 'bottom';
};

/** The end of the trigger the card lines up with, on native; the web reads the side alone. */
export const alignOf = (placement: HoverCardPlacement): Align => {
  if (placement.endsWith('-start')) return 'start';
  return placement.endsWith('-end') ? 'end' : 'center';
};

export const HOVER_CARD = {
  arrow: 8,
  offset: 8,
  minWidth: 200,
  maxWidth: 400,
  radiusUnits: 1.5,
  avatar: 48,
  loadingMinHeight: 80,
  spinner: 20,
} as const;

/** The padding of every variant without one of its own. */
const PADDING_UNITS = 2;
/** Detailed roomier, minimal tighter. */
const PADDING_BY_VARIANT: Partial<Record<string, number>> = { detailed: 3, minimal: 1.5 };

export const paddingUnits = (variant: string): number => PADDING_BY_VARIANT[variant] ?? PADDING_UNITS;

/** The divider's share in the card's border. */
export const BORDER_ALPHA: Record<HoverCardVariant, number> = { default: 0.2, glass: 0.2, detailed: 0.2, minimal: 0.1 };

/** The theme elevation each variant drops; `glass` has a shadow of its own. */
export const ELEVATION = { default: 8, detailed: 12, minimal: 4 } as const;

export const GLASS = { fillAlpha: 0.85, blur: 20, shadowY: 8, shadowBlur: 32, shadowAlpha: 0.12 } as const;

export const GLOW = { blur: 20, spread: 5, alpha: 0.3 } as const;

/** A ring in the card's own text colour. */
export const PULSE = { durationMs: 2000, spread: 10, fadeAt: 0.7 } as const;

/** How far a sliding card travels. */
export const TRAVEL = 8;
export const SCALE_FROM = 0.8;

export interface Entrance {
  durationMs: number;
  /** Where it comes from, in `TRAVEL`s. */
  from: { x: number; y: number };
  scale: boolean;
}

/** `fade` rises as `slide-up` does, faster: on the web they share a keyframe. */
export const ENTRANCES: Record<HoverCardAnimation, Entrance> = {
  fade: { durationMs: 200, from: { x: 0, y: 1 }, scale: false },
  scale: { durationMs: 200, from: { x: 0, y: 0 }, scale: true },
  'slide-up': { durationMs: 300, from: { x: 0, y: 1 }, scale: false },
  'slide-down': { durationMs: 300, from: { x: 0, y: -1 }, scale: false },
  'slide-left': { durationMs: 300, from: { x: 1, y: 0 }, scale: false },
  'slide-right': { durationMs: 300, from: { x: -1, y: 0 }, scale: false },
};
