import type { ReactNode } from 'react';

/** What the chip shows: at rest, following the finger, far enough to refresh, refreshing. */
export type PullRefreshPhase = 'idle' | 'pulling' | 'armed' | 'refreshing';

export interface PullRefreshPoint {
  x: number;
  y: number;
}

/** Where one move leaves the pull. */
export interface PullRefreshUpdate {
  phase: 'idle' | 'pulling' | 'armed';
  /** How far the chip has come down, in px. */
  distance: number;
  /** The gesture is a pull and no longer a scroll: the page stops moving under it. */
  claimed: boolean;
}

/** The arithmetic of a pull, which the caller owns: when it is one, how it resists, when it arms. */
export interface PullRefreshTracker {
  begin: (point: PullRefreshPoint) => void;
  move: (point: PullRefreshPoint) => PullRefreshUpdate;
  /** The finger lifted: `true` when the pull was armed. */
  release: () => boolean;
  cancel: () => void;
}

/** What a screen reader hears; the caller's words, so there are no defaults. */
export interface PullRefreshLabels {
  pulling: string;
  armed: string;
  refreshing: string;
}

export interface PullRefreshBaseProps {
  children?: ReactNode;
  /** `false` takes the gesture away; a pull in progress is dropped. Default `true`. */
  enabled?: boolean;
  /** A refresh is running. Controlled: only the caller starts and ends it. */
  refreshing: boolean;
  /** An armed pull was let go. Without it there is no gesture. */
  onRefresh?: () => void;
  labels: PullRefreshLabels;
  /** Web only: a device measures its own pull. Read when a finger lands, and kept until it lifts. */
  tracker: PullRefreshTracker;
  /** Web only: the distance, in px, at which the chip is fully out. The one the `tracker` arms at. */
  thresholdPx: number;
  /** Web only: whether a touch on `target` may start a pull. A device asks the scroller itself. */
  canStart: (target: EventTarget | null, host: HTMLElement) => boolean;
  /** Where the chip comes down from, from the top of the screen. A CSS length is web only. Default `0`. */
  offsetTop?: number | string;
  /** Web only: how high the chip is drawn. Default `1250`, over a `Drawer` and under a `Dialog`. */
  zIndex?: number | string;
  /**
   * Web only: the gesture's code is loaded the first time it is enabled, and
   * did not arrive. The children stay as they are, with no pull; it is tried
   * again the next time the gesture is enabled or mounted.
   */
  onLoadError?: (error: unknown) => void;
  /** On the web's host element; on a device, which has none, on the live region. */
  dataTestId?: string;
  /** On the chip; on a device, on the platform's refresh control. */
  indicatorTestId?: string;
}

export interface PullRefreshIndicatorBaseProps {
  phase: PullRefreshPhase;
  /** What a screen reader hears now; empty at rest. */
  status: string;
  offsetTop?: number | string;
  zIndex?: number | string;
  dataTestId?: string;
}

export const PULL_REFRESH_Z_INDEX = 1250;

/** The words for a phase; none at rest. */
export const pullRefreshStatus = (phase: PullRefreshPhase, labels: PullRefreshLabels): string =>
  phase === 'idle' ? '' : labels[phase];
