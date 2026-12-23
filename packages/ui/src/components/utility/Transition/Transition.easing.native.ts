import { Easing, type EasingFunction } from 'react-native';

import { CSS_EASING_KEYWORDS, TRANSITION_EASINGS } from './Transition.metrics';

const BEZIER = /^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/;

const curve = (points: readonly number[]): EasingFunction | null =>
  points.length === 4 && points.every(Number.isFinite)
    ? Easing.bezier(points[0] as number, points[1] as number, points[2] as number, points[3] as number)
    : null;

function parsed(value: string): EasingFunction | null {
  const css = value.trim();
  if (css === 'linear') return Easing.linear;
  const keyword = CSS_EASING_KEYWORDS[css];
  if (keyword) return curve(keyword);
  const bezier = BEZIER.exec(css);
  return bezier ? curve(bezier.slice(1).map(Number)) : null;
}

/**
 * A CSS timing function as React Native runs it: `cubic-bezier(…)`, `linear`
 * and the `ease` keywords. Anything else (`steps()`, a typo) runs MUI's
 * `easeInOut`, the web's own default, rather than throwing mid-animation.
 */
export function cssEasing(value: string): EasingFunction {
  return parsed(value) ?? (parsed(TRANSITION_EASINGS.easeInOut) as EasingFunction);
}
