import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable } from 'react-native';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { contentWidth } from './box-grid';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { statedMark } from '../../../tokens/words-on-fill';

/**
 * The native half of the grid, container, ring, border width, overflow axis
 * and cursor props (FUT-7042). A grid and a container measure themselves
 * (`onLayout`, which react-native-web reads from one ResizeObserver and the
 * element's offset box); jsdom lays nothing out, so both are supplied, as the
 * `Columns` test does.
 */

const theme = createUiTheme();
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** react-native-web measures on the next task (`UIManager.measure`): what the layout changes is awaited with `waitFor`. */
function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 400 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const cellOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;

/** A child with state of its own: it reports each mount, and a button counts up. */
function Counter({ onMount }: { onMount: () => void }) {
  const [count, setCount] = React.useState(0);
  React.useEffect(onMount, [onMount]);
  return <button type="button" data-testid="count" onClick={() => setCount((value) => value + 1)}>{count}</button>;
}

describe('Box (native): the resolver', () => {
  it('folds an overflow axis into overflow, maps the default pointer, and drops the grid area', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ overflowX: 'hidden', cursor: 'default', area: 'main' }, theme))).toEqual({
      overflow: 'hidden',
      cursor: 'auto',
    });
    expect(nativeBoxLayout(resolveBoxLayout({ overflowY: 'hidden', cursor: 'pointer' }, theme))).toEqual({ overflow: 'hidden', cursor: 'pointer' });
  });

  it('draws the ring and the border width with the same numbers as the web', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ outline: { width: 2 }, bordered: 'left', borderWidth: 4, borderColor: 'primary' }, theme))).toEqual({
      outlineWidth: 2,
      outlineStyle: 'solid',
      outlineColor: theme.palette.primary.main,
      outlineOffset: 0,
      borderWidth: 0,
      borderLeftWidth: 4,
      borderStyle: 'solid',
      borderColor: theme.palette.primary.main,
    });
  });

  it('draws no focus ring and no row template, as its notes say', () => {
    const plain = nativeBoxLayout(resolveBoxLayout({ columns: 2 }, theme));
    expect(nativeBoxLayout(resolveBoxLayout({ columns: 2, rows: [48, { min: 'min-content', max: 96 }], focusRing: { width: 2 } }, theme))).toEqual(plain);
    render(<Box focusRing={{ width: 3 }} dataTestId="ring" />);
    expect(screen.getByTestId('ring').style.outlineWidth).toBe('');
  });

  it('gives a grid its gaps without making it a flex column', () => {
    expect(resolveBoxLayout({ columns: 2, rowGap: 2, columnGap: 2.75 }, theme)).toEqual({ rowGap: 16, columnGap: 22 });
  });
});

describe('Box (native): grid and container', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('stacks the cells until measured, then lays them out as a wrapping row of columns', async () => {
    render(
      <Box columns={2} rowGap={1} columnGap={1} autoRows={{ min: 84, max: 'auto' }} dataTestId="grid">
        <div data-testid="a">a</div>
        <div data-testid="b">b</div>
        <div data-testid="c">c</div>
      </Box>,
    );
    const grid = screen.getByTestId('grid');
    expect(grid).toHaveStyle({ flexDirection: 'column', minHeight: '' });
    expect(cellOf('a')).toHaveStyle({ minHeight: '84px' });
    layOut(grid, 408);
    await waitFor(() => expect(grid).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', columnGap: '8px', rowGap: '8px' }));
    expect(cellOf('a')).toHaveStyle({ flexGrow: '1', minHeight: '84px' });
    expect(cellOf('c').parentElement).toBe(grid);
  });

  it('gives each child of a Fragment a cell of its own, as CSS grid does', () => {
    render(
      <Box columns={2} dataTestId="grid">
        <>
          <div key="x" data-testid="x">x</div>
          <div key="y" data-testid="y">y</div>
        </>
        <>
          <div key="x" data-testid="x2">x</div>
        </>
        {null}
      </Box>,
    );
    const grid = screen.getByTestId('grid');
    expect(grid.children).toHaveLength(3);
    expect(['x', 'y', 'x2'].map((id) => cellOf(id).parentElement)).toEqual([grid, grid, grid]);
  });

  it('applies a below entry once its named container is measured under the line', async () => {
    render(
      <Box container="board" dataTestId="screen">
        <Box direction="row" below={{ width: 900, container: 'board', wrap: true }} dataTestId="header" />
        <Box below={{ width: 1600, container: 'board', hidden: true }} dataTestId="sub" />
        <Box columns={2} below={{ width: 700, columns: 1 }} dataTestId="list">
          <div data-testid="item">item</div>
        </Box>
      </Box>,
    );
    const screenBox = screen.getByTestId('screen');
    expect(screen.getByTestId('header')).not.toHaveStyle({ flexWrap: 'wrap' });
    expect(screen.getByTestId('sub')).not.toHaveStyle({ display: 'none' });

    layOut(screenBox, 1280);
    await waitFor(() => expect(screen.getByTestId('sub')).toHaveStyle({ display: 'none' }));
    expect(screen.getByTestId('header')).not.toHaveStyle({ flexWrap: 'wrap' });

    layOut(screenBox, 650);
    await waitFor(() => expect(screen.getByTestId('header')).toHaveStyle({ flexWrap: 'wrap' }));
    layOut(screen.getByTestId('list'), 600);
    // One column: the cell takes the whole row.
    await waitFor(() => expect(cellOf('item').style.maxWidth).toMatch(/^100\.\d+%$/u));
  });

  /** The View that arranges a scroller's children where the box measures it, else `null` (FUT-8210). */
  const arrangingOf = (id: string): HTMLElement | null => {
    const content = screen.getByTestId(`${id}-viewport`).firstElementChild as HTMLElement;
    const parent = cellOf('a').parentElement as HTMLElement;
    return parent === content ? null : parent;
  };
  const pair = <>{['a', 'b'].map((id) => <Box key={id} dataTestId={id} />)}</>;
  /** The cells are those of a box of `width` with no padding of its own. */
  const sizedAs = async (width: number) => {
    render(<Box columns={2} gap={2} dataTestId="still">{['c', 'd'].map((id) => <Box key={id} dataTestId={id} />)}</Box>);
    layOut(screen.getByTestId('still'), width);
    await waitFor(() => expect(cellOf('c').style.flexBasis).not.toBe(''));
    await waitFor(() => expect(cellOf('a').style.flexBasis).toBe(cellOf('c').style.flexBasis));
  };

  // A scroller's width is not counted: the View that arranges the children is measured.
  // Each width is what react-native-web draws in a 400 px box, which a count of the keys got wrong.
  it.each([
    ['a percentage start beside a padding', { paddingStart: '10%', padding: 41 }, 318],
    ['a percentage end beside paddingHorizontal', { paddingInlineEnd: '5%', paddingHorizontal: 41 }, 319],
    ['a start beside paddingHorizontal and a padding written last', { paddingStart: 41, paddingHorizontal: 41, padding: 0 }, 318],
    ['paddingInline and a start before a padding', { paddingInline: 41, paddingStart: 41, padding: 0 }, 318],
    ['an end beside pl and pr, at the width Chrome draws right to left', { paddingEnd: 23 }, 329],
    ['a left, an inline end and a start', { paddingLeft: 41, paddingInlineEnd: 41, paddingStart: 0 }, 318],
    ['a left and an inline end', { paddingLeft: 4, paddingInlineEnd: 30 }, 366],
    ['a percentage padding', { padding: '10%' }, 320],
    ['no style', undefined, 344],
  ] as Array<[string, React.ComponentProps<typeof Box>['style'], number]>)('sizes a scrolling grid\'s cells from what its content measures: %s', async (_name, style, width) => {
    render(<Box columns={2} gap={2} scroll pl={1} pr={6} style={style} dataTestId="under">{pair}</Box>);
    layOut(screen.getByTestId('under'), 400);
    // Stacked until the content is measured, as before the first measure of any grid.
    expect(cellOf('a').style.flexBasis).toBe('');
    layOut(arrangingOf('under') as HTMLElement, width);
    await sizedAs(width);
  });

  it('measures the content again when it is resized', async () => {
    render(<Box columns={2} gap={2} scroll style={{ paddingLeft: 4 }} dataTestId="under">{pair}</Box>);
    layOut(arrangingOf('under') as HTMLElement, 300);
    await waitFor(() => expect(cellOf('a').style.flexBasis).not.toBe(''));
    layOut(arrangingOf('under') as HTMLElement, 123);
    await sizedAs(123);
  });

  it('arranges the children in the measured View and pads around it', () => {
    render(<Box columns={2} gap={2} scroll p={1} align="center" style={{ paddingLeft: 4 }} dataTestId="under">{pair}</Box>);
    const arranging = arrangingOf('under') as HTMLElement;
    expect(arranging).toHaveStyle({ flexGrow: '1', flexDirection: 'column', alignItems: 'center', paddingLeft: '0px' });
    expect(arranging.parentElement).toHaveStyle({ flexGrow: '1', paddingLeft: '4px', paddingRight: '8px' });
    expect((arranging.parentElement as HTMLElement).style.alignItems).toBe('');
  });

  it('reports the outer box to the caller\'s onLayout', async () => {
    const onLayout = vi.fn();
    render(<Box columns={2} gap={2} scroll style={{ paddingLeft: 4 }} onLayout={onLayout} dataTestId="under">{pair}</Box>);
    layOut(screen.getByTestId('under'), 400);
    await waitFor(() => expect(onLayout).toHaveBeenCalled());
    layOut(arrangingOf('under') as HTMLElement, 366);
    await waitFor(() => expect(cellOf('a').style.flexBasis).not.toBe(''));
    expect(onLayout.mock.calls.map(([event]) => event.nativeEvent.layout.width)).toEqual([400]);
  });

  it('gives a scrolling container\'s entries the width its content measures', async () => {
    render(
      <Box scroll container="shell" style={{ paddingHorizontal: 24 }} dataTestId="under">
        <Box below={{ container: 'shell', width: 300, hidden: true }} dataTestId="a" />
      </Box>,
    );
    layOut(screen.getByTestId('under'), 320);
    layOut(screen.getByTestId('a').parentElement as HTMLElement, 272);
    await waitFor(() => expect(screen.getByTestId('a')).toHaveStyle({ display: 'none' }));
  });

  // RN places an absolute child against its nearest positioned View: the measured one must not be it.
  it('leaves an absolute child of a scroller placed against the content container', () => {
    render(<Box columns={2} scroll dataTestId="under">{pair}</Box>);
    expect(getComputedStyle(arrangingOf('under') as HTMLElement).position).toBe('static');
  });

  it.each([
    ['grid', { columns: 2 }],
    ['container', { container: 'shell' }],
  ] satisfies Array<[string, Partial<React.ComponentProps<typeof Box>>]>)('keeps a scrolling %s\'s child mounted when its style gains or loses a padding', (_name, props) => {
    const onMount = vi.fn();
    const box = (style?: React.ComponentProps<typeof Box>['style']) => (
      <Box scroll {...props} style={style}><Counter onMount={onMount} /></Box>
    );
    const { rerender } = render(box());
    fireEvent.click(screen.getByTestId('count'));
    rerender(box({ paddingHorizontal: 24 }));
    rerender(box());
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('arranges a scroller with no grid and no container on its content container', () => {
    render(<Box scroll gap={2} style={{ paddingHorizontal: 24 }} dataTestId="under"><Box dataTestId="a" /></Box>);
    expect(screen.getByTestId('a').parentElement).toBe(screen.getByTestId('under-viewport').firstElementChild);
  });

  it('counts the padding of a grid box that does not scroll', async () => {
    render(<Box columns={2} gap={2} style={{ padding: 40 }} dataTestId="under">{pair}</Box>);
    const under = screen.getByTestId('under');
    expect(cellOf('a').parentElement).toBe(under);
    layOut(under, 200);
    await sizedAs(120);
  });

  it.each(['paddingLeft', 'paddingRight', 'paddingStart', 'paddingEnd'])('takes %s off the content width', (key) => {
    expect(contentWidth(200, { [key]: 10 })).toBe(190);
  });

  // Round 1 B1: the cells are sized from the CONTENT width, so padding cannot push the last column onto a new line.
  it('keeps every column of a padded grid on one line', async () => {
    render(
      <Box columns={4} gap={2} p={2} dataTestId="grid">
        {['a', 'b', 'c', 'd'].map((id) => <Box key={id} dataTestId={id} />)}
      </Box>,
    );
    const grid = screen.getByTestId('grid');
    layOut(grid, 400);
    await waitFor(() => expect(grid).toHaveStyle({ flexDirection: 'row' }));
    const content = 400 - 2 * 16;
    const bases = ['a', 'b', 'c', 'd'].map((id) => (Number.parseFloat(cellOf(id).style.flexBasis) / 100) * content);
    expect(bases.reduce((sum, basis) => sum + basis, 0) + 3 * 16).toBeLessThanOrEqual(content);
  });

  // Round 1 B2: the card itself fills its cell, which the row stretches and the autoRows floor holds up.
  it('stretches each grid child over its cell, the autoRows floor included', async () => {
    render(
      <Box columns={2} autoRows={{ min: 84, max: 'auto' }} dataTestId="grid">
        <Box bordered dataTestId="short" />
        <Box bordered style={{ flexGrow: 0.5 }} dataTestId="own" />
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 400);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    expect(cellOf('short')).toHaveStyle({ minHeight: '84px' });
    expect(screen.getByTestId('short').style.flexGrow).toBe('1');
    // A child's own style still wins.
    expect(screen.getByTestId('own').style.flexGrow).toBe('0.5');
  });

  // Round 1 B3: a container is measured by its content box, as the web's container query is.
  it('measures a container without its padding and border', async () => {
    render(
      <>
        <Box container="board" p={2} dataTestId="board">
          <Box below={{ width: 700, container: 'board', hidden: true }} dataTestId="wide-only" />
        </Box>
        <Box container="header" bordered dataTestId="frame">
          <Box direction="row" below={{ width: 900, container: 'header', wrap: true }} dataTestId="row" />
        </Box>
      </>,
    );
    layOut(screen.getByTestId('board'), 720);
    await waitFor(() => expect(screen.getByTestId('wide-only')).toHaveStyle({ display: 'none' }));
    layOut(screen.getByTestId('frame'), 900);
    await waitFor(() => expect(screen.getByTestId('row')).toHaveStyle({ flexWrap: 'wrap' }));
  });

  // Round 1 B4: a child `below` hides leaves the grid: no cell, and no share of the columns.
  it('takes a hidden child out of the grid', async () => {
    render(
      <Box container="tv" dataTestId="tv">
        <Box columns={['1fr', '2fr', '1fr']} dataTestId="grid">
          <Box dataTestId="first" />
          <Box below={{ width: 1600, container: 'tv', hidden: true }} dataTestId="gone" />
          <Box dataTestId="second" />
        </Box>
      </Box>,
    );
    layOut(screen.getByTestId('tv'), 1280);
    const grid = screen.getByTestId('grid');
    layOut(grid, 800);
    await waitFor(() => expect(screen.getByTestId('gone')).toHaveStyle({ display: 'none' }));
    await waitFor(() => expect(grid).toHaveStyle({ flexDirection: 'row' }));
    // Its cell stays (round 2 B1: no remount), drawn `display: none`, with no basis of its own.
    expect(cellOf('gone')).toHaveStyle({ display: 'none' });
    expect(cellOf('gone').style.flexBasis).toBe('');
    expect(cellOf('second')).toHaveStyle({ flexGrow: '2' });
    expect(grid.children).toHaveLength(3);
  });

  // Round 2 B1: crossing the line keeps the same element in the same place, so the item's state survives.
  it('keeps a grid item that below hides and shows mounted, with its state', async () => {
    const onMount = vi.fn();
    render(
      <Box container="tv" dataTestId="tv">
        <Box columns={2} dataTestId="grid">
          <Box dataTestId="first" />
          <Box below={{ width: 1600, container: 'tv', hidden: true }} dataTestId="toggled"><Counter onMount={onMount} /></Box>
        </Box>
      </Box>,
    );
    const tv = screen.getByTestId('tv');
    layOut(tv, 1700);
    fireEvent.click(screen.getByTestId('count'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    layOut(tv, 1280);
    await waitFor(() => expect(screen.getByTestId('toggled')).toHaveStyle({ display: 'none' }));
    layOut(tv, 1700);
    await waitFor(() => expect(screen.getByTestId('toggled')).not.toHaveStyle({ display: 'none' }));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  // Round 2 B2: as a CSS grid item, only an item of auto height stretches, and none under a start alignment.
  it('stretches only a grid item of auto height, and none when the grid aligns its items', async () => {
    render(
      <>
        <Box columns={3} autoRows={{ min: 84, max: 'auto' }} dataTestId="grid">
          <Box height={40} dataTestId="fixed" />
          <Box grow={0} dataTestId="still" />
          <Box dataTestId="auto" />
        </Box>
        <Box columns={2} autoRows={{ min: 84, max: 'auto' }} align="start" dataTestId="top">
          <Box dataTestId="aligned" />
        </Box>
      </>,
    );
    layOut(screen.getByTestId('grid'), 600);
    layOut(screen.getByTestId('top'), 600);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    await waitFor(() => expect(screen.getByTestId('top')).toHaveStyle({ flexDirection: 'row' }));
    expect(screen.getByTestId('auto').style.flexGrow).toBe('1');
    expect(screen.getByTestId('fixed').style.flexGrow).not.toBe('1');
    expect(screen.getByTestId('fixed')).toHaveStyle({ height: '40px' });
    expect(screen.getByTestId('still').style.flexGrow).toBe('0');
    expect(screen.getByTestId('aligned').style.flexGrow).not.toBe('1');
  });

  // Round 2 B3: a function style is called with the press state, never wrapped in an array.
  it('keeps a Pressable grid item\'s function style', async () => {
    render(
      <Box columns={2} dataTestId="grid">
        <Pressable testID="press" style={({ pressed }) => ({ backgroundColor: pressed ? 'blue' : 'red', paddingTop: 8 })} />
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 400);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    expect(screen.getByTestId('press')).toHaveStyle({ backgroundColor: 'rgb(255, 0, 0)', paddingTop: '8px' });
    expect(screen.getByTestId('press').style.flexGrow).toBe('1');
  });

  // Round 3 B1: a grid that aligns its items places each in its cell, as CSS grid's align-items does in the row.
  it('places a grid item in its cell by the grid\'s align', async () => {
    render(
      <>
        {(['center', 'end', 'start'] as const).map((align) => (
          <Box key={align} columns={2} autoRows={{ min: 84, max: 'auto' }} align={align} dataTestId={`grid-${align}`}>
            <Box dataTestId={`item-${align}`} />
          </Box>
        ))}
        <Box columns={2} autoRows={{ min: 84, max: 'auto' }} dataTestId="grid-stretch">
          <Box dataTestId="item-stretch" />
        </Box>
      </>,
    );
    for (const align of ['center', 'end', 'start', 'stretch']) layOut(screen.getByTestId(`grid-${align}`), 600);
    await waitFor(() => expect(screen.getByTestId('grid-stretch')).toHaveStyle({ flexDirection: 'row' }));
    expect(cellOf('item-center')).toHaveStyle({ justifyContent: 'center', minHeight: '84px' });
    expect(cellOf('item-end')).toHaveStyle({ justifyContent: 'flex-end', minHeight: '84px' });
    // Start and stretch keep the cell as it was: the child at the top, or filling it.
    expect(cellOf('item-start').style.justifyContent).toBe('');
    expect(cellOf('item-stretch').style.justifyContent).toBe('');
    expect(screen.getByTestId('item-stretch').style.flexGrow).toBe('1');
  });

  it('keeps the caller\'s own onLayout beside the measure', async () => {
    const onLayout = vi.fn();
    render(<Box container="pane" onLayout={onLayout} dataTestId="pane" />);
    layOut(screen.getByTestId('pane'), 500);
    await waitFor(() => expect(onLayout).toHaveBeenCalledTimes(1));
  });

  it('draws a dashed hairline with React Native\'s own border style', () => {
    render(<Box bordered borderColor="divider" borderStyle="dashed" radius={6} dataTestId="paper" />);
    const { style } = screen.getByTestId('paper');
    expect([style.borderTopWidth, style.borderTopStyle || style.borderStyle]).toEqual(['1px', 'dashed']);
    expect(nativeBoxLayout(resolveBoxLayout({ bordered: true, borderStyle: 'dashed' }, theme))).toMatchObject({ borderStyle: 'dashed', borderWidth: 1 });
  });

  it('draws the field edge a resting input draws', () => {
    const edge = resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);
    expect(nativeBoxLayout(resolveBoxLayout({ bordered: true, borderColor: 'field' }, theme))).toMatchObject({ borderColor: edge, borderWidth: 1 });
    render(<Box bordered borderColor="field" dataTestId="chip" />);
    expect(screen.getByTestId('chip').style.borderTopWidth).toBe('1px');
  });

  it('draws opacity, and scale as React Native\'s transform about its origin', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ opacity: 0.4, scale: 0.5, transformOrigin: 'top left' }, theme))).toEqual({
      opacity: 0.4, transform: [{ scale: 0.5 }], transformOrigin: 'top left',
    });
    render(<Box opacity={0.4} scale={0.5} transformOrigin="center" dataTestId="shrunk" />);
    const { style } = screen.getByTestId('shrunk');
    expect([style.opacity, style.transform, style.transformOrigin]).toEqual(['0.4', 'scale(0.5)', 'center']);
  });

  it('draws the ring, the pointer and a thick edge as styles', () => {
    render(<Box outline={{ width: 2, color: 'text' }} cursor="pointer" bordered="left" borderWidth={4} overflowY="hidden" dataTestId="card" />);
    // react-native-web writes them inline; jsdom's computed style drops the overflow shorthand, so the element's own style is read.
    const { style } = screen.getByTestId('card');
    expect([style.outlineWidth, style.outlineStyle, style.outlineColor, style.outlineOffset]).toEqual(['2px', 'solid', 'rgba(0, 0, 0, 0.87)', '0px']);
    expect([style.cursor, style.borderLeftWidth, style.borderTopWidth, style.overflowX, style.overflowY]).toEqual(['pointer', '4px', '0px', 'hidden', 'hidden']);
  });
});

describe('Box (native): inverse ground, wide and side borders, alignSelf, auto margins (FUT-7083)', () => {
  // Its grid tests measure through react-native-web's ResizeObserver, so it stubs its own (run alone or in any order).
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('hands a role to React Native, which names the view by it (status, as an offline band)', () => {
    render(<Box role="status" aria-live="polite" dataTestId="band" />);
    const band = screen.getByTestId('band');
    expect([band.getAttribute('role'), band.getAttribute('aria-live')]).toEqual(['status', 'polite']);
    expect(screen.getByRole('status')).toBe(band);
  });

  it('paints the action grounds as the theme gives them', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ bg: 'selected' }, theme))).toEqual({ backgroundColor: theme.palette.action.selected });
    expect(nativeBoxLayout(resolveBoxLayout({ bg: 'hover' }, theme))).toEqual({ backgroundColor: theme.palette.action.hover });
  });

  it('paints the inverse ground in the body ink', () => {
    render(<Box bg="inverse" dataTestId="band" />);
    expect(screen.getByTestId('band').style.backgroundColor).toBe('rgba(0, 0, 0, 0.87)');
    expect(nativeBoxLayout(resolveBoxLayout({ bg: 'inverse' }, theme))).toEqual({ backgroundColor: theme.palette.text.primary });
  });

  it('draws an 8 px side stripe in a palette step, and a transparent edge that holds its width', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ bordered: 'left', borderWidth: 8, borderColor: 'info', borderStep: 'light' }, theme))).toMatchObject({
      borderWidth: 0, borderLeftWidth: 8, borderColor: statedMark(theme, theme.palette.info.light),
    });
    render(<Box bordered borderWidth={5} borderColor="transparent" dataTestId="row" />);
    const { style } = screen.getByTestId('row');
    // react-native-web writes `transparent` as the colour it is.
    expect([style.borderTopWidth, style.borderTopColor || style.borderColor]).toEqual(['5px', 'rgba(0, 0, 0, 0)']);
  });

  it('draws a grayscale box unchanged: no filter, and never faded', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ grayscale: true }, theme))).toEqual({});
    render(<Box grayscale bg="paper" dataTestId="offline" />);
    const { style } = screen.getByTestId('offline');
    expect([style.filter, style.opacity]).toEqual(['', '']);
  });

  it('aligns itself and pushes away with an auto margin, as React Native\'s own styles', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ alignSelf: 'end', mt: 'auto', mx: 2 }, theme))).toEqual({
      alignSelf: 'flex-end', marginTop: 'auto', marginLeft: 16, marginRight: 16,
    });
    render(<Box alignSelf="start" mt="auto" dataTestId="footer" />);
    const { style } = screen.getByTestId('footer');
    expect([style.alignSelf, style.marginTop]).toEqual(['flex-start', 'auto']);
  });

  // Round 1 B1: in a grid, an item's alignSelf and an auto block margin place it in its row, as CSS grid does.
  it('places a grid item by its own alignSelf or auto margin in its row, at the cell\'s full width', async () => {
    render(
      <Box columns={2} autoRows={{ min: 120, max: 'auto' }} align="center" dataTestId="grid">
        <Box alignSelf="center" dataTestId="mid" />
        <Box alignSelf="end" dataTestId="low" />
        <Box alignSelf="start" dataTestId="top" />
        <Box mt="auto" dataTestId="foot" />
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 600);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    expect(cellOf('mid')).toHaveStyle({ justifyContent: 'center', minHeight: '120px' });
    expect(cellOf('low')).toHaveStyle({ justifyContent: 'flex-end' });
    // The item's own start wins over the grid's center.
    expect(cellOf('top')).toHaveStyle({ justifyContent: 'flex-start' });
    for (const id of ['mid', 'low', 'top']) {
      // Not filled, and the full width of the cell (its alignSelf is the cell's, not the item's horizontal axis).
      expect(screen.getByTestId(id).style.flexGrow).toBe('');
      expect(screen.getByTestId(id).style.alignSelf).toBe('stretch');
    }
  });

  it('lets an auto top margin push a grid item down in a stretching grid, unfilled', async () => {
    render(
      <Box columns={2} autoRows={{ min: 120, max: 'auto' }} dataTestId="grid">
        <Box mt="auto" dataTestId="foot" />
        <Box dataTestId="card" />
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 600);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    expect(screen.getByTestId('foot').style.marginTop).toBe('auto');
    expect(screen.getByTestId('foot').style.flexGrow).toBe('');
    expect(screen.getByTestId('card').style.flexGrow).toBe('1');
  });

  // Round 2 B1: under a grid align, a taller sibling makes the row taller than the cell; the cell of an
  // item that places itself spans the row, so its justifyContent (or the item's auto margin) has room.
  async function tallRow(align: 'start' | 'center', item: React.ReactElement): Promise<void> {
    render(
      <Box columns={2} align={align} dataTestId="grid">
        <Box height={300} dataTestId="tall" />
        {item}
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 600);
    await waitFor(() => expect(screen.getByTestId('grid')).toHaveStyle({ flexDirection: 'row' }));
    // A sibling that places nothing keeps the grid's align.
    expect(cellOf('tall').style.alignSelf).toBe('');
  }

  it('puts an alignSelf end item at the bottom of a taller row under align start', async () => {
    await tallRow('start', <Box alignSelf="end" dataTestId="item" />);
    expect(cellOf('item')).toHaveStyle({ alignSelf: 'stretch', justifyContent: 'flex-end' });
  });

  it('lets an auto top margin reach the bottom of a taller row under align start', async () => {
    await tallRow('start', <Box mt="auto" dataTestId="item" />);
    expect(cellOf('item')).toHaveStyle({ alignSelf: 'stretch' });
    expect(screen.getByTestId('item').style.marginTop).toBe('auto');
  });

  it('puts an alignSelf start item at the top of a taller row under align center', async () => {
    await tallRow('center', <Box alignSelf="start" dataTestId="item" />);
    expect(cellOf('item')).toHaveStyle({ alignSelf: 'stretch', justifyContent: 'flex-start' });
  });
});

describe('Box (native): a width floor at the content (FUT-7256)', () => {
  it('drops min-content, which Yoga has no floor for, and keeps every other key', () => {
    const resolved = resolveBoxLayout({ minWidth: 'min-content', maxWidth: '100%', shrink: 1 }, theme);
    expect(resolved.minWidth).toBe('min-content');
    const native = nativeBoxLayout(resolved);
    expect(native).not.toHaveProperty('minWidth');
    expect(native).toMatchObject({ maxWidth: '100%', flexShrink: 1 });
  });

  it('draws the box as with no minWidth', () => {
    render(<Box minWidth="min-content" maxWidth="100%" dataTestId="label" />);
    const label = screen.getByTestId('label');
    expect(label.style.minWidth).not.toBe('min-content');
    expect(label).toHaveStyle({ maxWidth: '100%' });
  });

  it('keeps a numeric and a percentage floor', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ minWidth: 0 }, theme))).toEqual({ minWidth: 0 });
    expect(nativeBoxLayout(resolveBoxLayout({ minWidth: '50%' }, theme))).toEqual({ minWidth: '50%' });
  });
});
