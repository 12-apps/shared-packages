/**
 * THE EDGE OF A PART THAT PAINTS ITS OWN GROUND ON A CLICKABLE GRADIENT CARD (FUT-8028), the same for the web and the
 * native build: the edge or the ground shows where the part ends, and an edge that had no reason to move is as typed.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { binding } from './own-ground-marks.suite';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { cardGradient } from '../Card.gradient';

type Any = React.ComponentType<Record<string, unknown>>;
export interface FramedPart {
  name: string;
  draw: React.ReactElement;
  find: () => HTMLElement;
  /** What the part's edge and ground are drawn in, in the state the row is about. */
  read: (element: HTMLElement) => { edge: string; fill: string };
  /** The part is pointed at, and so is the Card that holds it. */
  pointedAt?: true;
  /** The edge as it is written, light and dark. */
  typed: Record<'light' | 'dark', (theme: UiTheme) => string>;
}
export interface FramedParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Card: Any;
  parts: FramedPart[];
}

const MODES: ['light' | 'dark', UiThemeOptions][] = [['light', {}], ['dark', { mode: 'dark' }]];
const beside = ({ edge, fill }: { edge: string; fill: string }, stop: string): number => exactSeen(inkOn(edge, inkOn(fill, stop)), stop);

export const describeFramedEdges = ({ Provider, Card, parts }: FramedParts): void => {
  afterEach(cleanup);
  const drawn = (theme: UiTheme, part: FramedPart, inCard: boolean) => {
    render(
      <Provider theme={theme}>
        <NavigationProvider binding={binding}>{inCard ? <Card variant="gradient" interactive>{part.draw}</Card> : part.draw}</NavigationProvider>
      </Provider>,
    );
    return part.read(part.find());
  };

  describe.each(parts.map((part) => [part.name, part] as const))('%s', (_name, part) => {
    it.each(MODES)('%s: off the Card its edge is as typed', (mode, options) => {
      const theme = createUiTheme(options);
      expect(drawn(theme, part, false).edge).toBe(part.typed[mode](theme));
    });

    it.each(MODES)('%s: on the clickable gradient Card its edge or its ground reads, at rest no less than as typed', (mode, options) => {
      const theme = createUiTheme(options);
      const { nonText } = theme.contrast;
      const now = drawn(theme, part, true);
      const { rest, hover } = cardGradient(theme, [theme.palette.primary, theme.palette.secondary], true);
      const typed = { ...now, edge: part.typed[mode](theme) };
      for (const stop of part.pointedAt ? [] : rest) expect(beside(now, stop)).toBeGreaterThanOrEqual(Math.min(nonText, beside(typed, stop)));
      for (const stop of hover) expect(Math.max(beside(now, stop), exactSeen(inkOn(now.fill, stop), stop))).toBeGreaterThanOrEqual(nonText);
    });
  });

  it.each(parts.map((part) => [part.name, part] as const))('%s, dark: an edge whose ground reads does not move', (_name, part) => {
    const theme = createUiTheme({ mode: 'dark' });
    expect(drawn(theme, part, true).edge).toBe(part.typed.dark(theme));
  });
};
