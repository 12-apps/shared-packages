/**
 * OUR OWN WORDS ON A GROUND A PART PAINTS (FUT-8028), the same for the web and the native build: on a Box a role
 * fills and on a gradient Card, each holds the theme's number for text, or reads as well as the theme's better end.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { cardGradient } from '../../../layout/Card/Card.gradient';
import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';

type Any = React.ComponentType<Record<string, unknown>>;

export interface WordParts {
  /** The prop a part takes its test id by. */
  id: string;
  /** How many of a gradient's stops the build paints: the native Card draws the first one only. */
  stops?: number;
  Box: Any;
  Card: Any;
  Text: Any;
  Heading: Any;
  Paragraph: Any;
  Link: Any;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
}

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a pale brand': { palette: { primary: '#A7F3D0', secondary: '#FDE68A' } },
};
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

export function describeWordsOnAGround(name: string, { id, stops, Box, Card, Text, Heading, Paragraph, Link, Provider }: WordParts): void {
  const words: Record<string, React.ReactElement> = {
    ...Object.fromEntries(ROLES.flatMap((color) => [
      [`Text ${color}`, <Text color={color} />],
      [`Heading ${color}`, <Heading color={color} />],
      [`Paragraph ${color}`, <Paragraph color={color} />],
    ])),
    'Text primary light': <Text color="primary" ink="light" />,
    'Text primary on its fill': <Text color="primary" ink="onFill" />,
    'Paragraph muted': <Paragraph variant="muted" />,
    'Paragraph small': <Paragraph variant="small" />,
    Link: <Link to="/a" />,
  };
  const all = Object.entries(words).map(([key, word]) => React.cloneElement(word, { key, [id]: key }, 'a'));

  /** Every word that reads under the theme's number, and under what the better of white and black does there. */
  const low = (theme: UiTheme, grounds: readonly string[]): string[] => {
    const { text } = theme.contrast;
    const reads = (ink: string): number => worstRatio(ink, grounds, text);
    const wanted = Math.min(text, Math.max(reads('#ffffff'), reads('#000000'))) - 0.02;
    return Object.keys(words)
      .map((key) => [key, reads(getComputedStyle(screen.getByTestId(key)).color)] as const)
      .filter(([, ratio]) => ratio < wanted)
      .map(([key, ratio]) => `${key} ${ratio.toFixed(2)}`);
  };

  describe.each(Object.entries(THEMES))(`words of our own on a painted ground (${name}), %s`, (_theme, options) => {
    afterEach(cleanup);
    const theme = createUiTheme(options);

    it.each(ROLES)('a Box filled with %s', (role) => {
      render(<Provider theme={theme}><Box bg={role} {...{ [id]: 'box' }}>{all}</Box></Provider>);
      expect(low(theme, [inkOn(getComputedStyle(screen.getByTestId('box')).backgroundColor, theme.palette.background.default)])).toEqual([]);
    });

    it.each([false, true])('a gradient Card, clickable: %s', (interactive) => {
      render(<Provider theme={theme}><Card variant="gradient" interactive={interactive}>{all}</Card></Provider>);
      expect(low(theme, cardGradient(theme, [theme.palette.primary, theme.palette.secondary], interactive).grounds.slice(0, stops))).toEqual([]);
    });
  });
}
