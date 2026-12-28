import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { brandInkCases } from './brand-ink.cases';
import { familyInkCases, SCHEMES, type Brand, type Mode, type Renderer, type Stated } from './family-ink.cases';
import { inkBandCases } from './ink-band.cases';
import { onGroundCases } from './on-ground.cases';
import { Box } from '../../layout/Box/Box';
import { Link } from '../../navigation/Link/Link';
import { Blockquote } from '../Blockquote/Blockquote';
import { Code } from '../Code/Code';
import { Heading } from '../Heading/Heading';
import { Paragraph } from '../Paragraph/Paragraph';
import { Text } from '../Text/Text';

const themeOf = (mode: Mode, stated: Stated, brand?: Brand) => {
  const { page, paper, body, muted, primary } = SCHEMES[mode];
  const palette = { mode, primary: { main: brand?.primary ?? primary }, ...(brand ? { secondary: { main: brand.secondary } } : {}), background: { default: page, paper }, text: { primary: body, secondary: muted } };
  return Object.assign(createTheme({ palette }), stated);
};

const renderer: Renderer = {
  parts: { Text, Paragraph, Heading, Link, Code, Blockquote, Box },
  themed: (mode, stated, brand) => {
    const theme = themeOf(mode, stated, brand);
    return { theme, wrap: (children) => <ThemeProvider theme={theme}>{children}</ThemeProvider> };
  },
  Respread: ({ change, children }) => <ThemeProvider theme={(outer: Theme) => ({ ...outer, ...change })}>{children}</ThemeProvider>,
  nested: (mode, stated, children) => (
    <ThemeProvider theme={themeOf(mode, stated)}>
      <ThemeProvider theme={themeOf(mode === 'light' ? 'dark' : 'light', stated)}>{children}</ThemeProvider>
    </ThemeProvider>
  ),
};

familyInkCases(renderer);
brandInkCases(renderer);
inkBandCases(renderer);
onGroundCases(renderer);
