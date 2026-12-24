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
import { CommandList } from '../../components/form/Command/Command';
import { Card } from '../../components/layout/Card/Card';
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
});
