/**
 * THE MARKS OVER A SLIDE (FUT-8028), on native: the row lays a chip of the page's own paper over the slides, so its marks
 * are the page's wherever the carousel stands. Below the frame there is no chip, and they are calculated on what is around.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Carousel } from './index.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';
import { createUiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { Box } from '../../layout/Box/index.native';
import { Card } from '../../layout/Card/index.native';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const items = ['a', 'b'].map((id) => ({ id, title: id, content: null }));
type Wrap = (children: React.ReactNode) => React.ReactNode;
const page: Wrap = (children) => children;
const card: Wrap = (children) => <Card variant="gradient" interactive>{children}</Card>;
const box: Wrap = (children) => <Box bg="primary">{children}</Box>;

describe.each(THEMES)('the marks of a native carousel, %s', (_name, options) => {
  const theme = createUiTheme(options);
  /** The row's chip and every colour its marks paint. */
  const painted = async (wrap: Wrap, props: object): Promise<string> => {
    render(<UiThemeContext.Provider value={theme}>{wrap(<Carousel items={items} copy={PT_BR_CAROUSEL_COPY} {...props} />)}</UiThemeContext.Provider>);
    await act(async () => {});
    const row = screen.getByTestId('carousel-indicators');
    const seen = [row, ...row.querySelectorAll<HTMLElement>('*')].map((node) => {
      const { backgroundColor, borderTopColor } = getComputedStyle(node);
      return `${backgroundColor} ${borderTopColor}`;
    });
    cleanup();
    return seen.join(' | ');
  };

  it.each(['dots', 'lines', 'numbers', 'pills'])('are the page ones over a slide: %s', async (indicatorVariant) => {
    const own = await painted(page, { indicatorVariant, variant: 'cards' });
    expect(await painted(card, { indicatorVariant, variant: 'cards' })).toBe(own);
    expect(await painted(box, { indicatorVariant, variant: 'cards' })).toBe(own);
  });

  it('are calculated on the Card below the frame', async () => {
    const props = { indicatorVariant: 'dots', indicatorPosition: 'below' };
    expect(await painted(card, props)).not.toBe(await painted(page, props));
  });
});
