import { Easing, type EasingFunction } from 'react-native';

/** The CSS timing keywords as the four numbers of their curve. */
export const CSS_CURVES = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type CssCurve = keyof typeof CSS_CURVES;

const easingOf = ([x1, y1, x2, y2]: readonly [number, number, number, number]): EasingFunction => Easing.bezier(x1, y1, x2, y2);

/**
 * THE CSS KEYWORDS AS REACT NATIVE EASINGS, BUILT ONCE. React Native's own
 * `Easing.ease` is another curve. One function per keyword for the whole
 * library: a run keyed on its easing restarts when handed a new function, so
 * none is built during a render.
 */
export const CSS_EASINGS: Readonly<Record<CssCurve, EasingFunction>> = {
  ease: easingOf(CSS_CURVES.ease),
  'ease-in': easingOf(CSS_CURVES['ease-in']),
  'ease-out': easingOf(CSS_CURVES['ease-out']),
  'ease-in-out': easingOf(CSS_CURVES['ease-in-out']),
};

/** Whether a CSS timing string is one of the keywords. */
export const isCssCurve = (value: string): value is CssCurve => Object.prototype.hasOwnProperty.call(CSS_CURVES, value);
