/**
 * A colour no ratio is read from (`color(display-p3 …)`, a `var()` of a host's own theme, `transparent`) is drawn as the theme
 * types it: the steps family never solves it, never swaps it and never throws over it (FUT-8234).
 */
import { cleanup, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Draws, Shell } from '../../../test-utils/__tests__/contrast-grid';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { circlePaint, connectorInk } from '../../data-display/Stepper/Stepper.paint';
import { stepperDraws } from '../../data-display/Stepper/__tests__/stepper-ink.cases';
import { panelPaint } from '../../layout/Accordion/Accordion.paint';
import { accordionDraws } from '../../layout/Accordion/__tests__/accordion-ink.cases';
import { stepMark } from '../../utility/WorkflowStep/WorkflowStep.paint';
import { workflowStepDraws } from '../../utility/WorkflowStep/__tests__/workflowStep-ink.cases';
import { breadcrumbsDraws } from '../Breadcrumbs/__tests__/breadcrumbs-ink.cases';
import { paginationPaint } from '../Pagination/Pagination.paint';
import { paginationDraws } from '../Pagination/__tests__/pagination-ink.cases';
import { indicatorPaint } from '../Tabs/Tabs.inks';
import { tabsDraws } from '../Tabs/__tests__/tabs-ink.cases';

const TYPED = ['color(display-p3 0.4 0.4 0.9)', 'var(--brand)', 'transparent'] as const;
const MODES = ['light', 'dark'] as const;

type Palette = UiTheme['palette'];
/** What of the theme is typed in that colour. */
const WHERE: Record<string, (palette: Palette, typed: string) => Partial<Palette>> = {
  'the brand': ({ primary }, typed) => ({ primary: { ...primary, main: typed, dark: typed, light: typed, hover: typed } }),
  'the words': ({ text }, typed) => ({ text: { ...text, primary: typed, secondary: typed } }),
  'the grounds': ({ background }, typed) => ({ background: { ...background, default: typed, paper: typed }, divider: typed }),
  'the brand, the words and the grounds': (palette, typed) => Object.assign({}, ...['the brand', 'the words', 'the grounds'].map((name) => WHERE[name]?.(palette, typed))),
};

/** The marks and fills of the brand, each of which is the typed colour or nothing the family may choose. */
const BRAND: Record<string, (theme: UiTheme) => string> = {
  'the bar of a tab': (theme) => indicatorPaint(theme).from,
  'the current page': (theme) => paginationPaint(theme, 'default', 'primary').current.fill,
  'the current dot': (theme) => paginationPaint(theme, 'dots', 'primary').current.fill,
  'the current dot, pressed': (theme) => paginationPaint(theme, 'dots', 'primary').current.hover,
  'the circle of a step': (theme) => circlePaint(theme, true).rest.backgroundColor,
  'the line of a done step': (theme) => connectorInk(theme, true),
  'the line of a done workflow step': (theme) => stepMark(theme, theme.palette.primary),
  'the line round a bordered panel, pressed': (theme) => panelPaint(theme).bordered.marked,
};

interface Family {
  Tabs: Parameters<typeof tabsDraws>[0];
  Pagination: Parameters<typeof paginationDraws>[0];
  Breadcrumbs: Parameters<typeof breadcrumbsDraws>[0];
  Stepper: Parameters<typeof stepperDraws>[0];
  WorkflowStep: Parameters<typeof workflowStepDraws>[0];
  accordion: Parameters<typeof accordionDraws>[0];
}

/** `shell.wrap` takes a theme with any colour in it. */
export const drawsWhatItCannotRead = (shell: Shell, useTheme: () => unknown, parts: Family): void => {
  const draws: Record<string, Draws> = {
    Tabs: tabsDraws(parts.Tabs, ['default', 'pills', 'underline', 'enclosed']),
    Pagination: paginationDraws(parts.Pagination, ['default', 'rounded', 'dots', 'minimal']),
    Breadcrumbs: breadcrumbsDraws(parts.Breadcrumbs),
    Stepper: stepperDraws(parts.Stepper),
    WorkflowStep: workflowStepDraws(parts.WorkflowStep),
    Accordion: accordionDraws(parts.accordion),
  };
  const themed = (mode: 'light' | 'dark', where: string, typed: string): UiTheme => {
    const theme = createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 } });
    return { ...theme, palette: { ...theme.palette, ...WHERE[where]?.(theme.palette, typed) } };
  };
  const show = (theme: UiTheme, place: string, children: React.ReactNode) => render(shell.wrap(theme, shell.places[place]?.(children)));

  afterEach(cleanup);
  describe.each(MODES.flatMap((mode) => TYPED.map((typed) => [mode, typed] as const)))('%s, %s', (mode, typed) => {
    it.each(Object.keys(WHERE).flatMap((where) => ['page', 'danger Box', 'tinted Box'].map((place) => [where, place] as const)))('typed for %s, every part draws on the %s', (where, place) => {
      const theme = themed(mode, where, typed);
      const thrown = Object.entries(draws).flatMap(([name, each]) => {
        try {
          const { container, unmount } = show(theme, place, Object.entries(each).map(([draw, element]) => <div key={draw}>{element}</div>));
          const empty = container.textContent === '';
          unmount();
          return empty ? [`${name} drew nothing`] : [];
        } catch (error) {
          cleanup();
          return [`${name}: ${String(error)}`];
        }
      });
      expect(thrown).toEqual([]);
    });

    it('a mark and a fill of the brand stay as they are typed', () => {
      const painted: Record<string, string> = {};
      const Reads = () => {
        const theme = useTheme() as UiTheme;
        for (const [name, of] of Object.entries(BRAND)) painted[name] = of(theme);
        return null;
      };
      show(themed(mode, 'the brand', typed), 'page', <Reads />);
      expect(painted).toEqual(Object.fromEntries(Object.keys(BRAND).map((name) => [name, typed])));
    });
  });
};
