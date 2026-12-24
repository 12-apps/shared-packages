/** What a gradient Alert HOLDS reads on the gradient (FUT-8028), the same for the web and the native build. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { blend, decomposeColor, recomposeColor } from '../../../../tokens/color';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { cardGradient } from '../../../layout/Card/Card.gradient';
import { GRADIENT, POINTER_STATES } from '../Alert.metrics';

type Any = React.ComponentType<Record<string, unknown>>;
export interface HeldParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Card: Any;
  Alert: Any;
  Text: Any;
  Button: Any;
  /** The prop a test id is given through. */
  id: string;
  /** The see-through colours the Alert paints, read off what is drawn. */
  painted: (alert: HTMLElement) => string[];
  /** Whether the build draws the shimmer and a pressed tint. */
  moving: boolean;
}

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const PLACES = ['page', 'box', 'card'] as const;
const WORDS = ['title', 'description', 'quiet', 'role', 'neutral text', 'neutral ghost', 'primary text', 'primary ghost'] as const;

const over = (color: string, ground: string): string => {
  const { values } = decomposeColor(color);
  return blend(ground, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), values[3] ?? 1);
};

/** The Alert's own words. */
const OWN = ['title', 'description'];

/** The colour of the words as drawn, their own opacity with it. */
const inkOf = (words: HTMLElement): string => {
  const { color, opacity } = getComputedStyle(words);
  const { values } = decomposeColor(color);
  return recomposeColor({ type: 'rgba', values: [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, (values[3] ?? 1) * Number(opacity || 1)] });
};

export function describeHeldInGradient(name: string, { Provider, Box, Card, Alert, Text, Button, id, painted, moving }: HeldParts): void {
  afterEach(cleanup);

  const alert = (
    <Alert variant="gradient" title="title" description="description" {...{ [id]: 'alert' }}>
      <Text color="secondary">quiet</Text>
      <Text color="primary">role</Text>
      <Button color="neutral" variant="text">neutral text</Button>
      <Button color="neutral" variant="ghost">neutral ghost</Button>
      <Button color="primary" variant="text">primary text</Button>
      <Button color="primary" variant="ghost">primary ghost</Button>
    </Alert>
  );
  const placed = {
    page: alert,
    box: <Box bg="primary" {...{ [id]: 'box' }}>{alert}</Box>,
    card: <Card variant="gradient" interactive>{alert}</Card>,
  };

  describe.each(THEMES)(`what a gradient Alert holds (${name}), %s`, (_theme, options) => {
    const theme = createUiTheme(options);
    const behind = (place: (typeof PLACES)[number]): readonly string[] => {
      if (place === 'box') return [getComputedStyle(screen.getByTestId('box')).backgroundColor];
      const { background, primary, secondary } = theme.palette;
      if (place === 'page') return [background.default, background.paper];
      const { rest, hover } = cardGradient(theme, [primary, secondary], true);
      return [...rest, ...hover];
    };

    it.each(PLACES)('on the %s', (place) => {
      render(<Provider theme={theme}>{placed[place]}</Provider>);
      const still = painted(screen.getByTestId('alert')).flatMap((fill) => behind(place).map((ground) => over(fill, ground)));
      const tinted = moving ? [...still, ...still.map((fill) => blend(fill, '#000', POINTER_STATES.press.tintAlpha))] : still;
      const lit = (fills: string[]): string[] => (moving ? [...fills, ...fills.map((fill) => blend(fill, '#fff', GRADIENT.shimmerAlpha))] : fills);
      const lowest = (ink: string, words: string): number =>
        // The Alert's own words step on under a pointer (`alert-pointer-ink-gradient`), so their resting ink is read at rest.
        Math.min(...lit(OWN.includes(words) ? still : tinted).map((ground) => exactSeen(ink, ground)));
      const asked = theme.contrast.text;
      const low = WORDS.map((words) => [words, inkOf(screen.getByText(words))] as const)
        .filter(([words, ink]) => lowest(ink, words) < asked - 0.02)
        .map(([words, ink]) => `${words}: ${ink} reads ${lowest(ink, words).toFixed(2)} of ${asked.toFixed(2)}`);
      expect(low).toEqual([]);
    });
  });
}
