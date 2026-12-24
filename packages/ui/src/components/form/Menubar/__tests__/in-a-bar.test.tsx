import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react';
import * as React from 'react';

import { describeWhatABarHolds } from './in-a-bar.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box';
import { Card } from '../../../layout/Card';
import { Text } from '../../../typography/Text';
import { Button } from '../../Button';
import { Checkbox } from '../../Checkbox';
import { Switch } from '../../Switch';
import { Menubar } from '../index';

/** Drops the rules of the renders before: jsdom walks them all for every style it computes. */
const FreshSheet = () => {
  const cache = useEmotionCache();
  React.useState(() => {
    cache?.sheet.flush();
    if (cache) cache.inserted = {};
  });
  return null;
};
const Fresh = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }) => (
  <UiProvider theme={theme}>
    <FreshSheet />
    {children}
  </UiProvider>
);

/** Every style rule, those inside a media query too: jsdom applies no `:hover`. */
const rulesIn = (rules: CSSRuleList): CSSStyleRule[] => Array.from(rules).flatMap((rule) => ('selectorText' in rule ? [rule as CSSStyleRule] : 'media' in rule && !(rule as CSSMediaRule).media.mediaText.includes('none') ? rulesIn((rule as CSSMediaRule).cssRules) : []));

const hover = (node: Element) => {
  // The rules that name the node's own class: what a bar writes for a quiet Button inside it is not read here.
  const names = Array.from(node.classList, (name) => `.${name}:hover`);
  const rules = Array.from(document.styleSheets)
    .flatMap((sheet) => rulesIn(sheet.cssRules))
    .filter(({ selectorText }) => selectorText.split(',').some((each) => names.includes(each.trim())));
  const last = (name: string): string => rules.map(({ style }) => style.getPropertyValue(name).trim()).filter(Boolean).at(-1) ?? '';
  // Under a gradient the rule's plain colour is not seen.
  const blended = getComputedStyle(node).backgroundImage.includes('gradient');
  const fill = blended ? undefined : [last('background-color'), last('--variant-textBg')].find((each) => /^(#|rgb)/.test(each));
  return { fill, brightness: Number(/brightness\(([\d.]+)\)/.exec(last('filter'))?.[1] ?? 1) };
};

describeWhatABarHolds('web', {
  Provider: Fresh as never,
  Menubar: Menubar as never,
  Box: Box as never,
  Card: Card as never,
  Text: Text as never,
  Switch: Switch as never,
  Checkbox: Checkbox as never,
  Button: Button as never,
  hover,
});
