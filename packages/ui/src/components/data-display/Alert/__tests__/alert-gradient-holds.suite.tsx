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
const WORDS = ['quiet', 'role', 'neutral text', 'neutral ghost', 'primary text', 'primary ghost'] as const;

const over = (color: string, ground: string): string => {
  const { values } = decomposeColor(color);
  return blend(ground, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), values[3] ?? 1);
};

export function describeHeldInGradient(name: string, { Provider, Box, Card, Alert, Text, Button, id, painted, moving }: HeldParts): void {
  afterEach(cleanup);

  const alert = (
    <Alert variant="gradient" title="title" {...{ [id]: 'alert' }}>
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
      const grounds = moving ? [...tinted, ...tinted.map((fill) => blend(fill, '#fff', GRADIENT.shimmerAlpha))] : tinted;
      const lowest = (ink: string): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
      // Where neither black nor white makes the ratio on all of it, the better of the two is all there is.
      const asked = Math.min(theme.contrast.text, Math.max(lowest('#fff'), lowest('#000')));
      const low = WORDS.map((words) => [words, getComputedStyle(screen.getByText(words)).color] as const)
        .filter(([, ink]) => lowest(ink) < asked - 0.02)
        .map(([words, ink]) => `${words}: ${ink} reads ${lowest(ink).toFixed(2)} of ${asked.toFixed(2)}`);
      expect(low).toEqual([]);
    });
  });
}
