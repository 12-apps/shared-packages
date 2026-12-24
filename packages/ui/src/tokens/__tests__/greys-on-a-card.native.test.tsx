/**
 * A GREY OUTSIDE THE ROLES, STRAIGHT ON A NATIVE GRADIENT CARD (FUT-8028): what `greys-on-a-card.test.tsx` holds on the
 * web, for the native row, shortcut, marks and arrows.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { PILL } from '../../components/data-display/Carousel/Carousel.metrics';
import { CarouselArrows, CarouselIndicators } from '../../components/data-display/Carousel/Carousel.parts.native';
import { RegionMap } from '../../components/data-display/RegionMap/RegionMap.native';
import { Stepper } from '../../components/data-display/Stepper/Stepper.native';
import { CommandList } from '../../components/form/Command/index.native';
import { Slider } from '../../components/form/Slider/Slider.native';
import { Card } from '../../components/layout/Card/Card.native';
import { UiThemeContext } from '../../provider/ui-theme-context';
import { useUiTheme } from '../../provider/use-ui-theme.native';
import { alpha } from '../color';
import { surfaceAround } from '../page-around';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../theme';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const nothing = (): void => undefined;

describe.each(THEMES)('a grey on a native gradient Card, %s', (_name, options) => {
  const theme = createUiTheme(options);
  const { nonText } = theme.contrast;
  const { grey, neutral: { main: neutral }, text } = theme.palette;
  const typedLine = theme.mode === 'dark' ? grey[700] : grey[400];

  /** Every stop of a Card that lifts, at rest and pressed: as painted, and as typed. */
  const onCard = (held: React.ReactNode): [string, string][] => {
    const seen: UiTheme[] = [];
    const Read = (): null => {
      seen.push(useUiTheme());
      return null;
    };
    render(<UiThemeContext.Provider value={theme}><Card variant="gradient" interactive><Read />{held}</Card></UiThemeContext.Provider>);
    const { grounds, typedOn } = surfaceAround(seen.at(-1)!)!;
    return grounds.map((ground, i) => [ground, typedOn[i]!]);
  };
  const reads = (what: string, [drawn, typed]: [string, string], [ground, was]: [string, string], min = nonText): void => {
    const [now, before] = [exactSeen(drawn, ground), exactSeen(typed, was)];
    expect(Math.min(min, before) - now, `${what}: ${before.toFixed(2)} -> ${now.toFixed(2)} (${drawn} on ${ground})`).toBeLessThan(0.02);
  };
  /** The colour of every line drawn in a part, however deep it sits. */
  const lines = (part: Element): string[] =>
    [part, ...part.querySelectorAll('*')].map((node) => getComputedStyle(node)).filter((style) => style.borderTopWidth === '1px').map((style) => style.borderTopColor);

  it('the row of a map, inside its reach and outside', () => {
    const stops = onCard(<RegionMap copy={{ mapLabel: 'm', legendExcluded: 'e', legendCircle: String, legendCenter: 'c', listLabel: 'l', showList: String, hideList: 'h', rowState: { excluded: 'e', outside: 'o' } }} center={null} listMode="shown" onToggle={nothing} circles={[]} regions={[{ id: 'a', name: 'a', rings: [] }, { id: 'b', name: 'b', rings: [], outside: true, listed: true }]} />);
    for (const id of ['a', 'b']) {
      const drawn = lines(screen.getByTestId(`region-map-row-${id}`));
      expect(drawn).toHaveLength(1);
      for (const stop of stops) reads(id, [drawn[0]!, typedLine], stop);
    }
  });

  it('the shortcut of a command listed with no palette around it', () => {
    const stops = onCard(<div data-testid="list"><CommandList showShortcuts items={[{ id: 'a', label: 'a', shortcut: 'K' }]} /></div>);
    const drawn = lines(screen.getByTestId('list'));
    expect(drawn.length).toBeGreaterThan(0);
    for (const stop of stops) for (const line of drawn) reads('shortcut', [line, typedLine], stop);
  });

  it.each(['dots', 'lines', 'numbers'] as const)('the neutral %s of a carousel below its frame', (variant) => {
    const stops = onCard(<CarouselIndicators count={2} activeIndex={0} onSelect={nothing} position="below" color="neutral" variant={variant} />);
    const marks = [0, 1].map((index) => screen.getByTestId(`carousel-indicator-${index}`));
    /** The mark's fill, or its line where it is an outline, with its number beside it. */
    const [on, off] = marks.map((mark) => {
      const styles = [mark, ...mark.querySelectorAll('*')].map((node) => getComputedStyle(node));
      const filled = styles.find((style) => !/^$|transparent|rgba\(0, 0, 0, 0(\.0+)?\)/i.test(style.backgroundColor));
      return { mark: filled?.backgroundColor ?? lines(mark)[0]!, outlined: !filled, number: styles.at(-1)!.color };
    });
    for (const stop of stops) {
      reads('current', [on!.mark, neutral], stop);
      reads('idle', [off!.mark, off!.outlined ? neutral : alpha(text.primary, PILL.idleAlpha)], stop);
      if (variant === 'numbers') reads('idle number', [off!.number, neutral], stop, theme.contrast.text);
    }
    if (variant === 'numbers') expect(exactSeen(on!.number, on!.mark)).toBeGreaterThanOrEqual(theme.contrast.text);
  });

  it.each(['primary', 'neutral'] as const)('the %s arrows of a carousel: the disc on the Card', (color) => {
    const stops = onCard(<CarouselArrows copy={{ previous: 'p', next: 'n' }} onPrev={nothing} onNext={nothing} color={color} />);
    const button = screen.getByTestId('carousel-next-button');
    const disc = getComputedStyle(button).backgroundColor;
    const [edge = disc] = lines(button);
    for (const [ground] of stops) {
      expect(exactSeen(edge, ground), `edge ${edge} on ${ground}`).toBeGreaterThanOrEqual(nonText);
    }
  });

  it('the circle and the line of a step still ahead, and of a disabled one', () => {
    const stops = onCard(<Stepper steps={[{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }, { id: 'c', label: 'c', disabled: true }]} activeId="a" />);
    const dark = theme.mode === 'dark';
    const fill = (index: number): string => getComputedStyle(screen.getByTestId(`stepper-step-icon-${index}`)).backgroundColor;
    const line = getComputedStyle(screen.getAllByTestId(/^stepper-connector/)[0]!).backgroundColor;
    for (const stop of stops) {
      reads('idle', [fill(1), dark ? grey[700] : grey[300]], stop);
      reads('line', [line, dark ? grey[700] : grey[300]], stop);
      reads('disabled', [fill(2), dark ? grey[800] : grey[300]], stop);
    }
    reads('number', [getComputedStyle(screen.getByText('2')).color, text.primary], [fill(1), dark ? grey[700] : grey[300]], theme.contrast.text);
    reads('disabled number', [getComputedStyle(screen.getByText('3')).color, text.disabled], [fill(2), dark ? grey[800] : grey[300]]);
  });

  it('the filled part of a disabled slider', () => {
    const stops = onCard(<Slider dataTestId="off" disabled value={40} />);
    const { backgroundColor } = getComputedStyle(screen.getByTestId('off-track'));
    for (const stop of stops) reads('disabled', [backgroundColor, grey[400]], stop);
  });
});
