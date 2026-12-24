/**
 * THE SCHEDULE'S OWN WORDS ON A GROUND SOMEBODY ELSE PAINTS (FUT-8028), the same for the web and the native build:
 * inside a clickable gradient Card and a Box a role fills, the warning ink of the grid and of the ruler, the words of
 * each block hold the theme's number on what is really behind them, not on the page.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { tintOf } from '../../../../tokens/declared-role';
import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import type { DayRulerProps } from '../../DayRuler/DayRuler.types';
import type { ScheduleBlockTone, ScheduleGridProps } from '../ScheduleGrid.types';

type Any = React.ComponentType<Record<string, unknown>>;

export interface ScheduleParts {
  /** The colours the build's clickable gradient Card is painted in, at rest and under a press. */
  painted: (theme: UiTheme) => readonly string[];
  /** The colours a break's hatch is written in: its ground and its stripes. */
  hatch: (band: HTMLElement) => string;
  Box: Any;
  Card: Any;
  Chip: Any;
  DayRuler: React.ComponentType<DayRulerProps>;
  ScheduleGrid: React.ComponentType<ScheduleGridProps>;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
}

const TONES: readonly ScheduleBlockTone[] = ['plan', 'late', 'away', 'uncovered', 'onduty'];
const THEMES: Record<string, UiThemeOptions> = { light: {}, dark: { mode: 'dark' }, 'dark at 7': { mode: 'dark', contrast: { text: 7 } } };

/** Everything the host's surface is behind: the walk up from a word stops here. */
const EDGE = 'edge';

/** The native ruler keeps an unseen copy of each word, to measure it. */
const shows = (element: Element): boolean => element.closest('[style*="opacity: 0"], [class*="r-opacity-"]') === null;

/** What lies behind an element, the fills between it and the surface laid over each of the surface's own grounds. */
function behind(element: Element, surface: readonly string[]): string[] {
  const layers: string[] = [];
  for (let at: Element | null = element; at && at.getAttribute('data-testid') !== EDGE; at = at.parentElement) {
    const { backgroundColor } = getComputedStyle(at);
    if (backgroundColor && backgroundColor !== 'transparent') layers.push(backgroundColor);
  }
  return surface.map((ground) => layers.reduceRight((under, layer) => inkOn(layer, under), ground));
}

export function describeScheduleOnAGround(name: string, { painted, hatch, Box, Card, Chip, DayRuler, ScheduleGrid, Provider }: ScheduleParts): void {
  const edge = (children: React.ReactNode): React.JSX.Element => <div data-testid={EDGE}>{children}</div>;
  const parts: Record<string, { words: string[]; element: React.JSX.Element }> = {
    ScheduleGrid: {
      words: ['over', ...TONES.map((tone) => `block ${tone}`)],
      element: (
        <ScheduleGrid
          columns={[{ label: 'Today', today: true }, ...TONES.slice(1).map((label) => ({ label: `day ${label}` }))]}
          groups={[{ rows: [{ id: 'a', label: 'Ana', meta: 'over', metaTone: 'warning' }] }]}
          cell={(_row, day) => ({ blocks: [{ id: `b${day}`, label: `block ${TONES[day]}`, tone: TONES[day] ?? 'plan' }] })}
        />
      ),
    },
    DayRuler: {
      words: ['late today', 'short', '7', ...TONES.map((tone) => `bar ${tone}`)],
      element: (
        <DayRuler
          from={0}
          to={20}
          rows={[{
            id: 'a',
            label: 'Ana',
            meta: 'late today',
            metaTone: 'warning',
            blocks: TONES.map((tone, i) => ({ id: tone, label: `bar ${tone}`, tone, start: i * 4, end: i * 4 + 4 })),
          }]}
          groupFooter={() => [
            { id: 'count', label: 'Count', cells: [{ text: '7', marked: true }] },
            { id: 'note', label: 'Note', note: 'short', marked: true },
          ]}
        />
      ),
    },
  };

  describe.each(Object.entries(THEMES))(`the schedule on a painted ground (${name}), %s`, (_theme, options) => {
    afterEach(cleanup);
    const theme = createUiTheme(options);
    const { text } = theme.contrast;

    const low = (words: readonly string[], surface: readonly string[]): string[] =>
      words.flatMap((word) => screen.getAllByText(word).filter(shows).map((element) => {
        const grounds = behind(element, surface);
        const reads = (ink: string): number => worstRatio(ink, grounds, text);
        const wanted = Math.min(text, Math.max(reads('#ffffff'), reads('#000000'))) - 0.02;
        const ratio = reads(getComputedStyle(element).color);
        return ratio < wanted ? `${word} ${ratio.toFixed(2)} of ${wanted.toFixed(2)}` : '';
      })).filter(Boolean);

    it.each(Object.entries(parts))('%s in a clickable gradient Card', (_part, { words, element }) => {
      render(<Provider theme={theme}><Card variant="gradient" interactive>{edge(element)}</Card></Provider>);
      expect(low(words, painted(theme))).toEqual([]);
    });

    it.each(Object.entries(parts))('%s in a Box a role fills', (_part, { words, element }) => {
      render(<Provider theme={theme}><Box bg="primary">{edge(element)}</Box></Provider>);
      expect(low(words, [tintOf(theme.palette.primary)])).toEqual([]);
    });

    /** A break lays the page's own opaque ground, so its stripes are the page's whatever is round the schedule. */
    it.each([
      ['a clickable gradient Card', Card, { variant: 'gradient', interactive: true }],
      ['a Box a role fills', Box, { bg: 'primary' }],
    ] as const)('the stripes of a break in %s are the page ones', (_name, Surface, props) => {
      const schedules = (
        <>
          <ScheduleGrid
            columns={[{ label: 'Today' }]}
            groups={[{ rows: [{ id: 'a', label: 'Ana' }] }]}
            cell={() => ({ blocks: [{ id: 'b', label: 'shift', tone: 'plan', breakSpan: { start: 0.4, end: 0.6 } }] })}
            dataTestId="grid"
          />
          <DayRuler
            from={0}
            to={10}
            rows={[{ id: 'a', label: 'Ana', blocks: [{ id: 'b', label: 'shift', tone: 'plan', start: 0, end: 10, breakSpan: { start: 4, end: 6 } }] }]}
            dataTestId="ruler"
          />
        </>
      );
      const hatches = (): string[] => [hatch(screen.getByTestId('grid-break-b')), hatch(screen.getByTestId('ruler-break-b'))];
      render(<Provider theme={theme}>{schedules}</Provider>);
      const page = hatches();
      cleanup();
      render(<Provider theme={theme}><Surface {...props}>{schedules}</Surface></Provider>);
      expect(hatches()).toEqual(page);
      expect(page.join()).toContain(theme.palette.action.disabled);
    });

    /** The host's Chips under a name lie on the surface itself, so they are the ones it draws beside the grid. */
    it.each([
      ['a clickable gradient Card', Card, { variant: 'gradient', interactive: true }],
      ['a Box a role fills', Box, { bg: 'primary' }],
    ] as const)('the Chips of a name in %s are the ones beside the grid', (_name, Surface, props) => {
      const chips = (color?: 'warning'): React.JSX.Element => <Chip label={color ?? 'none'} size="sm" variant="outlined" color={color} />;
      const both = <>{chips('warning')}{chips()}</>;
      render(
        <Provider theme={theme}>
          <Surface {...props}>
            {both}
            <ScheduleGrid columns={[{ label: 'Today' }]} groups={[{ rows: [{ id: 'a', label: 'Ana', chips: both }] }]} cell={() => ({ blocks: [] })} />
          </Surface>
        </Provider>,
      );
      for (const label of ['warning', 'none']) {
        const [beside, inGrid] = screen.getAllByText(label).map((word) => {
          const { color } = getComputedStyle(word);
          return [color, getComputedStyle(word.parentElement as Element).borderTopColor];
        });
        expect(inGrid).toEqual(beside);
      }
    });
  });
}
