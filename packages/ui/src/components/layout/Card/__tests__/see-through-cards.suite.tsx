/**
 * A CARD THAT DOES NOT HIDE WHAT IT STANDS ON (FUT-8028), the same for the web and the native build: on a Box a role
 * fills and on a gradient Card, the words inside a glass, a section or a `surface="transparent"` Card are calculated
 * on what shows through it. A Card with a paper starts its content on the page again.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import type { CardVariant } from '../Card.base';
import { cardGradient } from '../Card.gradient';

type Any = React.ComponentType<Record<string, unknown>>;

export interface CardParts {
  /** The prop a part takes its test id by. */
  id: string;
  /** How many of a gradient's stops the build paints: the native Card draws the first one only. */
  stops?: number;
  Box: Any;
  Card: Any;
  Text: Any;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  washes: (theme: UiTheme, variant: CardVariant, interactive: boolean) => readonly string[] | undefined;
}

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
};
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const CARDS: Record<string, { variant?: CardVariant; interactive?: boolean; accent?: string; surface?: string }> = {
  'a glass Card': { variant: 'glass' },
  'a glass Card that lifts': { variant: 'glass', interactive: true },
  'a section Card': { variant: 'section' },
  'a section Card that lifts': { variant: 'section', interactive: true },
  'an accent Card with no surface': { accent: 'warning', surface: 'transparent' },
};
const PAPERS: Record<string, Record<string, unknown>> = {
  'an elevated Card': {},
  'an outlined Card': { variant: 'outlined' },
  'a neumorphic Card': { variant: 'neumorphic' },
  'an accent Card on its paper': { accent: 'warning' },
};

export function describeSeeThroughCards(name: string, { id, stops, Box, Card, Text, Provider, washes }: CardParts): void {
  const words = ROLES.map((color) => <Text key={color} color={color} {...{ [id]: color }}>a</Text>);
  const inkOf = (testId: string): string => getComputedStyle(screen.getByTestId(testId)).color;

  describe.each(Object.entries(THEMES))(`a see-through Card (${name}), %s`, (_theme, options) => {
    afterEach(cleanup);
    const theme = createUiTheme(options);
    const { palette, contrast } = theme;
    const { rest, hover } = cardGradient(theme, [palette.primary, palette.secondary].slice(0, stops), false);
    const surfaces: Record<string, { on: (part: React.ReactNode) => React.ReactNode; grounds: () => string[] }> = {
      'a Box filled with primary': {
        on: (part) => <Box bg="primary" {...{ [id]: 'surface' }}>{part}</Box>,
        grounds: () => [inkOn(getComputedStyle(screen.getByTestId('surface')).backgroundColor, palette.background.default)],
      },
      'a gradient Card': { on: (part) => <Card variant="gradient">{part}</Card>, grounds: () => [...rest, ...hover] },
    };

    describe.each(Object.entries(surfaces))('on %s', (_surface, { on, grounds }) => {
      it.each(Object.entries(CARDS))('%s: every role word reads on what shows through', (_card, props) => {
        render(<Provider theme={theme}>{on(<Card {...props}>{words}</Card>)}</Provider>);
        const fills = (props.variant && washes(theme, props.variant, props.interactive ?? false)) ?? [];
        const under = grounds().flatMap((ground) => (fills.length === 0 ? [ground] : fills.map((fill) => inkOn(fill, ground))));
        const reads = (ink: string): number => worstRatio(ink, under, contrast.text);
        const wanted = Math.min(contrast.text, Math.max(reads('#ffffff'), reads('#000000'))) - 0.02;
        const low = ROLES.filter((role) => reads(inkOf(role)) < wanted).map((role) => `${role} ${reads(inkOf(role)).toFixed(2)}`);
        expect(low).toEqual([]);
      });

      it.each(Object.entries(PAPERS))('%s: its words are the page\'s', (_card, props) => {
        render(<Provider theme={theme}><Card {...props}>{words}</Card></Provider>);
        const onPage = ROLES.map(inkOf);
        cleanup();
        render(<Provider theme={theme}>{on(<Card {...props}>{words}</Card>)}</Provider>);
        expect(ROLES.map(inkOf)).toEqual(onPage);
      });
    });
  });
}
