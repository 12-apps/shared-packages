import type { ReactNode } from 'react';

/**
 * THE `Transition` CONTRACT BOTH RENDERERS HONOUR: the variants, the direction
 * a slide comes from, and how a duration and an easing are chosen when the
 * caller gives none. No MUI and no react-native here: this file ships in both
 * declaration outputs.
 */
export type TransitionVariant = 'fade' | 'slide' | 'scale' | 'collapse' | 'grow' | 'zoom';
export type SlideDirection = 'up' | 'down' | 'left' | 'right';

/** One value for both ways, or one for entering and one for leaving. */
export type TransitionTiming<T> = T | { enter?: T; exit?: T };

export interface TransitionBaseProps {
  children: ReactNode;
  variant?: TransitionVariant;
  /** Used with the slide variant: the way the content travels as it comes in. */
  direction?: SlideDirection;
  /** In ms. */
  duration?: TransitionTiming<number>;
  /** In ms, before entering and before leaving. */
  delay?: number;
  /** A CSS timing function: `cubic-bezier(…)`, `linear` or one of the `ease` keywords. */
  easing?: TransitionTiming<string>;
  /** Shown when true; the content is mounted only while shown or leaving, unless `unmountOnExit` is false. */
  in?: boolean;
  /** Whether a Transition mounted with `in` runs its entrance. */
  appear?: boolean;
  /** Keeps the content out until the first entrance. */
  mountOnEnter?: boolean;
  /** Drops the content once it has left. The Transition sets it; `false` keeps the content mounted, hidden. */
  unmountOnExit?: boolean;
}

/** The three durations a variant picks from: MUI's `shorter`, `enteringScreen` and `standard`. */
export interface TransitionDurations {
  shorter: number;
  enteringScreen: number;
  standard: number;
}

/** The two curves a variant picks from: MUI's `easeOut` and `easeInOut`. */
export interface TransitionEasings {
  easeOut: string;
  easeInOut: string;
}

/** An explicit `duration` wins in either form; otherwise the variant picks one. */
export function pickDuration(
  durations: TransitionDurations,
  variant: TransitionVariant,
  duration?: TransitionTiming<number>,
): TransitionTiming<number> {
  if (typeof duration === 'number' || typeof duration === 'object') return duration;
  switch (variant) {
    case 'slide':
      return durations.enteringScreen;
    case 'fade':
    case 'scale':
    case 'grow':
    case 'zoom':
      return durations.shorter;
    default:
      return durations.standard;
  }
}

/** As above: an explicit `easing` wins, otherwise the variant picks one. */
export function pickEasing(
  easings: TransitionEasings,
  variant: TransitionVariant,
  easing?: TransitionTiming<string>,
): TransitionTiming<string> {
  if (typeof easing === 'string' || typeof easing === 'object') return easing;
  return variant === 'slide' ? easings.easeOut : easings.easeInOut;
}

/** The value for one way of a timing, `fallback` when the caller left that way out. */
export function timingFor<T>(timing: TransitionTiming<T>, way: 'enter' | 'exit', fallback: T): T {
  if (typeof timing === 'object' && timing !== null) return (timing as { enter?: T; exit?: T })[way] ?? fallback;
  return timing;
}
