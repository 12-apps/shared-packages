import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Path } from 'react-native-svg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { focusOn, layStage } from './__tests__/native-stage';
import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY, REGION_MAP_WITH_CONTEXT, REGION_MAP_WITH_EXCLUSIONS } from './RegionMap.fixtures';
import { RegionMap } from './RegionMap.native';
import { capOf, squareOf } from './RegionMap.size.native';
import type { RegionMapProps } from './RegionMap.types.native';
import { createUiTheme } from '../../../tokens/theme';

const { palette } = createUiTheme();
const [MINASCAIXA, JARDIM_LEBLON, VENDA_NOVA, CEU_AZUL] = ['3106200484', '3106200477', '3106200367', '3106200190'];

const map = (props: Partial<RegionMapProps> = {}): React.JSX.Element => (
  <RegionMap
    regions={REGION_MAP_WITH_EXCLUSIONS}
    center={REGION_MAP_CENTER}
    circles={[{ radiusMetres: 3000 }]}
    copy={REGION_MAP_COPY}
    dataTestId="map"
    {...props}
  />
);

const svg = (): SVGSVGElement => screen.getByTestId('map-canvas').querySelector('svg')!;
const viewBox = (): number[] => svg().getAttribute('viewBox')!.split(' ').map((side) => Math.round(Number(side)));
/** What is painted, bottom first, by the end of its test id. */
const painted = (): string[] =>
  [...svg().querySelectorAll('[data-testid]')].map((node) => (node as SVGElement).dataset.testid!.replace('map-', ''));

beforeEach(() => layStage());
afterEach(() => vi.restoreAllMocks());

describe('RegionMap (native): the drawing', () => {
  it('is one image with the name the host gives, and no stop for the keyboard', () => {
    render(map());
    const image = screen.getByRole('img', { name: REGION_MAP_COPY.mapLabel });
    expect(image).not.toHaveAttribute('tabindex');
  });

  it('answers to each spelling of the test id, and takes the style of its host', () => {
    render(map({ dataTestId: undefined, testID: 'native', style: { marginTop: 7 } }));
    expect(screen.getByTestId('native')).toHaveStyle({ marginTop: '7px' });
    expect(screen.getByTestId('native-canvas')).toBeInTheDocument();
    render(map({ dataTestId: undefined }));
    expect(screen.getByTestId('region-map')).toBeInTheDocument();
  });

  it('paints from the bottom up: areas, hatch, overlay, highlights, centre', () => {
    render(map({ overlay: () => <Path d="M0 0" />, highlightedIds: [VENDA_NOVA] }));
    const order = painted();
    const firsts = ['area-', 'excluded-', 'overlay', 'highlight-', 'center'].map((name) => order.findIndex((id) => id.startsWith(name)));
    expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
    expect(firsts[0]).toBe(0);
    expect(order.filter((id) => id.startsWith('area-'))).toHaveLength(REGION_MAP_AREAS.length);
    expect(order.filter((id) => id.startsWith('excluded-')).sort()).toEqual([`excluded-${JARDIM_LEBLON}`, `excluded-${MINASCAIXA}`].sort());
  });

  it('draws an area with its holes, and one outside in the ground colour', () => {
    render(map({ regions: REGION_MAP_WITH_CONTEXT }));
    const inside = screen.getByTestId(`map-area-${VENDA_NOVA}`);
    expect(inside).toHaveAttribute('fill-rule', 'evenodd');
    expect(inside).toHaveAttribute('vector-effect', 'non-scaling-stroke');
    expect(inside).toHaveAttribute('fill', palette.action.hover);
    expect(screen.getByTestId(`map-area-${CEU_AZUL}`)).toHaveAttribute('fill', palette.background.paper);
  });

  it('hatches an excluded area with the pattern of its own map', () => {
    render(
      <>
        {map()}
        {map({ dataTestId: 'other' })}
      </>,
    );
    const fills = ['map', 'other'].map((id) => screen.getByTestId(`${id}-excluded-${MINASCAIXA}`).getAttribute('fill'));
    const patterns = [...document.querySelectorAll('pattern')];
    expect(fills).toEqual(patterns.map(({ id }) => `url(#${id})`));
    expect(new Set(fills).size).toBe(2);
    // The pitch is a share of the view: 6720 m / 70, over a tile of 8.
    expect(patterns[0]).toHaveAttribute('patternTransform', expect.stringMatching(/^rotate\(45\) scale\(12(\.0+\d)?\)$/));
  });

  it('gives the overlay the view and the projection it is drawn with, under no finger', () => {
    const overlay = vi.fn(() => <Path d="M1 2" />);
    render(map({ overlay }));
    expect(overlay).toHaveBeenCalledWith({
      view: { minX: expect.closeTo(-3360), minY: expect.closeTo(-3360), spanX: expect.closeTo(6720), spanY: expect.closeTo(6720) },
      projection: expect.objectContaining({ project: expect.any(Function) }),
    });
    expect(screen.getByTestId('map-overlay').querySelector('path')).toHaveAttribute('d', 'M1 2');
    expect(svg().parentElement).toHaveStyle({ pointerEvents: 'none' });
  });

  it('dashes the circles and marks the centre when there is no pin', () => {
    render(map());
    const circle = svg().querySelector('circle')!;
    expect(circle).toHaveAttribute('r', '3000');
    expect(circle).toHaveAttribute('stroke', palette.info.main);
    expect(circle).toHaveAttribute('stroke-dasharray', '7 5');
    expect(screen.getByTestId('map-center')).toHaveAttribute('fill', palette.primary.main);
  });
});

describe('RegionMap (native): what is in view', () => {
  it('fits the circles, and the reach past them', () => {
    const { rerender } = render(map());
    expect(viewBox()).toEqual([-3360, -3360, 6720, 6720]);
    rerender(map({ reach: { radiusMetres: 5000 } }));
    expect(viewBox()[2]).toBe(11200);
  });

  it('shows the whole of a viewport that is not square, in the middle', () => {
    render(map({ viewport: { minX: 0, minY: 0, spanX: 2000, spanY: 1000 } }));
    expect(viewBox()).toEqual([0, -500, 2000, 2000]);
    expect(squareOf({ minX: 0, minY: 0, spanX: 1000, spanY: 3000 })).toEqual({ minX: -1000, minY: 0, spanX: 3000, spanY: 3000 });
  });

  it('caps the square at `maxHeight`', () => {
    render(map({ maxHeight: '20rem' }));
    expect(screen.getByTestId('map-canvas')).toHaveStyle({ maxWidth: '320px' });
  });

  it.each([
    ['300px', 300],
    ['20rem', 480],
    ['2em', 48],
    ['50vh', 400],
    ['50dvh', 400],
    ['25vw', 100],
    ['80%', '80%'],
    ['calc(100vh - 3rem)', undefined],
    ['none', undefined],
    [undefined, undefined],
  ])('reads a cap of %s', (length, cap) => {
    expect(capOf(length, { width: 400, height: 800, fontScale: 1.5 })).toBe(cap);
  });

  it('draws nothing with no centre and no areas, and the areas alone with no centre', () => {
    const { container, rerender } = render(map({ center: null, regions: [], circles: [] }));
    expect(container).toBeEmptyDOMElement();
    rerender(map({ center: null, circles: [] }));
    expect(painted()).toContain(`area-${VENDA_NOVA}`);
    expect(screen.queryAllByTestId('map-center')).toHaveLength(0);
    expect(screen.getByTestId('map-legend')).toHaveTextContent(REGION_MAP_COPY.legendExcluded);
    expect(screen.getByTestId('map-legend')).not.toHaveTextContent(REGION_MAP_COPY.legendCenter);
  });

  it('keeps the list of areas that have no outline and no centre', () => {
    render(map({ center: null, circles: [], regions: [{ id: 'a', name: 'Sem contorno', rings: [] }], listMode: 'shown' }));
    expect(screen.queryAllByTestId('map-canvas')).toHaveLength(0);
    expect(screen.getByTestId('map-row-a')).toHaveTextContent('Sem contorno');
  });

  it.each([
    ['a single point', { latitude: 0, longitude: 0 }],
    ['a pole', { latitude: 90, longitude: 0 }],
    ['the 180 meridian', { latitude: 0, longitude: 180 }],
  ])('draws at %s', (_, center) => {
    const { latitude, longitude } = center;
    render(map({ center, regions: [{ id: 'a', name: 'Ponto', excluded: true, rings: [[[latitude, longitude]]] }] }));
    expect(screen.getByTestId('map-canvas')).toBeInTheDocument();
    expect(viewBox().every(Number.isFinite)).toBe(true);
  });
});

describe('RegionMap (native): the legend', () => {
  it('names the hatch, the outermost circle and the centre', () => {
    render(map({ circles: [{ radiusMetres: 1000 }, { radiusMetres: 3000 }] }));
    const legend = screen.getByTestId('map-legend');
    expect(legend).toHaveTextContent([REGION_MAP_COPY.legendExcluded, REGION_MAP_COPY.legendCircle(3000), REGION_MAP_COPY.legendCenter].join(''));
  });

  it('leaves out the circle when none is drawn', () => {
    render(map({ circles: [] }));
    expect(screen.getByTestId('map-legend')).toHaveTextContent([REGION_MAP_COPY.legendExcluded, REGION_MAP_COPY.legendCenter].join(''));
  });
});

describe('RegionMap (native): the list', () => {
  const names = (): (string | null)[] =>
    within(screen.getByTestId('map-list'))
      .getAllByTestId(/^map-row-/)
      .map((row) => row.textContent);

  it('opens from one button that says how many areas it holds', () => {
    render(map({ regions: REGION_MAP_WITH_CONTEXT, onToggle: vi.fn() }));
    const toggle = screen.getByRole('button', { name: REGION_MAP_COPY.showList(7) });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent(REGION_MAP_COPY.hideList);
    expect(screen.getByRole('group', { name: REGION_MAP_COPY.listLabel })).toHaveAttribute('id', toggle.getAttribute('aria-controls')!);
    fireEvent.click(toggle);
    expect(screen.queryAllByTestId('map-list')).toHaveLength(0);
  });

  it('is there from the start when shown, headed, in the order asked for', () => {
    const regions = ['Beta', 'Alfa'].map((name) => ({ id: name, name, rings: [] }));
    const { rerender } = render(map({ regions, listMode: 'shown' }));
    expect(screen.queryAllByTestId('map-list-toggle')).toHaveLength(0);
    expect(screen.getByText(REGION_MAP_COPY.listLabel)).toBeInTheDocument();
    expect(names()).toEqual(['Beta', 'Alfa']);
    rerender(map({ regions, listMode: 'shown', listSort: 'name' }));
    expect(names()).toEqual(['Alfa', 'Beta']);
    rerender(map({ regions, listMode: 'none' }));
    expect(screen.queryAllByTestId('map-list')).toHaveLength(0);
  });

  it('says an area is excluded or outside, and shows its detail', () => {
    const regions = [
      { id: 'x', name: 'Fora', rings: [], excluded: true, detail: '2 km' },
      { id: 'o', name: 'Longe', rings: [], outside: true, listed: true },
    ];
    render(map({ regions, listMode: 'shown', onToggle: vi.fn() }));
    const { excluded, outside } = REGION_MAP_COPY.rowState;
    expect(names()).toEqual([`Fora2 km${excluded}`, `Longe${outside}`]);
    const [pressed, open] = [screen.getByTestId('map-row-x'), screen.getByTestId('map-row-o')];
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    expect(pressed).toHaveAttribute('aria-selected', 'true');
    expect(within(pressed).getByTestId('icon-Check')).toBeInTheDocument();
    expect(open).toHaveAttribute('aria-pressed', 'false');
    expect(within(open).queryAllByTestId('icon-Check')).toHaveLength(0);
    expect(screen.getByText('Longe')).toHaveStyle({ color: palette.text.secondary });
  });

  it('keeps a long row on one line: the name and the detail give way, never the tick', () => {
    const long = { id: 'x', name: 'Conjunto Habitacional Professora Maria', rings: [], excluded: true, detail: '1.240 pedidos nos últimos dias' };
    render(map({ regions: [long], listMode: 'shown' }));
    for (const text of [long.name, long.detail]) {
      expect(screen.getByText(text)).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis', flexShrink: '1' });
    }
    expect(screen.getByTestId('map-row-x').querySelector('svg')!.closest('div[style*="flex-shrink"], svg')).toHaveStyle({ flexShrink: '0' });
  });

  it('reports a press and draws what its host answers, on the row and on the map', () => {
    const onToggle = vi.fn();
    const { rerender } = render(map({ regions: REGION_MAP_AREAS, listMode: 'shown', onToggle }));
    fireEvent.click(screen.getByTestId(`map-row-${MINASCAIXA}`));
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(MINASCAIXA);
    // A host that refuses changes nothing here.
    expect(screen.getByTestId(`map-row-${MINASCAIXA}`)).toHaveAttribute('aria-pressed', 'false');
    rerender(map({ listMode: 'shown', onToggle }));
    expect(screen.getByTestId(`map-row-${MINASCAIXA}`)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId(`map-excluded-${MINASCAIXA}`)).toBeInTheDocument();
  });

  it('gives a finger 44 dp a row, and no two targets the same ground', () => {
    render(map({ listMode: 'shown', onToggle: vi.fn() }));
    const row = screen.getByTestId(`map-row-${MINASCAIXA}`);
    expect(row).toHaveStyle({ paddingTop: '6px', paddingBottom: '6px' });
    expect(row.parentElement).toHaveStyle({ rowGap: '0px', marginTop: '-6px' });
  });

  it.each([
    ['a press on a row', 1, () => undefined, 6.625 + 6],
    ['larger text', 1.2, () => undefined, 4.35 + 2.8],
    ['text so large that nothing is short of 44 dp', 2, () => undefined, 0],
    ['no press on a row', 1, undefined, 6.625],
  ])('keeps the open list clear of the button that closes it, with %s', (_, fontScale, onToggle, reach) => {
    vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 800, scale: 1, fontScale });
    render(map({ onToggle }));
    const toggle = screen.getByTestId('map-list-toggle');
    fireEvent.click(toggle);
    const list = screen.getByTestId('map-list');
    const px = (node: Element, side: 'marginTop' | 'marginBottom' | 'paddingTop'): number => parseFloat(getComputedStyle(node)[side]);
    expect(2 * px(toggle, 'paddingTop') + 8 + 22.75 * fontScale).toBeGreaterThanOrEqual(44);
    // The button reaches down and the first row up: the space between the two holds both.
    expect(-px(toggle, 'marginBottom') - px(list.firstElementChild!, 'marginTop')).toBeCloseTo(reach);
    // The web's 8 where that is enough.
    expect(px(list, 'marginTop')).toBeCloseTo(Math.max(8, reach));
  });

  it('shows where the keyboard is, on the button and on a row', async () => {
    render(map({ onToggle: vi.fn() }));
    const toggle = screen.getByTestId('map-list-toggle');
    fireEvent.click(toggle);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    for (const stop of [toggle, screen.getByTestId(`map-row-${MINASCAIXA}`)]) {
      const drawn = stop.firstElementChild as HTMLElement;
      expect(drawn.style.outlineWidth).toBe('');
      await focusOn(stop);
      expect(drawn).toHaveStyle({ outlineWidth: '2px', outlineStyle: 'solid' });
      // One ring: a browser paints an `auto` outline of its own whatever the width.
      expect(stop).toHaveStyle({ outlineWidth: '0px', outlineStyle: 'solid' });
    }
  });

  it('is plain text on a map that is read-only', () => {
    render(map({ listMode: 'shown' }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId(`map-row-${MINASCAIXA}`)).toHaveTextContent('Minascaixa');
    expect(screen.getByTestId(`map-row-${MINASCAIXA}`)).not.toHaveAttribute('aria-pressed');
  });
});
