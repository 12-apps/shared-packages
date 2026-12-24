/**
 * A GREY OUTSIDE THE ROLES, STRAIGHT ON A GRADIENT CARD (FUT-8028): the hairline of a map's row and of a shortcut's
 * chip, and the marks of a carousel, read there no worse than as typed, at rest and under a pointer.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { CarouselArrows, CarouselIndicators } from '../../components/data-display/Carousel/Carousel.parts';
import { RegionMap } from '../../components/data-display/RegionMap/RegionMap';
import { REGION_MAP_COPY } from '../../components/data-display/RegionMap/RegionMap.fixtures';
import { Stepper } from '../../components/data-display/Stepper/Stepper';
import { circlePaint } from '../../components/data-display/Stepper/Stepper.paint';
import { CommandList } from '../../components/form/Command/Command';
import { Slider } from '../../components/form/Slider/Slider';
import { Card } from '../../components/layout/Card/Card';
import { WorkflowStep } from '../../components/utility/WorkflowStep/WorkflowStep';
import { createTheme, type Theme, ThemeProvider, useTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { alpha } from '../color';
import { tintOf } from '../declared-role';
import { inkOn } from '../hold-contrast';
import { surfaceAround } from '../page-around';
import { createUiTheme, type UiThemeOptions } from '../theme';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
/** A part in each accent, under the accent's own name. */
const inEveryRole = (part: (color: (typeof ROLES)[number]) => React.ReactNode): React.ReactNode =>
  ROLES.map((color) => <div key={color} data-testid={color}>{part(color)}</div>);
/** What a colour reads at on the stop it shows least on. */
const weakest = (color: string, stops: [string, string][]): number => Math.min(...stops.map(([ground]) => exactSeen(color, ground)));
const nothing = (): void => undefined;

describe.each(THEMES)('a grey on a gradient Card, %s', (_name, options) => {
  const ui = createUiTheme(options);
  const { text, nonText } = ui.contrast;
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const { grey, mode, background: { paper } } = theme.palette;
  const typedLine = mode === 'dark' ? grey[700] : grey[400];
  const typedRole = (role: (typeof ROLES)[number]): string => (role === 'neutral' ? grey[600] : tintOf(theme.palette[role === 'danger' ? 'error' : role]));

  /** Every stop of a Card that lifts, at rest and hovered: as painted, and as typed. */
  const onCard = (held: React.ReactNode): [string, string][] => {
    const seen: Theme[] = [];
    const Read = (): null => {
      seen.push(useTheme());
      return null;
    };
    render(<ThemeProvider theme={theme}><Card variant="gradient" interactive><Read />{held}</Card></ThemeProvider>);
    const { grounds, typedOn } = surfaceAround(seen.at(-1)!)!;
    return grounds.map((ground, i) => [ground, typedOn[i]!]);
  };
  const reads = (what: string, [drawn, typed]: [string, string], [ground, was]: [string, string], min = nonText): void => {
    const [now, before] = [exactSeen(drawn, ground), exactSeen(typed, was)];
    expect(Math.min(min, before) - now, `${what}: ${before.toFixed(2)} (${typed} on ${was}) -> ${now.toFixed(2)} (${drawn} on ${ground})`).toBeLessThan(0.02);
  };

  it('the row of a map, inside its reach and outside', () => {
    const stops = onCard(<RegionMap copy={REGION_MAP_COPY} center={null} listMode="shown" onToggle={nothing} circles={[]} regions={[{ id: 'a', name: 'a', rings: [] }, { id: 'b', name: 'b', rings: [], outside: true, listed: true }]} />);
    for (const id of ['a', 'b']) for (const stop of stops) reads(id, [getComputedStyle(screen.getByTestId(`region-map-row-${id}`)).borderTopColor, typedLine], stop);
  });

  it('the shortcut of a command listed with no palette around it', () => {
    const stops = onCard(<CommandList showShortcuts items={[{ id: 'a', label: 'a', shortcut: 'K' }]} />);
    const chip = screen.getByText('K').closest('.MuiChip-root')!;
    for (const stop of stops) reads('shortcut', [getComputedStyle(chip).borderTopColor, typedLine], stop);
  });

  it.each(['dots', 'lines', 'numbers'] as const)('the %s of a carousel below its frame', (variant) => {
    const stops = onCard(inEveryRole((color) => <CarouselIndicators count={2} activeIndex={0} onSelect={nothing} position="below" color={color} variant={variant} />));
    for (const color of ROLES) {
      const [active, idle] = screen.getByTestId(color).querySelectorAll('[data-testid^="carousel-indicator-"]');
      const [on, off] = [getComputedStyle(active!), getComputedStyle(idle!)];
      const typed = typedRole(color);
      for (const stop of stops) {
        if (variant === 'numbers') {
          reads(`${color} disc`, [on.backgroundColor, typed], stop);
          reads(`${color} rim`, [off.borderTopColor, typed], stop);
          expect(exactSeen(on.color, on.backgroundColor), `${color} current number`).toBeGreaterThanOrEqual(text);
          reads(`${color} number`, [off.color, typed], stop, text);
        } else {
          const drawn = (style: CSSStyleDeclaration): string => (variant === 'dots' ? style.color : style.backgroundColor);
          reads(`${color} current`, [drawn(on), typed], stop);
          reads(`${color} idle`, [drawn(off), alpha(typed, 0.3)], stop);
        }
      }
    }
  });

  it('the arrows of a carousel: the glyph on its disc, and the disc on the Card', () => {
    const stops = onCard(inEveryRole((color) => <CarouselArrows copy={{ previous: 'p', next: 'n' }} onPrev={nothing} onNext={nothing} position="outside" color={color} />));
    for (const color of ROLES) {
      const { color: glyph, backgroundColor: disc, boxShadow } = getComputedStyle(screen.getByTestId(color).querySelector('button')!);
      const edge = /#\w+|rgba?\([^)]*\)/.exec(boxShadow)?.[0] ?? disc;
      for (const [ground, was] of stops) {
        for (const fill of [disc, paper]) reads(`${color} glyph`, [glyph, typedRole(color)], [inkOn(fill, ground), inkOn(fill, was)]);
        expect(exactSeen(edge, ground), `${color} disc's edge: ${edge} on ${ground}`).toBeGreaterThanOrEqual(nonText);
      }
    }
  });

  /** MUI paints no disc under it, so what is read is the glyph on the Card. */
  it.each(['overlay', 'surface'] as const)('a disabled arrow, still fainter than an enabled one, %s', (variant) => {
    const arrows = { copy: { previous: 'p', next: 'n' }, onPrev: nothing, onNext: nothing, variant: variant === 'surface' ? variant : undefined };
    const stops = onCard(<CarouselArrows {...arrows} disablePrev />);
    const [off, on] = [screen.getByLabelText('p'), screen.getByLabelText('n')].map((arrow) => getComputedStyle(arrow));
    for (const stop of stops) reads('disabled', [off!.color, theme.palette.action.disabled], stop);
    expect(off!.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(Number(off!.opacity)).toBeLessThan(Number(on!.opacity));
  });

  /** A part drawn at less than its full opacity, as the eye sees it. */
  const faded = (color: string, by: string): string => alpha(color, Number(by));

  it('an arrow laid over the slide, at rest: its edge reads as its disc did', () => {
    const stops = onCard(<CarouselArrows copy={{ previous: 'p', next: 'n' }} onPrev={nothing} onNext={nothing} />);
    const { boxShadow, opacity } = getComputedStyle(screen.getByLabelText('n'));
    const edge = /#\w+|rgba?\([^)]*\)/.exec(boxShadow)![0];
    for (const stop of stops) reads('edge', [faded(edge, opacity), alpha(paper, 0.8 * 0.7)], stop);
    cleanup();
    render(<ThemeProvider theme={theme}><CarouselArrows copy={{ previous: 'p', next: 'n' }} onPrev={nothing} onNext={nothing} /></ThemeProvider>);
    expect(getComputedStyle(screen.getByLabelText('n')).opacity, 'on the page').toBe('0.7');
  });

  it('the faint line of a minimal workflow', () => {
    const flow = <WorkflowStep data-testid="flow" variant="minimal" currentStep={1} steps={['a', 'b', 'c', 'd'].map((id) => ({ id, title: id, status: 'pending' as const }))} />;
    const stops = onCard(flow);
    const line = (at: number): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(`flow-connector-${at}`));
    for (const stop of stops) {
      reads('line ahead', [faded(line(2).backgroundColor, line(2).opacity), alpha(typedStep.idle, 0.6)], stop);
      reads('done line', [faded(line(0).backgroundColor, line(0).opacity), alpha(typedRole('primary'), 0.6)], stop);
    }
    cleanup();
    render(<ThemeProvider theme={theme}>{flow}</ThemeProvider>);
    for (const at of [0, 2]) expect(line(at).opacity, 'on the page').toBe('0.6');
  });

  /** The page's grey under a step still ahead, its disabled one and the one under a pointer. */
  const typedStep = mode === 'dark' ? { idle: grey[700], hover: grey[600], disabled: grey[800] } : { idle: grey[300], hover: grey[400], disabled: grey[300] };

  it('the circle and the line of a step still ahead, and of a disabled one', () => {
    const steps = [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }, { id: 'c', label: 'c', disabled: true }];
    const around: Theme[] = [];
    const Read = (): null => {
      around.push(useTheme());
      return null;
    };
    const stops = onCard(<><Read /><Stepper steps={steps} activeId="a" /></>);
    const [idle, disabled] = [1, 2].map((index) => getComputedStyle(screen.getByTestId(`stepper-step-icon-${index}`)));
    const line = getComputedStyle(screen.getAllByTestId(/^stepper-connector/)[0]!).backgroundColor;
    const { hover } = circlePaint(around.at(-1)!, false);
    for (const stop of stops) {
      reads('idle', [idle!.backgroundColor, typedStep.idle], stop);
      reads('line', [line, typedStep.idle], stop);
      reads('disabled', [disabled!.backgroundColor, typedStep.disabled], stop);
      reads('hovered', [hover.backgroundColor, typedStep.hover], stop);
    }
    const { primary, disabled: dim } = theme.palette.text;
    reads('number', [idle!.color, primary], [idle!.backgroundColor, typedStep.idle], text);
    reads('hovered number', [hover.color, primary], [hover.backgroundColor, typedStep.hover], text);
    reads('disabled number', [disabled!.color, dim], [disabled!.backgroundColor, typedStep.disabled]);
  });

  it.each(['default', 'filled', 'minimal'] as const)('the grey circles and lines of a workflow, %s', (variant) => {
    const stops = onCard(<WorkflowStep data-testid="flow" color="neutral" variant={variant} currentStep={1} steps={['a', 'b', 'c', 'd'].map((id) => ({ id, title: id, status: 'pending' as const }))} />);
    const fill = (part: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(`flow-${part}`));
    for (const stop of stops) {
      reads('done', [fill('indicator-0').backgroundColor, typedRole('neutral')], stop);
      reads('done line', [fill('connector-0').backgroundColor, typedRole('neutral')], stop);
      reads('ahead', [fill('indicator-2').backgroundColor, typedStep.idle], stop);
      reads('line ahead', [fill('connector-2').backgroundColor, typedStep.idle], stop);
    }
    const [done, ahead] = [fill('indicator-0'), fill('indicator-2')];
    expect(exactSeen(done.color, done.backgroundColor), 'done number').toBeGreaterThanOrEqual(text);
    reads('number ahead', [ahead.color, theme.palette.text.secondary], [ahead.backgroundColor, typedStep.idle], text);
  });

  it('a disabled slider, no stronger than an enabled one', () => {
    const stops = onCard(<><Slider data-testid="off" disabled value={40} /><Slider data-testid="on" value={40} /></>);
    const drawn = (id: string): string => getComputedStyle(screen.getByTestId(id).closest('.MuiSlider-root') ?? screen.getByTestId(id).querySelector('.MuiSlider-root')!).color;
    for (const stop of stops) reads('disabled', [drawn('off'), grey[400]], stop);
    expect(weakest(drawn('off'), stops)).toBeLessThan(weakest(drawn('on'), stops) + 0.1);
  });
});
