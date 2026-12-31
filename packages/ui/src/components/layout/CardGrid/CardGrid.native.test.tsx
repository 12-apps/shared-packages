import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type * as ReactNative from 'react-native';
import { Platform, type ScrollViewProps } from 'react-native';
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import { fixedColumns, fluidColumns, scrollCardWidth } from './CardGrid.metrics';
import { CardGrid } from './index.native';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** The rail's own props: react-native-web drops `snapToInterval`, which a device snaps by. */
const rail = vi.hoisted((): { props?: ScrollViewProps } => ({}));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof ReactNative>();
  const ScrollView = (props: ScrollViewProps) => {
    rail.props = props;
    return <native.ScrollView {...props} />;
  };
  return { ...native, ScrollView };
});

/** jsdom lays nothing out: the observer react-native-web reads `onLayout` from is supplied, as in the Columns test. */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());

/** react-native-web measures on the next timer, so what follows a call is waited for. */
function layOut(width: number): void {
  const grid = screen.getByTestId('grid');
  Object.defineProperty(grid, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(grid, 'offsetHeight', { configurable: true, value: 200 });
  act(() => {
    layout.notify?.([{ target: grid } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const cards = (count: number) => Array.from({ length: count }, (_, i) => <div key={i} data-testid={`card-${i}`} />);
const cell = (index = 0) => screen.getByTestId(`card-${index}`).parentElement as HTMLElement;
const px = (value: string) => Number.parseFloat(value);

describe('CardGrid (native) arithmetic', () => {
  it('fixed: as many columns as fit, the free width spread around them', () => {
    // Two 130 cards and a 16 gap leave 82: 41 per column, half of it on each side.
    expect(fixedColumns(358, 130, 16)).toEqual({ cardWidth: 130, columnGap: 57, inset: 20.5 });
    expect(fixedColumns(276, 130, 16)).toEqual({ cardWidth: 130, columnGap: 16, inset: 0 });
    expect(fixedColumns(100, 130, 16)).toEqual({ cardWidth: 130, columnGap: 16, inset: 0 });
  });

  it('fluid: the columns share the row, and never go under the minimum', () => {
    expect(fluidColumns(358, 130, 16)).toEqual({ cardWidth: 171, columnGap: 16, inset: 0 });
    expect(fluidColumns(275, 130, 16).cardWidth).toBe(275);
    expect(fluidColumns(100, 130, 16).cardWidth).toBe(130);
  });

  it('scroll: two cards and a 28 peek, an even split with no more cards, and the cap', () => {
    const width = scrollCardWidth(358, 6, 264, 1);
    expect(width * 2 + 16 * 2 + 28).toBe(358);
    expect(scrollCardWidth(358, 2, 264, 1)).toBe(171);
    expect(scrollCardWidth(200, 1, 264, 1)).toBe(200);
    expect(scrollCardWidth(1200, 6, 264, 1)).toBe(264);
    expect(scrollCardWidth(358, 6, 1000, 0.5)).toBe((358 - 30) / 2);
  });
});

describe('CardGrid (native)', () => {
  it('fixed is the default: cards keep their width while the gutters follow the box', async () => {
    render(<CardGrid cardWidth={130} gridTestId="grid">{cards(3)}</CardGrid>);
    expect(cell()).toHaveStyle({ width: '130px' });
    layOut(358);
    await waitFor(() => expect(cell().parentElement).toHaveStyle({ columnGap: '57px', rowGap: '16px', paddingLeft: '20.5px', flexWrap: 'wrap' }));
    expect(cell()).toHaveStyle({ width: '130px' });
    expect(screen.getByTestId('grid')).toHaveStyle({ paddingBottom: '2px' });
  });

  it('fluid cards grow, a lone one to one track, and stay mounted as the columns change', async () => {
    render(<CardGrid cardWidth={130} variant="fluid" gridTestId="grid">{cards(1)}</CardGrid>);
    const card = screen.getByTestId('card-0');
    layOut(358);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '171px' }));
    layOut(800);
    await waitFor(() => expect(px(cell().style.width || getComputedStyle(cell()).width)).toBeCloseTo((800 - 4 * 16) / 5, 3));
    expect(screen.getByTestId('card-0')).toBe(card);
  });

  it('gives the fluid row 1px more than its box, so a width measured rounded up does not wrap a full row early', async () => {
    render(<CardGrid cardWidth={130} variant="fluid" gridTestId="grid">{cards(3)}</CardGrid>);
    layOut(289);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '136.5px' }));
    expect(cell().parentElement).toHaveStyle({ flexWrap: 'wrap', marginRight: '-1px' });
  });

  it('scroll cards leave a peek, snap at each start, and take 1.6 of cardWidth at most', async () => {
    render(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid">{cards(6)}</CardGrid>);
    layOut(358);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '149px' }));
    expect(rail.props).toMatchObject({ snapToInterval: 149 + 16, snapToAlignment: 'start', decelerationRate: 'fast' });
    expect(getComputedStyle(screen.getByTestId('grid')).getPropertyValue('scroll-snap-type')).toBe('x mandatory');
    expect(getComputedStyle(cell().parentElement as HTMLElement).getPropertyValue('scroll-snap-align')).toBe('start');
    layOut(1200);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '264px' }));
  });

  it('names the rail in a browser and leaves its Tab stop to it', () => {
    const { rerender } = render(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid">{cards(6)}</CardGrid>);
    expect(screen.getByRole('group', { name: 'Items' })).toBe(screen.getByTestId('grid'));
    expect(screen.getByTestId('grid')).not.toHaveAttribute('tabindex');
    const scrollLabel = PT_BR_UI_LABELS.cardGrid?.scroll;
    rerender(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid" scrollLabel={scrollLabel}>{cards(6)}</CardGrid>);
    expect(screen.getByRole('group', { name: 'Itens' })).toBe(screen.getByTestId('grid'));
  });

  it('says nothing of the rail on a device, which never stops on it', () => {
    const system = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    onTestFinished(() => system.mockRestore());
    render(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid">{cards(6)}</CardGrid>);
    expect(rail.props).not.toHaveProperty('role');
    expect(rail.props).not.toHaveProperty('aria-label');
  });

  it.each(['fixed', 'fluid'] as const)('gives %s, which does not scroll, no role', (variant) => {
    render(<CardGrid cardWidth={165} variant={variant} gridTestId="grid" scrollLabel="Mais vendidos">{cards(6)}</CardGrid>);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.queryAllByLabelText('Mais vendidos')).toHaveLength(0);
  });

  it('honours maxCardWidth on the rail', async () => {
    render(<CardGrid cardWidth={165} maxCardWidth={140} variant="scroll" gridTestId="grid">{cards(6)}</CardGrid>);
    layOut(358);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '140px' }));
  });

  it('visibleCards, gapPx: that many whole cards and the peek, the same card however few the rail holds', async () => {
    const props = { cardWidth: 165, maxCardWidth: 999, variant: 'scroll', visibleCards: 3, gapPx: 8, gridTestId: 'grid' } as const;
    const { rerender } = render(<CardGrid {...props}>{cards(7)}</CardGrid>);
    layOut(352);
    // (352 - 3 gaps of 8 - the 28 peek) / 3.
    await waitFor(() => expect(cell()).toHaveStyle({ width: '100px' }));
    expect(screen.getByTestId('grid').firstElementChild).toHaveStyle({ columnGap: '8px' });
    expect(rail.props).toMatchObject({ snapToInterval: 108 });
    rerender(<CardGrid {...props}>{cards(1)}</CardGrid>);
    expect(cell()).toHaveStyle({ width: '100px' });
  });

  it('gapPx spaces the wrapping variants', async () => {
    render(<CardGrid cardWidth={130} variant="fluid" gapPx={8} gridTestId="grid">{cards(3)}</CardGrid>);
    layOut(268);
    await waitFor(() => expect(cell().parentElement).toHaveStyle({ columnGap: '8px', rowGap: '8px' }));
    expect(cell()).toHaveStyle({ width: '130px' });
  });

  it('hides the scroll indicator only when asked', () => {
    const { rerender } = render(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid">{cards(6)}</CardGrid>);
    expect(rail.props?.showsHorizontalScrollIndicator).not.toBe(false);
    rerender(<CardGrid cardWidth={165} variant="scroll" gridTestId="grid" hideScrollbar>{cards(6)}</CardGrid>);
    expect(rail.props?.showsHorizontalScrollIndicator).toBe(false);
  });

  it("scales its lengths with the theme's density", () => {
    render(
      <UiProvider theme={createUiTheme({ density: 0.5 })}>
        <CardGrid cardWidth={130} gridTestId="grid">{cards(2)}</CardGrid>
      </UiProvider>,
    );
    expect(cell()).toHaveStyle({ width: '65px' });
    expect(screen.getByTestId('grid')).toHaveStyle({ paddingBottom: '1px' });
  });

  it("scales the rail's gap, its snap and its cards too", async () => {
    render(
      <UiProvider theme={createUiTheme({ density: 0.5 })}>
        <CardGrid cardWidth={165} variant="scroll" gridTestId="grid">{cards(2)}</CardGrid>
      </UiProvider>,
    );
    expect(screen.getByTestId('grid').firstElementChild).toHaveStyle({ columnGap: '8px', paddingBottom: '1px' });
    layOut(208);
    await waitFor(() => expect(cell()).toHaveStyle({ width: '100px' }));
    expect(rail.props).toMatchObject({ snapToInterval: 108 });
  });

  it("gives a fragment's cards a cell each, skips an absent one, and draws an empty grid", () => {
    const { rerender } = render(
      <CardGrid cardWidth={130} gridTestId="grid">
        <>{cards(2)}</>
        {null}
        <div data-testid="last" />
      </CardGrid>,
    );
    expect(cell().parentElement?.children).toHaveLength(3);
    rerender(<CardGrid cardWidth={130} gridTestId="grid">{null}</CardGrid>);
    expect(screen.getByTestId('grid').firstElementChild?.children).toHaveLength(0);
  });
});
