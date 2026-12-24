/**
 * A RUN DRAWN IN ONE ROLE, STRAIGHT ON A NATIVE FILLED SURFACE (FUT-8028): what `role-run.test.tsx` holds on the web, for
 * the ring of a quote and for the parts that paint the run's first stop flat.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { exactSeen } from './measure';
import { Label } from '../../components/form/Label/Label.native';
import { Slider } from '../../components/form/Slider/Slider.native';
import { Box } from '../../components/layout/Box/Box.native';
import { Card } from '../../components/layout/Card/Card.native';
import { Blockquote } from '../../components/typography/Blockquote/Blockquote.native';
import { UiThemeContext } from '../../provider/ui-theme-context';
import { useUiTheme } from '../../provider/use-ui-theme.native';
import { mix } from '../color';
import { surfaceAround } from '../page-around';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../theme';

const observed: ResizeObserverCallback[] = [];
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    observed.push(notify);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
// React Native Web keeps the one observer it makes first.
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', LayoutObserver);
});
afterEach(cleanup);
afterAll(() => {
  vi.unstubAllGlobals();
});

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const SURFACES: Record<string, (children: React.ReactNode) => React.ReactNode> = {
  'a Card that lifts': (children) => <Card variant="gradient" interactive>{children}</Card>,
  'a painted Box': (children) => <Box bg="secondary">{children}</Box>,
};
const ROLES = ['primary', 'success', 'warning', 'danger'] as const;
const STEPS = Array.from({ length: 51 }, (_, i) => i / 50);
const reads = (stops: readonly string[], ground: string): number =>
  Math.min(...STEPS.map((t) => exactSeen(mix(stops[0]!, stops.at(-1)!, t), ground)));

/** Gives the ring a size, which it draws its run at. */
const layOut = async (): Promise<string[]> => {
  const ring = screen.getByTestId('blockquote-ring');
  Object.defineProperty(ring, 'offsetWidth', { configurable: true, value: 200 });
  Object.defineProperty(ring, 'offsetHeight', { configurable: true, value: 60 });
  act(() => observed[0]?.([{ target: ring } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  await waitFor(() => expect(ring.querySelectorAll('stop')).toHaveLength(2));
  return [...ring.querySelectorAll('stop')].map((stop) => stop.getAttribute('stop-color')!);
};

describe.each(THEMES)('a run in one role, %s', (_name, options) => {
  const theme = createUiTheme(options);
  const typed = createUiTheme({ mode: theme.mode }).palette;

  const on = (children: React.ReactNode, wrap: (children: React.ReactNode) => React.ReactNode = (child) => child): UiTheme => {
    const seen: UiTheme[] = [];
    const Read = (): null => {
      seen.push(useUiTheme());
      return null;
    };
    render(<UiThemeContext.Provider value={theme}>{wrap(<><Read />{children}</>)}</UiThemeContext.Provider>);
    return seen.at(-1)!;
  };
  const holds = (what: string, now: readonly string[], was: readonly string[], around: UiTheme, min: number): void => {
    const { grounds, typedOn } = surfaceAround(around)!;
    grounds.forEach((ground, i) => {
      const seen = reads(now, ground);
      const floor = Math.min(min, Math.max(reads(was, typedOn[i]!), Math.min(...now.map((stop) => exactSeen(stop, ground)))));
      expect(floor - seen, `${what}: ${now.join(' to ')} on ${ground} reads ${seen.toFixed(2)}, not ${floor.toFixed(2)}`).toBeLessThan(0.02);
    });
  };

  describe.each(Object.entries(SURFACES))('on %s', (_surface, wrap) => {
    it.each(ROLES)('the ring of a quote, %s', async (role) => {
      const around = on(<Blockquote variant="bordered" color={role}>q</Blockquote>, wrap);
      const { main, light } = typed[role];
      holds(role, await layOut(), [main, light], around, theme.contrast.nonText);
    });

    it.each(ROLES)('the words of a label and the fill of a slider, %s', (role) => {
      const around = on(<><Label variant="gradient" color={role}>words</Label><Slider gradient color={role} value={40} dataTestId="slider" /></>, wrap);
      const { light } = typed[role];
      holds(`${role} words`, [getComputedStyle(screen.getByText('words')).color], [light], around, theme.contrast.text);
      holds(`${role} fill`, [getComputedStyle(screen.getByTestId('slider-track')).backgroundColor], [light], around, theme.contrast.nonText);
    });
  });

  it('is the role as it is on the page', async () => {
    on(<Blockquote variant="bordered" color="success">q</Blockquote>);
    const { main, light } = theme.palette.success;
    expect(await layOut()).toEqual([main, light]);
  });
});
