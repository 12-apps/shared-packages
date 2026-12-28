import * as React from 'react';

import { brandInkCases } from './brand-ink.cases';
import { familyInkCases, SCHEMES, type Brand, type Mode, type Renderer, type Stated } from './family-ink.cases';
import { inkBandCases } from './ink-band.cases';
import { onGroundCases } from './on-ground.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Link } from '../../navigation/Link/Link.native';
import { Blockquote } from '../Blockquote/Blockquote.native';
import { Code } from '../Code/Code.native';
import { Heading } from '../Heading/Heading.native';
import { Paragraph } from '../Paragraph/Paragraph.native';
import { Text } from '../Text/Text.native';

const themeOf = (mode: Mode, stated: Stated, brand?: Brand) => {
  const { page, paper, body, muted, primary } = SCHEMES[mode];
  const built = createUiTheme({ mode, palette: { primary, ...brand, background: { default: page, paper } } });
  return { ...built, palette: { ...built.palette, text: { ...built.palette.text, primary: body, secondary: muted } }, ...stated };
};

const renderer: Renderer = {
  parts: { Text, Paragraph, Heading, Link, Code, Blockquote, Box },
  themed: (mode, stated, brand) => {
    const theme = themeOf(mode, stated, brand);
    return { theme, wrap: (children) => <UiProvider theme={theme}>{children}</UiProvider> };
  },
  Respread: function Respread({ change, children }) {
    const outer = useUiTheme();
    return <UiThemeContext.Provider value={{ ...outer, ...change }}>{children}</UiThemeContext.Provider>;
  },
  nested: (mode, stated, children) => (
    <UiProvider theme={themeOf(mode, stated)}>
      <UiProvider theme={themeOf(mode === 'light' ? 'dark' : 'light', stated)}>{children}</UiProvider>
    </UiProvider>
  ),
};

familyInkCases(renderer);
brandInkCases(renderer);
inkBandCases(renderer);
onGroundCases(renderer);
