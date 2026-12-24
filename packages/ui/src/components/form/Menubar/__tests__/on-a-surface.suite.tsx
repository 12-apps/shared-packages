/**
 * A MENUBAR AND WHAT IT HOLDS, OVER ANY GROUND (FUT-8028), the same for the web and the native build.
 * Every ink is read on the colours that can be seen behind it: the bar's own, laid over what holds the bar.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { tintOf, tintStep } from '../../../../tokens/declared-role';
import { inkOf, seenUnder } from '../../../layout/Card/__tests__/own-ground-marks.suite';

type Any = React.ComponentType<Record<string, unknown>>;

export interface MenubarParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Menubar: Any;
  Box: Any;
  Button: Any;
  /** The colours `node` paints: every stop of a gradient the build draws. */
  fillsOf: (node: Element) => string[];
  /** An icon with no colour of its own: it takes the bar's. */
  icon: React.ReactElement;
}

const MODES = ['light', 'dark'] as const;
const RATIOS = [4.5, 7] as const;
const [BLACK, WHITE] = ['#000000', '#ffffff'];

/** The worst ratio of `node` over every colour seen behind it. */
const worst = (node: Element, page: string): number => Math.min(...seenUnder(node, page).map((ground) => exactSeen(inkOf(node), ground)));
/** What is asked of an ink on those grounds: the theme's ratio, or the best a black or a white one reads there. */
const asked = (node: Element, page: string, ratio: number): number => {
  const best = (ink: string): number => Math.min(...seenUnder(node, page).map((ground) => exactSeen(ink, ground)));
  return Math.min(ratio, Math.max(best(BLACK), best(WHITE))) - 0.02;
};

export function describeMenubarOnASurface(name: string, { Provider, Menubar, Box, Button, fillsOf, icon }: MenubarParts): void {
  const items = [{ id: 'file', label: 'Arquivo', icon, children: [{ id: 'new', label: 'Novo' }] }];
  const bars = [
    ['transparent', { transparent: true }],
    ['glass', { variant: 'glass' }],
    ['clear glass', { variant: 'glass', glass: true }],
  ] as const;
  const boxes = (['primary', 'info', 'danger'] as const).flatMap((bg) => MODES.flatMap((mode) => RATIOS.map((text) => ({ bg, mode, text }))));

  describe(`a see-through Menubar on a filled Box (${name})`, () => {
    afterEach(cleanup);

    it.each(boxes)('its word, icon and chevron read on the $bg Box, $mode, $text', ({ bg, mode, text }) => {
      const theme = createUiTheme({ mode, contrast: { text } });
      const page = theme.palette.background.default;
      for (const [bar, props] of bars) {
        const { getByText, getByRole, unmount } = render(
          <Provider theme={theme}>
            <Box bg={bg}><Menubar ariaLabel="barra" items={items} {...props} /></Box>
          </Provider>,
        );
        const marks = [getByText('Arquivo'), ...getByRole('toolbar').querySelectorAll('svg')];
        expect(marks).toHaveLength(3);
        for (const [at, mark] of marks.entries()) expect(worst(mark, page), `${bar}, mark ${at}`).toBeGreaterThanOrEqual(asked(mark, page, text));
        unmount();
      }
    });
  });

  const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
  const surfaces = (['primary', 'info', 'danger'] as const).flatMap((bg) => MODES.map((mode) => ({ bg, mode })));

  describe(`a gradient on a filled Box keeps apart from it as typed (${name})`, () => {
    afterEach(cleanup);

    it.each(surfaces)('a gradient Menubar and a gradient Button of every role on the $bg Box, $mode', ({ bg, mode }) => {
      const theme = createUiTheme({ mode });
      const { palette } = theme;
      const box = tintOf(palette[bg]);
      for (const role of ROLES) {
        const steps = [tintStep(palette[role], 'light'), tintStep(palette[role], 'dark')];
        const pair = { primary: [tintOf(palette.primary), tintOf(palette.secondary)], secondary: [tintOf(palette.secondary), tintOf(palette.primary)], info: [tintOf(palette.info), steps[1]!] };
        const { getByRole, unmount } = render(
          <Provider theme={theme}>
            <Box bg={bg}>
              <Menubar ariaLabel="barra" items={items} variant="gradient" gradient color={role} />
              <Button variant="gradient" color={role}>Salvar</Button>
            </Box>
          </Provider>,
        );
        const drawn = [
          ['bar', getByRole('toolbar'), steps],
          ['button', getByRole('button', { name: 'Salvar' }), role in pair ? pair[role as keyof typeof pair] : steps],
        ] as const;
        for (const [part, node, typed] of drawn) {
          const fills = fillsOf(node);
          expect(fills.length, part).toBeGreaterThan(0);
          for (const [at, fill] of fills.entries()) {
            const least = Math.min(3, exactSeen(typed[at]!, box)) - 0.02;
            expect(exactSeen(fill, box), `${role} ${part}, stop ${at}: ${typed[at]} painted ${fill} on ${box}`).toBeGreaterThanOrEqual(least);
          }
        }
        unmount();
      }
    });
  });
}
