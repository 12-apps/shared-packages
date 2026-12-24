/**
 * THE DOTS OVER A SLIDE (FUT-8028): a slide of the `cards` variant is a paper of the page, and a photo is its own ground,
 * so the dots on them are the page's wherever the carousel stands. Below the frame, or over a bare slide, they lie on it.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { PT_BR_CAROUSEL_COPY } from '../../../../pt-BR';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { Carousel } from '../Carousel';
import type { CarouselProps } from '../Carousel.types';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const SURFACES: [string, (children: React.ReactNode) => React.ReactNode][] = [
  ['a gradient Card', (children) => <Card variant="gradient" interactive>{children}</Card>],
  ['a painted Box', (children) => <Box bg="primary">{children}</Box>],
];
const bare = ['a', 'b'].map((id) => ({ id, title: id, content: null }));
const photos = bare.map((item) => ({ ...item, image: `https://x.test/${item.id}.jpg` }));
/** Each variant, with what it paints its marks in. */
const VARIANTS = [
  ['dots', ['color']],
  ['lines', ['backgroundColor']],
  ['numbers', ['color', 'backgroundColor', 'borderColor']],
] as const;

describe.each(THEMES)('the dots of a carousel, %s', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  /** The active mark's colour and the idle one's. */
  const marks = (props: Partial<CarouselProps>, wrap: (children: React.ReactNode) => React.ReactNode = (children) => children) => {
    render(<ThemeProvider theme={theme}>{wrap(<Carousel items={bare} copy={PT_BR_CAROUSEL_COPY} indicatorVariant="dots" {...props} />)}</ThemeProvider>);
    const seen = [0, 1].map((index) => {
      const { color, backgroundColor, borderColor } = getComputedStyle(screen.getByTestId(`carousel-indicator-${index}`));
      return { color, backgroundColor, borderColor };
    });
    cleanup();
    return seen;
  };

  describe.each(SURFACES)('on %s', (_surface, wrap) => {
    it.each(VARIANTS)('are the page ones on a slide of its own paper and over a photo: %s', (indicatorVariant, painted) => {
      for (const props of [{ variant: 'cards' as const }, { items: photos }, { variant: 'cards' as const, items: photos }]) {
        const [here, page] = [marks({ ...props, indicatorVariant }, wrap), marks({ ...props, indicatorVariant })];
        for (const part of painted) expect(here.map((mark) => mark[part])).toEqual(page.map((mark) => mark[part]));
      }
    });
  });

  it('read on the lifted paper of a card slide', () => {
    const seen = marks({ variant: 'cards' }, SURFACES[0]![1]);
    const paper = theme.palette.mode === 'dark' ? '#2e2e2e' : theme.palette.background.paper;
    expect(exactSeen(seen[0]!.color, paper)).toBeGreaterThanOrEqual(3);
  });

  it('are calculated on the Card where nothing lies between', () => {
    const typed = marks({})[0]!.color;
    const inCard = marks({}, SURFACES[0]![1])[0]!.color;
    const below = marks({ indicatorPosition: 'below', variant: 'cards' }, SURFACES[0]![1])[0]!.color;
    expect(below).toBe(inCard);
    expect(inCard).not.toBe(typed);
  });
});
