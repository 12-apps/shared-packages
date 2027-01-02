import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react';
import * as React from 'react';

import { emittedCss } from '../../../layout/SettingCard/__tests__/emitted-css';

/** What a web Button writes in the page, read off the rules Emotion emitted for it: shared by the tests of its label. */

const COLOUR = /rgba?\([^)]*\)|#[\da-f]{3,8}/giu;

/** The last `property` of the rules `applies` picks. */
export const written = (css: string, property: string, applies: (selector: string) => boolean): string | undefined => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)/gu)].filter(([, selector = '']) => applies(selector.trim()));
  const found = rules.flatMap(([, , body = '']) => [...body.matchAll(new RegExp(`(?:^|;)\\s*${property}:([^;]+)`, 'gu'))].map((match) => match[1] ?? ''));
  return found[found.length - 1];
};

export const isOff = (selector: string): boolean => /^\.css-[\w-]+\.Mui-disabled$/u.test(selector);
export const isBare = (selector: string): boolean => /^\.css-[\w-]+$/u.test(selector);
export const isHovered = (selector: string): boolean => /^\.css-[\w-]+:hover$/u.test(selector);

/** The label and the fill `button` writes in the state `isLit` picks, over its rest: a browser weighs `.Mui-disabled` over the bare class, so that one is asked first. */
export const paintedLook = (button: Element, isLit = isBare): { ink: string; fills: string[] } => {
  const css = emittedCss(button);
  const read = (property: string): string | undefined => written(css, property, isLit) ?? written(css, property, isBare);
  const image = read('background-image')?.match(COLOUR) ?? read('background')?.match(COLOUR);
  const fill = read('background-color');
  return { ink: read('color') ?? '', fills: image ? [...image] : fill && fill !== 'transparent' ? [fill] : [] };
};

/** Empties Emotion's sheet when a look is over: a rule left there is read again by every later look, thousands of them here. */
export function ForgetsItsRules(): null {
  const cache = useEmotionCache();
  React.useEffect(() => () => {
    if (!cache) return;
    cache.sheet.flush();
    cache.inserted = {};
    cache.registered = {};
  }, [cache]);
  return null;
}
