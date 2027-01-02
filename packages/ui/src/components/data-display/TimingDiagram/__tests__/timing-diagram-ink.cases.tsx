import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { PT_BR_TIMING_DIAGRAM_COPY as copy } from '../../../../pt-BR.data-display';
import { pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { colourIn, spelled } from '../../../../tokens/__tests__/painted';
import { type Mark, readsOnGrounds, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';
import { paintsOf, seenIn } from '../../../../tokens/__tests__/seen-in';
import type { UiTheme } from '../../../../tokens/theme';
import type { TimingDiagramBaseProps } from '../TimingDiagram.base';
import { barGlow, frameLines } from '../TimingDiagram.ink';
import { TIMING_DIAGRAM_METRICS as M } from '../TimingDiagram.metrics';

const DATA = { dns: 100, connect: 110, ssl: 120, request: 130, response: 140, total: 600 };
const PHASES = ['dns', 'connect', 'ssl', 'request', 'response'] as const;

const bar = (key: string): HTMLElement => screen.getByTestId(`timing-segment-${key}`);
const everyText = (text: string): Word[] => screen.getAllByText(text).map((element, index) => [`${text} ${index}`, element] as const);
/** The heading, and each phase named in the legend and, in the rows, beside its bar. */
const plain = (): Word[] => [copy.heading, ...PHASES.map((key) => copy[key])].flatMap(everyText);
/** The time on each bar: native writes its number and its unit apart. */
const times = (): Word[] =>
  PHASES.map((key) => {
    const label = bar(key).querySelector('[data-testid="timing-label"]')!;
    return [`${key} time`, label.firstElementChild ?? label] as const;
  });

/** A bar of its own, or the one drawn inside its row. */
const rowBar = (key: string): Element => screen.queryByTestId(`timing-bar-${key}`) ?? bar(key).querySelector('.bar') ?? bar(key);

/** The bars as they begin, on what each lies in: in the rows a bar has a part of its own. */
const bars = (): Mark[] =>
  PHASES.map((key) => {
    const painted = rowBar(key);
    return [`${key} bar`, paintsOf(painted)[0]!, painted.parentElement!];
  });

/** The phases whose own colour carries its time at 7, and would be too dark for it as a mark on a light page. */
const PALE = ['ssl', 'request', 'response'];
/** What each of them read on a light page before it was held there, at the least. */
const AS_TYPED = 2.05;

/** The three layouts, their legend and their bars' own times (FUT-8239). */
export function timingDiagramInkCases({ TimingDiagram, ...renderer }: Renderer & { TimingDiagram: React.ComponentType<TimingDiagramBaseProps> }): void {
  const scene = (variant: 'waterfall' | 'stacked' | 'horizontal') => (): React.JSX.Element => (
    <TimingDiagram copy={copy} data={DATA} variant={variant} animated={false} />
  );
  /** Where the theme declares 7 and the page is light, a bar that carries a time is as dark as that time lets it be. */
  const held = (): Mark[] => bars().filter(([name]) => !strictLight.has(true) || !PALE.includes(name.split(' ')[0]!));
  const strictLight = new Set<boolean>();
  const labelled = (variant: 'waterfall' | 'stacked') => (theme: UiTheme): React.JSX.Element => {
    strictLight.clear();
    strictLight.add(theme.contrast?.text === 7 && theme.palette.mode === 'light');
    return scene(variant)();
  };

  describe.each(['waterfall', 'stacked'] as const)('the bars of a %s that carry a time, on a light page where 7 is declared', (variant) => {
    it.each([3, 4.5])('read their time at 7, marks at %s', (nonText) => {
      const theme = settingTheme('light', 7, nonText);
      render(renderer.wrap(theme, scene(variant)()));
      for (const [name, time] of times()) {
        if (PALE.includes(name.split(' ')[0]!)) expect(seenIn(time, pagesOf(theme)), name).toBeGreaterThanOrEqual(7);
      }
      for (const [name, fill, on] of bars()) expect(seenIn(on, pagesOf(theme), () => fill), name).toBeGreaterThan(AS_TYPED);
    });
  });

  describe.each(['light', 'dark'] as const)('the lines of the diagram, %s', (mode) => {
    const theme = settingTheme(mode, 4.5, 3);
    const glowOf = (element: Element): string => colourIn(getComputedStyle(element).boxShadow);
    const lineOver = (element: Element): string => getComputedStyle(element).borderTopColor;

    it('draws its frame and the hairlines over the axis, the legend and the total', () => {
      const { unmount } = render(renderer.wrap(theme, scene('waterfall')()));
      expect(lineOver(screen.getByRole('region'))).toBe(spelled(frameLines(theme).border));
      /** The line over the block each writing of `text` stands in, where that block has one inside the frame. */
      const ruled = (text: string): string[] => {
        const frame = screen.getByRole('region');
        return screen.getAllByText(text).flatMap((written) => {
          let block: Element = written;
          while (block !== frame && getComputedStyle(block).borderTopWidth !== '1px') block = block.parentElement!;
          return block === frame ? [] : [lineOver(block)];
        });
      };
      const rule = [spelled(frameLines(theme).rule)];
      expect(ruled('0ms')).toEqual(rule);
      expect(ruled(copy.dns)).toEqual(rule);
      unmount();
      render(renderer.wrap(theme, scene('horizontal')()));
      expect(ruled(copy.totalTime('600ms'))).toEqual(rule);
    });

    it('paints the legend in the colour of its bars, and glows under each bar in it', () => {
      render(renderer.wrap(theme, scene('waterfall')()));
      for (const key of PHASES) {
        const [fill] = paintsOf(bar(key));
        const swatches = screen.getAllByText(copy[key]).flatMap((name) => (name.previousElementSibling ? paintsOf(name.previousElementSibling) : []));
        expect(swatches.map(spelled), key).toEqual([spelled(fill!)]);
        expect(glowOf(bar(key)), key).toBe(spelled(barGlow(fill!, M.waterfall.shadow.alpha)));
      }
      cleanup();
      render(renderer.wrap(theme, scene('horizontal')()));
      for (const key of PHASES) {
        const row = rowBar(key);
        expect(glowOf(row), key).toBe(spelled(barGlow(paintsOf(row)[0]!, M.horizontal.shadow.alpha)));
      }
    });
  });

  readsOnGrounds('TimingDiagram', renderer, {
    waterfall: { draw: labelled('waterfall'), words: () => [...plain(), ...['0ms', '300ms', '600ms'].flatMap(everyText)], onData: times, marks: held },
    stacked: { draw: labelled('stacked'), words: () => [...plain(), ...['0ms', copy.total('600ms')].flatMap(everyText)], onData: times, marks: held },
    horizontal: { draw: scene('horizontal'), words: () => [...plain(), ...times(), ...everyText(copy.totalTime('600ms'))], marks: bars },
  });
}
