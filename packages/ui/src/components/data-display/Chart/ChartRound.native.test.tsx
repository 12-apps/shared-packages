import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { inkOfChart } from './chart-look.native';
import { Chart } from './Chart.native';
import type { ChartProps } from './Chart.props.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { spelled } from '../../../tokens/__tests__/painted';
import { createUiTheme } from '../../../tokens/theme';

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Gives elements their sizes in one go, as a device's layout pass does: react-native-web reads the boxes a tick later. */
async function layOutAll(sizes: ReadonlyArray<readonly [element: Element, width: number, height: number]>): Promise<void> {
  const reads = sizes.map(([element, width, height]) => {
    const readWidth = vi.fn(() => width);
    Object.defineProperty(element, 'offsetWidth', { configurable: true, get: readWidth });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
    return readWidth;
  });
  // Inside one `act`, so what the size draws has its listeners before the test goes on.
  await act(async () => {
    layout.notify?.(sizes.map(([target]) => ({ target }) as unknown as ResizeObserverEntry), {} as ResizeObserver);
    await vi.waitFor(() => reads.forEach((readWidth) => expect(readWidth).toHaveBeenCalled()));
  });
}
const layOut = (element: Element, width: number, height: number): Promise<void> => layOutAll([[element, width, height]]);

/** A quarter, a half and a quarter: their middles are at 45°, 180° and 315°. */
const shares = (): ChartProps['data'] => [
  { name: 'Pix', value: 1 },
  { name: 'Cartão', value: 2 },
  { name: 'Dinheiro', value: 1 },
];

const months = (): ChartProps['data'] => [
  { name: 'Jan', sales: 4000, cost: 2400 },
  { name: 'Fev', sales: null, cost: null },
  { name: 'Mar', sales: 2000, cost: 9800 },
  { name: 'Abr', sales: 3000, cost: 1000 },
];

/** The theme's quiet words, which the lines of a chart's axes are drawn in. */
const QUIET = createUiTheme().palette.text.secondary;
const PALETTE = ['#111111', '#222222', '#333333'];

const chartOf = (props: Partial<ChartProps>, mode: 'light' | 'dark' = 'light') => (
  <UiProvider theme={{ mode }}>
    <Chart data={props.type === 'pie' ? shares() : months()} colors={PALETTE} animate={false} testID="c" {...props} />
  </UiProvider>
);

/** Draws a chart in a box 326 by 400, the plot of a card 390 wide. */
async function draw(props: Partial<ChartProps>, size: [number, number] = [326, 400], mode?: 'light' | 'dark') {
  const view = render(chartOf(props, mode));
  await layOut(screen.getByTestId('c-container'), ...size);
  return view;
}

const plot = (): HTMLElement => screen.getByTestId('c-plot');
const attributes = (match: string, name: string): Array<string | null> =>
  [...plot().querySelectorAll(`path${match}`)].map((mark) => mark.getAttribute(name));
/** A text of the plot, by its words. */
const label = (text: string): HTMLElement => {
  const node = [...plot().querySelectorAll<HTMLElement>('div')].find((one) => one.textContent === text && one.children.length === 0);
  if (!node) throw new Error(`no text "${text}" in the plot`);
  return node;
};
const px = (value: string): number => Number.parseFloat(value);
/** Colours as the page writes them. */
function asDrawn(style: ReactNative.ViewStyle): CSSStyleDeclaration {
  const { container } = render(<ReactNative.View style={style} />);
  return getComputedStyle(container.firstElementChild as Element);
}
/** The reader's own text size, as the system reports it. */
const readAt = (fontScale: number) => vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 800, scale: 1, fontScale });

/** Presses a point of the chart's box. */
function press(x: number, y: number): void {
  const target = screen.getByTestId('c-press');
  const at = { clientX: x - px(target.style.left), clientY: y - px(target.style.top) };
  fireEvent.mouseDown(target, { ...at, buttons: 1 });
  fireEvent.mouseUp(target, at);
  fireEvent.click(target, at);
}

/** The page's own computed weight is always `normal` in this DOM, so it is read where it is written. */
const weightOf = (text: Element): number => Number((text as HTMLElement).style.fontWeight) || 400;

/** A text's width as if it were written at 16 px; `size` is the one it has. */
type WidthOf = (text: string, weight: number, size: number) => number;

/** The share of its own size a text is drawn at. */
const shareOf = (text: Element): number => Number(/scale\(([\d.]+)\)/.exec((text as HTMLElement).style.transform)?.[1] ?? 1);
/** The size a text is seen at, in px. */
const sizeOf = (text: Element): number => px((text as HTMLElement).style.fontSize) * shareOf(text);

/** How wide a text is as laid out, at the size and in the weight it is written in. */
function widthAs(widthOf: WidthOf, text: Element): number {
  const size = px((text as HTMLElement).style.fontSize);
  return (widthOf(text.textContent ?? '', weightOf(text), size) * size) / 16;
}

/** Draws every text the chart asks the width of, until it asks for no other, and the legend. */
async function drawTextsAs(widthOf: WidthOf, legendHeight = 30): Promise<void> {
  const drawn = new Set<Element>();
  const next = (): Element | undefined => [...(plot().nextElementSibling?.children ?? [])].find((text) => !drawn.has(text));
  const drawAll = async (): Promise<void> => {
    for (let text = next(); text; text = next()) {
      drawn.add(text);
      await layOut(text, widthAs(widthOf, text), 24);
    }
  };
  await drawAll();
  const legend = screen.queryByTestId('c-legend')?.parentElement;
  if (legend) await layOut(legend, 300, legendHeight);
  await drawAll();
}
/** One layout pass: the texts asked for now, and the legend. What they make the chart ask for next is not drawn. */
async function passOnce(widthOf: WidthOf): Promise<void> {
  const legend = screen.getByTestId('c-legend').parentElement as Element;
  await layOutAll([...[...(plot().nextElementSibling?.children ?? [])].map((text) => [text, widthAs(widthOf, text), 24] as const), [legend, 300, 30]]);
}
/** The same with each character `per` wide, and a tenth wider in bold. */
const drawTexts = (per = 8): Promise<void> => drawTextsAs((text, weight) => text.length * per * (weight >= 700 ? 1.1 : 1));
const seen = (): boolean => getComputedStyle(plot()).opacity !== '0';

const tooltip = (): HTMLElement | null => screen.queryByTestId('c-tooltip');
/** Its left and top, in the chart's box. */
const tooltipAt = (): number[] => (/translateX\((-?[\d.]+)px\) translateY\((-?[\d.]+)px\)/.exec(tooltip()?.style.transform ?? '') ?? []).slice(1).map(Number);

const MIDDLE = 163;
/** The middle of a circle with the one-row legend under it. */
const PIE_Y = 186;

describe('Chart (native): pie, radar, scatter and the tooltip', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([['pie'], ['radar'], ['scatter']] as const)('a %s has no legend with showLegend={false}', async (type) => {
    await draw({ type, showLegend: false });
    expect(screen.queryAllByTestId('c-legend')).toHaveLength(0);
    expect(screen.getAllByTestId('c-plot')).toHaveLength(1);
  });

  describe('a pie', () => {
    it('gives each row a slice of its colour, with a white edge, and a line of the legend', async () => {
      await draw({ type: 'pie' });
      expect(attributes('', 'fill')).toEqual(PALETTE);
      expect(attributes('', 'stroke')).toEqual(['#fff', '#fff', '#fff']);
      expect([...screen.getByTestId('c-legend').children].map((entry) => entry.textContent)).toEqual(['Cartão', 'Dinheiro', 'Pix']);
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Pix 1; Cartão 2; Dinheiro 1');
    });

    it('takes its colours round again after the last', async () => {
      await draw({ type: 'pie', data: [...shares(), { name: 'Vale', value: 1 }] });
      expect(attributes('', 'fill')).toEqual([...PALETTE, '#111111']);
    });

    it('reads its category and its value from the keys it is given', async () => {
      await draw({ type: 'pie', data: [{ forma: 'Pix', total: 7 }], xAxisKey: 'forma', series: [{ dataKey: 'total' }] });
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Pix 7');
      expect(screen.getByTestId('c-legend').textContent).toBe('Pix');
    });

    it('writes each value outside its slice when told to, in the caller’s format and the slice’s colour', async () => {
      const { rerender } = await draw({ type: 'pie' });
      expect(plot().textContent).toBe('');
      rerender(chartOf({ type: 'pie', showValues: true, valueFormatter: (value) => `${value * 25}%` }));
      expect(plot().textContent).toBe('25%50%25%');
      expect(label('50%').style.color).toBe('rgb(34, 34, 34)');
      expect(attributes('[fill="none"]', 'stroke')).toEqual(PALETTE);
      // Its text ends at the left end of the line of the half that faces left.
      expect(px(label('50%').style.left) + px(label('50%').style.width)).toBeLessThan(MIDDLE - 66);
    });

    it('makes its circle smaller for a wide value, and leaves out one no circle has room for, with its line', async () => {
      const valueFormatter = (value: number): string => (value === 2 ? 'R$ 2.000.000.000,00' : `${value} un`);
      const { rerender } = await draw({ type: 'pie', showValues: true });
      const radius = (): number => Number(/A([\d.]+)/.exec(attributes('', 'd')[0] ?? '')?.[1]);
      const lines = (): number => attributes('', 'd').filter((d) => /^M[^MAZ]*L[^LAZ]*$/.test(d ?? '')).length;
      const full = radius();
      expect(lines()).toBe(3);
      rerender(chartOf({ type: 'pie', showValues: true, valueFormatter: (value) => `R$ ${value},00` }));
      expect(plot().textContent).toBe('R$ 1,00R$ 2,00R$ 1,00');
      expect(radius()).toBeLessThan(full);
      rerender(chartOf({ type: 'pie', showValues: true, valueFormatter }));
      expect(radius()).toBeGreaterThanOrEqual(full);
      expect(plot().textContent).toBe('1 un1 un');
      expect(lines()).toBe(2);
      expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Cartão R$ 2.000.000.000,00');
      rerender(chartOf({ type: 'pie', showValues: true, valueFormatter: (value) => (value === 1 ? 'R$ 1.000.000.000,00' : `${value} un`) }));
      expect(plot().textContent).toBe('2 un');
    });

    it('shows its centre’s words in the hole and says them first, and has none without a hole', async () => {
      const centerLabel = { label: 'Total', value: 4 };
      const { rerender } = await draw({ type: 'pie', innerRadius: 60, centerLabel });
      const centre = screen.getByTestId('c-centre');
      expect([...centre.children].map((line) => line.textContent)).toEqual(['Total', '4']);
      expect(getComputedStyle(centre).pointerEvents).toBe('none');
      expect(px(centre.style.left) + px(centre.style.width) / 2).toBe(MIDDLE);
      expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^Total 4; Pix 1/);
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: 'Hoje' }));
      expect(screen.getByTestId('c-centre').textContent).toBe('Hoje');
      rerender(chartOf({ type: 'pie', centerLabel }));
      expect(screen.queryAllByTestId('c-centre')).toHaveLength(0);
      expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^Pix 1/);
    });

    it.each([
      ['a value alone', { value: 'R$ 40' }, ['R$ 40'], 'R$ 40'],
      ['a value of 0 alone', { value: 0 }, ['0'], '0'],
      ['a label alone', { label: 'Total' }, ['Total'], 'Total'],
      ['a value and an empty label', { label: '', value: 40 }, ['40'], '40'],
      ['a label and an empty value', { label: 'Total', value: '' }, ['Total'], 'Total'],
      ['a label and a value of 0', { label: 'Total', value: 0 }, ['Total', '0'], 'Total 0'],
      ['neither half', {}, [], ''],
      ['two empty halves', { label: '', value: '' }, [], ''],
    ])('shows and says what its centre has, and nothing for the rest: %s', async (_, centerLabel, lines, said) => {
      const { rerender } = await draw({ type: 'pie', innerRadius: 60 });
      const slices = plot().getAttribute('aria-label');
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel }));
      expect([...(screen.queryByTestId('c-centre')?.children ?? [])].map((line) => line.textContent)).toEqual(lines);
      expect(screen.queryAllByTestId('c-centre')).toHaveLength(lines.length > 0 ? 1 : 0);
      expect(plot().getAttribute('aria-label')).toBe(said ? `${said}; ${slices}` : slices);
      expect(plot().querySelectorAll('path').length).toBeGreaterThan(0);
    });

    it.each([
      ['null', 'null', [], ''],
      ['a null label', '{"label":null,"value":40}', ['40'], '40'],
      ['a null value', '{"label":"Total","value":null}', ['Total'], 'Total'],
      ['two null halves', '{"label":null,"value":null}', [], ''],
    ])('reads a null of untyped data as nothing in its centre: %s', async (_, json, lines, said) => {
      await draw({ type: 'pie', innerRadius: 60, centerLabel: JSON.parse(json) as ChartProps['centerLabel'] });
      expect([...(screen.queryByTestId('c-centre')?.children ?? [])].map((line) => line.textContent)).toEqual(lines);
      expect(plot().getAttribute('aria-label')).toMatch(said ? new RegExp(`^${said}; Pix 1`) : /^Pix 1/);
      expect(plot().querySelectorAll('path').length).toBeGreaterThan(0);
    });

    it('writes each half alone as it writes it in the pair', async () => {
      const looks = (): string[][] =>
        [...screen.getByTestId('c-centre').children].map((line) => {
          const { fontSize, fontWeight, color } = getComputedStyle(line);
          return [fontSize, fontWeight, color];
        });
      const { rerender } = await draw({ type: 'pie', innerRadius: 60, centerLabel: { label: 'Total', value: '40' } });
      const [label, value] = looks();
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: { label: 'Total' } }));
      expect(looks()).toEqual([label]);
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: { value: '40' } }));
      expect(looks()).toEqual([value]);
    });

    it('writes a long centre smaller, never under half of its size', async () => {
      const size = (value: string): number => sizeOf(within(screen.getByTestId('c-centre')).getByText(value));
      const { rerender } = await draw({ type: 'pie', innerRadius: 60, centerLabel: { label: 'Total', value: '12' } });
      expect(size('12')).toBe(24);
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: { label: 'Total', value: 'R$ 12.345' } }));
      expect(size('R$ 12.345')).toBeLessThan(24);
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: { label: 'Total', value: 'R$ 12.345.678.901.234,00' } }));
      expect(size('R$ 12.345.678.901.234,00')).toBe(12);
    });

    /** Each line of the centre, with its size in px. */
    const centre = (): Array<[string | null, number]> =>
      [...(screen.queryByTestId('c-centre')?.children ?? [])].map((line) => [line.textContent, Number(sizeOf(line).toFixed(2))]);
    const total = (value: string) => ({ label: 'Total', value });

    it.each([
      ['a value a little wider than the hole', total('R$ 8.160'), 1, [['Total', 14], ['R$ 8.160', 22.95]]],
      ['a short value', total('12'), 1, [['Total', 14], ['12', 24]]],
      ['a value too long at any size', total('R$ 12.345.678.901.234,00'), 1, [['Total', 14], ['R$ 12.345.678.901.234,00', 12]]],
      ['one line', 'Fechamento', 1, [['Fechamento', 16]]],
      ['a larger text of the reader’s', total('R$ 8.160'), 2, [['Total', 14], ['R$ 8.160', 23.07]]],
    ] as const)('is first seen with its centre at its measured size, and a press leaves it there: %s', async (_, centerLabel, fontScale, lines) => {
      readAt(fontScale);
      await draw({ type: 'pie', innerRadius: 60, centerLabel }, [326 * fontScale, 400 * fontScale]);
      expect(seen()).toBe(false);
      await drawTexts(8 * fontScale);
      await waitFor(() => expect(seen()).toBe(true));
      expect(centre()).toEqual(lines);
      press((MIDDLE - 80) * fontScale, PIE_Y * fontScale);
      expect(tooltip()).not.toBeNull();
      expect(centre()).toEqual(lines);
    });

    it('never shows a centre at a size that then changes, when the host adds it, changes it or turns the values on', async () => {
      const ring = { type: 'pie', innerRadius: 60 } as const;
      const { rerender } = await draw(ring);
      await drawTexts();
      rerender(chartOf({ ...ring, centerLabel: total('R$ 8.160') }));
      expect(centre()).toEqual([]);
      await drawTexts();
      expect(centre()).toEqual([['Total', 14], ['R$ 8.160', 22.95]]);
      rerender(chartOf({ ...ring, centerLabel: total('R$ 12.345') }));
      expect(centre()).toEqual([['Total', 14], ['R$ 8.160', 22.95]]);
      await drawTexts();
      expect(centre()).toEqual([['Total', 14], ['R$ 12.345', 20.4]]);
      rerender(chartOf({ ...ring, centerLabel: total('R$ 12.345'), showValues: true }));
      expect(centre()).toEqual([['Total', 14], ['R$ 12.345', 20.4]]);
      await drawTexts();
      expect(plot().textContent).toContain('121');
      expect(centre()).toEqual([['Total', 14], ['R$ 12.345', 20.4]]);
    });

    /** Each line of the centre: the width its words take as they are drawn, and the width it has, never over the hole's. */
    const roomOfCentre = (widthOf: WidthOf): Array<{ needed: number; has: number }> =>
      [...screen.getByTestId('c-centre').children].map((line) => ({
        needed: widthAs(widthOf, line) * shareOf(line),
        has: Math.min(px((line as HTMLElement).style.width || '9999') * shareOf(line), px(screen.getByTestId('c-centre').style.width)),
      }));

    it.each([
      ['a value', total('R$ 8.160')],
      ['one line', 'Fechamento 12'],
      ['a long label', { label: 'Total recebido', value: 12 }],
    ] as const)('fits its centre in the hole where bold is much wider than the rest of the type: %s', async (_, centerLabel) => {
      const wideBold = (text: string, weight: number): number => text.length * 8 * (weight > 400 ? 1.4 : 1);
      await draw({ type: 'pie', innerRadius: 60, centerLabel });
      await drawTextsAs(wideBold);
      await waitFor(() => expect(seen()).toBe(true));
      for (const { needed, has } of roomOfCentre(wideBold)) expect(needed).toBeLessThan(has);
    });

    it.each([1, 1.3])('fits its centre in the hole where each letter is drawn a whole number of px wide, at a font scale of %s', async (fontScale) => {
      readAt(fontScale);
      // Not one width to multiply by the size: 9 px at 16, and 11 at 19.
      const whole: WidthOf = (text, _, size) => (text.length * Math.round(size * 0.58) * 16 * fontScale) / size;
      for (const value of ['R$ 8.160', 'R$ 12.345', 'R$ 123.456', 'R$ 1.234.567']) {
        cleanup();
        await draw({ type: 'pie', innerRadius: 60, centerLabel: total(value) }, [326 * fontScale, 400 * fontScale]);
        await drawTextsAs(whole);
        await waitFor(() => expect(seen()).toBe(true));
        for (const { needed, has } of roomOfCentre(whole)) expect(needed, value).toBeLessThan(has);
      }
    });

    it('finds the centre’s size in one layout pass, each of its words measured once', async () => {
      await draw({ type: 'pie', innerRadius: 70, centerLabel: total('R$ 1.656,40') }, [256, 400]);
      const asked = (): Array<string | null> => [...(plot().nextElementSibling?.children ?? [])].map((text) => text.textContent);
      expect(asked()).toEqual(['Total', 'R$ 1.656,40']);
      await passOnce((text) => text.length * 7.9);
      expect(asked()).toEqual(['Total', 'R$ 1.656,40']);
      expect(seen()).toBe(true);
      for (const { needed, has } of roomOfCentre((text) => text.length * 7.9)) expect(needed).toBeLessThan(has);
    });

    it('gives a smaller line the room it is seen in, up and down too, at a font scale of 1.3', async () => {
      readAt(1.3);
      await draw({ type: 'pie', innerRadius: 60, centerLabel: total('R$ 1.656,40') }, [424, 520]);
      await drawTexts(8 * 1.3);
      const [label, value] = [...screen.getByTestId('c-centre').children] as [HTMLElement, HTMLElement];
      expect([shareOf(label), label.style.width]).toEqual([1, '']);
      expect(shareOf(value)).toBeLessThan(1);
      const { style } = value;
      // A one-line text is held to its parent's width in a browser, where its words would be cut.
      expect(getComputedStyle(value).maxWidth).toBe(style.width);
      expect(px(style.width) * shareOf(value)).toBeCloseTo(px(screen.getByTestId('c-centre').style.width), 3);
      expect(px(style.width) + 2 * px(style.marginLeft)).toBeCloseTo(px(screen.getByTestId('c-centre').style.width), 3);
      // The device makes the line height 1.3 times what is written.
      const height = px(style.lineHeight) * 1.3;
      expect(height + 2 * px(style.marginTop)).toBeCloseTo(height * shareOf(value), 3);
    });

    describe('with a total too wide for its hole, that changes again before the last one is measured', () => {
      const widthOf: WidthOf = (text, weight) => text.length * 8 * (weight >= 700 ? 1.1 : 1);
      const counting = (step: number) => chartOf({ type: 'pie', innerRadius: 60, centerLabel: total(`R$ ${1000 + step * 7},00`) });
      const shown = (): string | null | undefined => screen.getByTestId('c-centre').lastElementChild?.textContent;
      /** The total moves on twice, and has one layout pass, before it moves on again. */
      const countUp = async (rerender: (ui: React.ReactElement) => void): Promise<void> => {
        for (const step of [2, 4, 6, 8]) {
          rerender(counting(step - 1));
          rerender(counting(step));
          await passOnce(widthOf);
          expect(seen(), `step ${step}`).toBe(true);
          expect(shown()).toBe(`R$ ${1000 + step * 7},00`);
          for (const { needed, has } of roomOfCentre(widthOf)) expect(needed).toBeLessThan(has);
        }
      };

      it('is seen from the first layout pass, and keeps up', async () => {
        const { rerender } = render(counting(0));
        await layOut(screen.getByTestId('c-container'), 326, 400);
        expect(seen()).toBe(false);
        await countUp(rerender);
      });

      it('keeps up when it is already on screen, and is never unseen', async () => {
        const { rerender } = await draw({ type: 'pie', innerRadius: 60, centerLabel: total('R$ 9') });
        await drawTexts();
        await waitFor(() => expect(seen()).toBe(true));
        rerender(counting(0));
        expect([seen(), shown()]).toEqual([true, 'R$ 9']);
        await countUp(rerender);
      });

      it('follows a box whose width changes while it is measured, and after, with nothing more to measure', async () => {
        render(counting(0));
        const widths = [326, 200, 240, 326];
        const box = screen.getByTestId('c-container');
        const holes: number[] = [];
        for (const [step, width] of widths.entries()) {
          await layOut(box, width, 400);
          if (step === 1) await passOnce(widthOf);
          expect(seen(), `at ${width}`).toBe(step > 0);
          for (const { needed, has } of roomOfCentre(widthOf)) if (step > 0) expect(needed).toBeLessThan(has);
          holes.push(px(screen.getByTestId('c-centre').style.width));
        }
        expect(holes[1]).toBeLessThan(holes[2] ?? 0);
        expect(holes[2]).toBeLessThan(holes[3] ?? 0);
      });
    });

    describe('with a centre its slices’ values leave no room for', () => {
      /** Liberation Sans at 16 px, read in a browser: its figures are as wide in bold. */
      const WIDTHS: Record<string, number> = { 'R$ 1250,50': 82.734, 'R$ 310,00': 73.844, 'R$ 95,90': 64.938, Total: 33.797, 'R$ 1.656,40': 87.188 };
      const widthOf = (text: string): number => WIDTHS[text] ?? text.length * 8;
      const payments = (): ChartProps['data'] => [
        { name: 'Cartão', value: 1250.5 },
        { name: 'Dinheiro', value: 310 },
        { name: 'Vale', value: 95.9 },
      ];
      const reais = (value: number): string => `R$ ${value.toFixed(2).replace('.', ',')}`;
      const donut = { type: 'pie', data: payments(), innerRadius: 70, showValues: true, valueFormatter: reais } as const;
      const radius = (): number => Number(/A([\d.]+)/.exec(attributes('[fill-rule]', 'd')[0] ?? '')?.[1]);
      /** The values written beside the circle. */
      const written = (): string[] => [...plot().querySelectorAll('div')].filter((one) => one.children.length === 0 && !one.closest('[data-testid="c-centre"]')).map((one) => one.textContent ?? '').filter((text) => text !== '');
      const drawDonut = async (props: Partial<ChartProps>): Promise<void> => {
        cleanup();
        await draw({ ...donut, ...props }, [256, 400]);
        await drawTextsAs(widthOf, 64);
        await waitFor(() => expect(seen()).toBe(true));
      };

      it('leaves out the value in the way, so the total is whole, and still says that value everywhere else', async () => {
        await drawDonut({});
        expect(written()).toEqual(['R$ 310,00']);
        await drawDonut({ centerLabel: total('R$ 1.656,40') });
        expect(written()).toEqual([]);
        for (const { needed, has } of roomOfCentre(widthOf)) expect(needed).toBeLessThan(has);
        expect(screen.getByTestId('c-legend').textContent).toContain('Dinheiro');
        expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Dinheiro R$ 310,00');
        const target = screen.getByTestId('c-press');
        // The middle of the second slice, 303° round.
        const middle = (radius() * (1 + 70 / (400 / 3))) / 2;
        press(128 + middle * Math.cos((303 * Math.PI) / 180), px(target.style.top) + px(target.style.height) / 2 - middle * Math.sin((303 * Math.PI) / 180));
        expect(tooltip()?.textContent).toContain('DinheiroR$ 310,00');
      });

      it('is whole for a reader with larger text, where the circle has room for it', async () => {
        readAt(1.3);
        cleanup();
        await draw({ ...donut, centerLabel: total('R$ 1.656,40') }, [256, 520]);
        const larger = (text: string): number => widthOf(text) * 1.3;
        await drawTextsAs(larger, 83);
        await waitFor(() => expect(seen()).toBe(true));
        for (const { needed, has } of roomOfCentre(larger)) expect(needed).toBeLessThan(has);
      });

      it('takes a value away for a total that grows only once the new total is measured', async () => {
        cleanup();
        const { rerender } = await draw({ ...donut, centerLabel: total('R$ 9') }, [256, 400]);
        await drawTextsAs(widthOf, 64);
        await waitFor(() => expect(seen()).toBe(true));
        const before = plot().innerHTML;
        expect(written()).toEqual(['R$ 310,00']);
        rerender(chartOf({ ...donut, centerLabel: total('R$ 1.656,40') }));
        expect(plot().innerHTML).toBe(before);
        await drawTextsAs(widthOf, 64);
        expect(written()).toEqual([]);
        for (const { needed, has } of roomOfCentre(widthOf)) expect(needed).toBeLessThan(has);
      });

      it('keeps the value beside the circle where the total just fits at half of its size', async () => {
        await drawDonut({ innerRadius: 74, centerLabel: total('R$ 1.656,40') });
        expect(written()).toEqual(['R$ 310,00']);
        for (const { needed, has } of roomOfCentre(widthOf)) expect(needed).toBeLessThan(has);
      });

      it('leaves out no more values than the centre needs', async () => {
        const valueFormatter = (value: number): string => (value === 95.9 ? '6%' : reais(value));
        await drawDonut({ valueFormatter });
        expect(written()).toEqual(['R$ 310,00', '6%']);
        await drawDonut({ valueFormatter, centerLabel: total('R$ 1.656,40') });
        expect(written()).toEqual(['6%']);
      });

      it('leaves out a value over and under the circle too, in a low box', async () => {
        const low = async (centerLabel?: ChartProps['centerLabel']): Promise<void> => {
          cleanup();
          const data = [{ name: 'a', value: 1 }, { name: 'b', value: 1 }];
          await draw({ type: 'pie', data, innerRadius: 40, height: 200, showValues: true, centerLabel }, [256, 200]);
          await drawTextsAs(widthOf, 64);
          await waitFor(() => expect(seen()).toBe(true));
        };
        await low();
        expect(written()).toEqual(['1', '1']);
        // At its smallest it fits the circle there is.
        await low('Oi hoje');
        expect(written()).toEqual(['1', '1']);
        await low('R$ 656,00 hoje');
        expect(written()).toEqual([]);
        for (const { needed, has } of roomOfCentre(widthOf)) expect(needed).toBeLessThan(has);
      });

      it.each([
        ['fits as it is', total('12')],
        ['fits in no circle of this box', total('R$ 12.345.678.901.234,00')],
        ['is empty', total('')],
      ])('draws the same circle and values as with no centre, when the centre %s', async (_, centerLabel) => {
        await drawDonut({});
        const plain = [radius(), written()];
        await drawDonut({ centerLabel });
        expect([radius(), written()]).toEqual(plain);
      });
    });

    it('draws no slice for a zero, a negative or an empty value, and still reads the numbers', async () => {
      await draw({ type: 'pie', data: [{ name: 'a', value: 0 }, { name: 'b', value: -2 }, { name: 'c', value: null }, { name: 'd', value: 5 }] });
      expect(attributes('', 'fill')).toEqual(['#111111']);
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('a 0; b -2; d 5');
    });

    it('grows its circle and its hole with the reader’s text', async () => {
      readAt(2);
      await draw({ type: 'pie', innerRadius: 60 }, [900, 800]);
      const radii = [...(attributes('', 'd')[0] ?? '').matchAll(/A([\d.]+)/g)].map(([, radius]) => Math.round(Number(radius)));
      expect(new Set(radii)).toEqual(new Set([267, 120]));
    });

    it('leaves a ring’s hole open when one row is all of it', async () => {
      await draw({ type: 'pie', innerRadius: 60, data: shares().slice(0, 1) });
      expect(attributes('', 'fill-rule')).toEqual(['evenodd']);
    });

    it('writes its centre in the middle of its lines, in the title’s own ink', async () => {
      const words = (): HTMLElement => within(screen.getByTestId('c-centre')).getByText('Hoje');
      const ink = (): string => words().style.color;
      const { rerender } = await draw({ type: 'pie', innerRadius: 60, centerLabel: 'Hoje' });
      const plain = ink();
      expect(getComputedStyle(words()).textAlign).toBe('center');
      rerender(chartOf({ type: 'pie', innerRadius: 60, centerLabel: 'Hoje', variant: 'neon' }));
      expect(ink()).not.toBe(plain);
    });

    it('leaves the drawing out, and keeps its legend, in a box with no height for it', async () => {
      await draw({ type: 'pie', height: 36 }, [326, 36]);
      expect(attributes('', 'd')).toHaveLength(0);
      expect(screen.queryAllByTestId('c-press')).toHaveLength(0);
      expect(screen.getByTestId('c-legend').textContent).toBe('CartãoDinheiroPix');
    });
  });

  describe('a radar', () => {
    const series = (): NonNullable<ChartProps['series']> => [
      { dataKey: 'sales', name: 'Vendas', color: '#aa0000' },
      { dataKey: 'cost', name: 'Custo', color: '#00aa00', fill: '#0000aa', fillOpacity: 0.2 },
    ];

    it('draws a shape a series, in its own colour, fill and opacity', async () => {
      await draw({ type: 'radar', series: series() });
      expect(attributes('[fill-opacity]', 'stroke')).toEqual(['#aa0000', '#00aa00']);
      expect(attributes('[fill-opacity]', 'fill')).toEqual(['#aa0000', '#0000aa']);
      expect(attributes('[fill-opacity]', 'fill-opacity')).toEqual(['0.6', '0.2']);
      expect(screen.getByTestId('c-legend').textContent).toBe('CustoVendas');
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Jan: Vendas 4000, Custo 2400; Mar: Vendas 2000, Custo 9800; Abr: Vendas 3000, Custo 1000');
    });

    it('names its spokes, and turns the values of its axis in the axis’ format', async () => {
      await draw({ type: 'radar', series: series(), axisValueFormatter: (value) => `${value / 1000} mil` });
      expect(plot().textContent).toBe('JanFevMarAbr0 mil2.5 mil5 mil7.5 mil');
      expect(getComputedStyle(label('5 mil')).transform).toBe('rotate(90deg)');
      expect(px(label('Fev').style.left)).toBeGreaterThan(MIDDLE);
      expect(px(label('Abr').style.left) + px(label('Abr').style.width)).toBeLessThan(MIDDLE);
    });

    it('gives each value its own length, all hung from the axis', async () => {
      await draw({ type: 'radar', axisValueFormatter: (value) => `${value} un` });
      const [short, long] = [label('0 un').style, label('7500 un').style];
      expect(px(long.width)).toBeGreaterThan(px(short.width));
      expect(px(long.top) - px(long.width) / 2).toBeCloseTo(px(short.top) - px(short.width) / 2, 3);
    });

    it('takes whole steps, and decimals only when told to', async () => {
      const data = [{ name: 'a', value: 1 }, { name: 'b', value: 2 }];
      const { rerender } = await draw({ type: 'radar', data });
      expect(plot().textContent).not.toContain('1.5');
      rerender(chartOf({ type: 'radar', data, allowDecimalTicks: true }));
      expect(plot().textContent).toContain('1.5');
    });

    it('draws the axis of its values over the grid, and writes every text in the chart’s own type', async () => {
      await draw({ type: 'radar', series: series(), size: 'lg' });
      expect(attributes('[fill="none"]', 'stroke')).toContain(QUIET);
      const [name, value] = [label('Jan').style, label('5000').style];
      expect(px(name.fontSize)).toBeGreaterThan(0);
      expect([value.fontSize, value.color, value.fontFamily]).toEqual([name.fontSize, name.color, name.fontFamily]);
    });

    it('makes its circle smaller for a long name', async () => {
      const spoke = (): number => Number(/h([\d.]+)/.exec(attributes(`[stroke="${QUIET}"]`, 'd')[0] ?? '')?.[1]);
      const { rerender } = await draw({ type: 'radar' });
      const full = spoke();
      rerender(chartOf({ type: 'radar', data: months().map((row) => ({ ...row, name: `${row.name}: atendimento` })) }));
      expect(spoke()).toBeLessThan(full);
    });

    it('cuts a name at the top at the edges of the drawing, and keeps its circle', async () => {
      const spoke = (): number => Number(/h([\d.]+)/.exec(attributes(`[stroke="${QUIET}"]`, 'd')[0] ?? '')?.[1]);
      const { rerender } = await draw({ type: 'radar' });
      const full = spoke();
      const long = 'Atendimento no balcão da loja do centro da cidade';
      rerender(chartOf({ type: 'radar', data: months().map((row, i) => (i === 0 ? { ...row, name: long } : row)) }));
      expect(spoke()).toBe(full);
      const { left, width, textOverflow, whiteSpace } = getComputedStyle(label(long));
      expect([textOverflow, whiteSpace]).toEqual(['ellipsis', 'nowrap']);
      expect(px(left)).toBeGreaterThanOrEqual(-2);
      expect(px(left) + px(width)).toBeLessThanOrEqual(326 + 2);
    });

    it('has a neon grid on a neon card', async () => {
      await draw({ type: 'radar', series: series(), variant: 'neon' });
      expect(attributes('[stroke-opacity]', 'stroke')).toEqual(['rgba(0, 255, 255, 0.1)']);
    });
  });

  describe('a scatter', () => {
    it('draws one dot a value of its first series, in the palette’s first colour', async () => {
      await draw({ type: 'scatter', xAxisLabel: 'Mês', yAxisLabel: 'Reais' });
      expect(attributes('[fill="#111111"]', 'd').join('').match(/M/g)).toHaveLength(3);
      expect(screen.getByTestId('c-legend').textContent).toBe('sales');
      expect(plot().textContent).toContain('JanFevMarAbr');
      expect(plot().textContent).toContain('MêsReais');
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Mês, Reais; Jan: sales 4000; Mar: sales 2000; Abr: sales 3000');
    });

    it('starts its plot after the web’s axis of 60 px, and draws no grid when told not to', async () => {
      const { rerender } = await draw({ type: 'scatter' });
      expect(attributes('[stroke-opacity]', 'd')[0]).toMatch(/^M80,/);
      rerender(chartOf({ type: 'scatter', showCartesianGrid: false }));
      expect(attributes('[stroke-opacity]', 'd')).toHaveLength(0);
    });

    it('widens that axis with the reader’s text', async () => {
      readAt(2);
      await draw({ type: 'scatter' }, [700, 800]);
      expect(attributes('[stroke-opacity]', 'd')[0]).toMatch(/^M160,/);
    });

    it('stands its first dot in the middle of its category, not on the axis', async () => {
      await draw({ type: 'scatter' });
      const jan = px(label('Jan').style.left) + px(label('Jan').style.width) / 2;
      expect(jan).toBeGreaterThan(100);
      // A dot's path starts at its left end, 4 px or so off its middle.
      expect(Math.abs(Number(/M([\d.]+)/.exec(attributes('[fill="#111111"]', 'd')[0] ?? '')?.[1]) - jan)).toBeLessThan(8);
    });

    it('has a neon grid on a neon card, and reads its values in the caller’s format', async () => {
      await draw({ type: 'scatter', variant: 'neon', valueFormatter: (value) => `R$ ${value}` });
      expect(attributes('[stroke-opacity]', 'stroke')).toEqual(['rgba(0, 255, 255, 0.1)']);
      expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^Jan: sales R\$ 4000;/);
    });
  });

  describe('the tooltip', () => {
    const named = [{ dataKey: 'sales', name: 'Vendas', color: '#aa0000' }, { dataKey: 'cost', name: 'Custo', color: '#00aa00' }];
    const swatches = (): string[] =>
      [...(tooltip()?.querySelectorAll('div') ?? [])].filter((node) => node.style.backgroundColor).map((node) => node.style.backgroundColor);

    it.each([['line'], ['area'], ['bar'], ['composed'], ['radar']] as const)('of a %s shows every series of the pressed row, in the words its name says', async (type) => {
      await draw({ type, series: named, valueFormatter: (value) => `R$ ${value}` });
      expect(tooltip()).toBeNull();
      press(type === 'radar' ? MIDDLE : 70, 100);
      expect(tooltip()?.textContent).toBe('JanVendasR$ 4000CustoR$ 2400');
      expect(swatches()).toEqual(['rgb(170, 0, 0)', 'rgb(0, 170, 0)']);
      expect(plot().getAttribute('aria-label')).toContain('Jan: Vendas R$ 4000, Custo R$ 2400');
      expect(tooltip()?.getAttribute('aria-hidden')).toBe('true');
    });

    it('of a pie shows the slice’s own name, value and colour, with no head', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      expect(tooltip()?.textContent).toBe('Cartão2');
      expect(swatches()).toEqual(['rgb(34, 34, 34)']);
    });

    it('of a scatter shows the row and its series’ name', async () => {
      await draw({ type: 'scatter', series: named });
      const [x = 0, y = 0] = (/M([\d.]+),([\d.]+)/.exec(attributes('[fill="#111111"]', 'd')[0] ?? '') ?? []).slice(1).map(Number);
      press(x, y);
      expect(tooltip()?.textContent).toBe('JanVendas4000');
      expect(swatches()).toEqual(['rgb(17, 17, 17)']);
    });

    it('opens on the same press that gives the row to onClick', async () => {
      const onClick = vi.fn();
      await draw({ type: 'pie', onClick });
      press(MIDDLE - 50, PIE_Y);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledWith({ name: 'Cartão', value: 2 });
      expect(tooltip()).not.toBeNull();
    });

    it('is off with showTooltip={false}, and onClick still has its row', async () => {
      const onClick = vi.fn();
      await draw({ type: 'pie', onClick, showTooltip: false });
      press(MIDDLE - 50, PIE_Y);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(tooltip()).toBeNull();
      expect(screen.queryAllByTestId('c-cursor')).toHaveLength(0);
    });

    it('moves to another row, and closes on the same one again', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      press(MIDDLE + 40, PIE_Y - 40);
      expect(tooltip()?.textContent).toBe('Pix1');
      press(MIDDLE + 45, PIE_Y - 30);
      expect(tooltip()).toBeNull();
    });

    it('closes on a press with no value under it, which gives onClick nothing', async () => {
      const onClick = vi.fn();
      await draw({ type: 'pie', innerRadius: 60, onClick });
      press(MIDDLE - 90, PIE_Y);
      expect(tooltip()).not.toBeNull();
      press(MIDDLE, PIE_Y);
      expect(tooltip()).toBeNull();
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('closes on a row that has no value, which onClick still gets', async () => {
      const onClick = vi.fn();
      await draw({ type: 'line', series: named, onClick });
      press(300, 100);
      expect(tooltip()?.textContent).toContain('Abr');
      const fev = px(label('Fev').style.left) + px(label('Fev').style.width) / 2;
      press(fev, 100);
      expect(tooltip()).toBeNull();
      expect(onClick).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Fev' }));
    });

    it('closes when a mouse leaves the plot', async () => {
      await draw({ type: 'pie' });
      const target = screen.getByTestId('c-press');
      fireEvent.mouseEnter(target);
      press(MIDDLE - 50, PIE_Y);
      expect(tooltip()).not.toBeNull();
      fireEvent.mouseLeave(target);
      expect(tooltip()).toBeNull();
    });

    it('does not open by itself when a row pressed with no value gets one', async () => {
      const { rerender } = await draw({ type: 'line', series: named });
      press(px(label('Fev').style.left) + px(label('Fev').style.width) / 2, 100);
      rerender(chartOf({ type: 'line', series: named, data: months().map((row) => ({ ...row, sales: 1, cost: 1 })) }));
      expect(tooltip()).toBeNull();
    });

    it('is unseen again on another row, whose words have another size', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      const first = tooltip() as HTMLElement;
      await layOut(first, 120, 40);
      await waitFor(() => expect(getComputedStyle(first).opacity).not.toBe('0'));
      press(MIDDLE + 40, PIE_Y - 40);
      expect(getComputedStyle(tooltip() as Element).opacity).toBe('0');
    });

    it('gives a value up to half of the chart, at the end of its line, and wraps the name instead', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      const value = screen.getByText('2');
      expect(value.style.maxWidth).toBe('163px');
      expect(getComputedStyle(value).marginLeft).toBe('auto');
      expect(getComputedStyle(value).flexShrink).toBe('0');
      const name = [...(tooltip()?.querySelectorAll('div') ?? [])].find((node) => node.textContent === 'Cartão');
      expect(getComputedStyle(name as Element).flexShrink).toBe('1');
    });

    const TYPES = [['line'], ['bar'], ['area'], ['composed'], ['pie'], ['radar'], ['scatter']] as const;
    type Type = (typeof TYPES)[number][0];
    /** The data a type is drawn with here, every value of it changed. */
    const rowsOf = (type: Type, change: (value: unknown) => number | null): ChartProps['data'] =>
      (type === 'pie' ? shares() : months()).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key === 'name' ? value : change(value)])));
    /** Presses a row that has a value: the second of a pie, the first of a radar and a scatter, the last of the others. */
    function open(type: Type): void {
      if (type === 'pie') press(MIDDLE - 50, PIE_Y);
      else if (type === 'radar') press(MIDDLE, 150);
      else if (type === 'scatter') {
        const [x = 0, y = 0] = (/M([\d.]+),([\d.]+)/.exec(attributes('[fill="#111111"]', 'd')[0] ?? '') ?? []).slice(1).map(Number);
        press(x, y);
      } else press(300, 100);
      expect(tooltip()).not.toBeNull();
    }

    it.each(TYPES)('of a %s goes with its row when the data no longer has it, and stays closed when the row is back', async (type) => {
      const { rerender } = await draw({ type });
      await drawTexts();
      const nameless = (type === 'pie' ? rowsOf(type, () => 0) : months().map((row) => ({ ...row, name: null })));
      const gone: Array<Partial<ChartProps>> = [{ data: [] }, { data: rowsOf(type, () => null) }, { data: nameless }, { showTooltip: false }];
      for (const without of gone) {
        open(type);
        rerender(chartOf({ type, ...without }));
        await drawTexts();
        expect(tooltip()).toBeNull();
        rerender(chartOf({ type }));
        await drawTexts();
        expect(tooltip()).toBeNull();
      }
    });

    it('stays closed when a shorter set of rows is followed by a longer one', async () => {
      const { rerender } = await draw({ type: 'line', series: named });
      press(300, 100);
      expect(tooltip()?.textContent).toContain('Abr');
      rerender(chartOf({ type: 'line', series: named, data: months().slice(0, 1) }));
      expect(tooltip()).toBeNull();
      rerender(chartOf({ type: 'line', series: named, data: [...months(), { name: 'Mai', sales: 1, cost: 1 }] }));
      expect(tooltip()).toBeNull();
    });

    it('stays closed when the box is too low for a drawing for a moment, and after loading', async () => {
      const { rerender } = await draw({ type: 'pie' });
      await drawTexts();
      open('pie');
      rerender(chartOf({ type: 'pie', height: 36 }));
      expect(tooltip()).toBeNull();
      rerender(chartOf({ type: 'pie' }));
      expect(screen.queryAllByTestId('c-press')).toHaveLength(1);
      expect(tooltip()).toBeNull();
      open('pie');
      rerender(chartOf({ type: 'pie', loading: true }));
      rerender(chartOf({ type: 'pie' }));
      await layOut(screen.getByTestId('c-container'), 326, 400);
      expect(tooltip()).toBeNull();
    });

    it.each(TYPES)('of a %s stays with its row, and says its new value', async (type) => {
      const { rerender } = await draw({ type });
      await drawTexts();
      open(type);
      rerender(chartOf({ type, data: rowsOf(type, () => 777) }));
      expect(tooltip()?.textContent).toContain('777');
      await drawTexts();
      expect(tooltip()?.textContent).toContain('777');
    });

    it('stays with its row when a line chart becomes a bar chart', async () => {
      const { rerender } = await draw({ type: 'line', series: named });
      press(300, 100);
      const said = tooltip()?.textContent;
      rerender(chartOf({ type: 'bar', series: named }));
      expect(tooltip()?.textContent).toBe(said);
      rerender(chartOf({ type: 'pie', series: named, data: months() }));
      await drawTexts();
      expect(tooltip()).toBeNull();
    });

    it('is unseen until its size is known, then stands 10 px off the press', async () => {
      await draw({ type: 'line', series: named });
      press(70, 100);
      const box = tooltip() as HTMLElement;
      expect(getComputedStyle(box).opacity).toBe('0');
      expect(getComputedStyle(box).pointerEvents).toBe('none');
      await layOut(box, 120, 80);
      await waitFor(() => expect(getComputedStyle(box).opacity).not.toBe('0'));
      const edge = Number(/M([\d.]+),/.exec(attributes('[stroke-opacity]', 'd')[0] ?? '')?.[1]);
      expect(tooltipAt()[0]).toBeCloseTo(edge + 10, 1);
      expect(tooltipAt()[1]).toBeCloseTo(110, 1);
    });

    it.each([[70], [MIDDLE], [250], [300]])('stays inside a chart 256 wide, the inside of a card at 320, pressed at %i', async (x) => {
      await draw({ type: 'bar', series: named }, [256, 400]);
      press(Math.min(x, 230), 60);
      const box = tooltip() as HTMLElement;
      expect(box.style.maxWidth).toBe('256px');
      await layOut(box, 190, 90);
      await waitFor(() => expect(tooltipAt()[1]).toBeGreaterThan(0));
      expect(tooltipAt()[0]).toBeGreaterThanOrEqual(0);
      expect((tooltipAt()[0] ?? NaN) + 190).toBeLessThanOrEqual(256);
    });

    it('wears the theme’s own paper, light and dark', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      const light = getComputedStyle(tooltip() as Element).backgroundColor;
      const ink = getComputedStyle(screen.getByText('2')).color;
      cleanup();
      await draw({ type: 'pie' }, [326, 400], 'dark');
      press(MIDDLE - 50, PIE_Y);
      const { backgroundColor, boxShadow, borderTopColor } = getComputedStyle(tooltip() as Element);
      expect(backgroundColor).not.toBe(light);
      const { palette } = createUiTheme({ mode: 'dark' });
      // Raised over the card, so a little lighter than the page's own paper.
      expect(backgroundColor).not.toBe(asDrawn({ backgroundColor: palette.background.paper }).backgroundColor);
      expect(borderTopColor).toBe(asDrawn({ borderTopColor: palette.divider }).borderTopColor);
      expect(boxShadow).toContain('rgba(0,0,0');
      expect(getComputedStyle(screen.getByText('2')).color).not.toBe(ink);
    });
  });

  describe('the pressed row', () => {
    const marks = (testID: string, name: string): Array<string | null> =>
      [...(screen.queryByTestId(testID)?.querySelectorAll('path') ?? [])].map((mark) => mark.getAttribute(name));

    it('of a line is a line over the plot, with a ringed dot of 8 px at each value', async () => {
      await draw({ type: 'line' });
      press(70, 100);
      expect(marks('c-cursor', 'stroke')).toEqual([QUIET, '#fff', '#fff']);
      expect(marks('c-cursor', 'fill')).toEqual(['none', '#111111', '#222222']);
      expect(marks('c-cursor', 'stroke-width')).toEqual([null, '2', '2']);
      expect(marks('c-cursor', 'd')[1]).toContain('a8,8');
      expect(plot().compareDocumentPosition(screen.getByTestId('c-cursor'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('has no dot of a series with activeDot={false}', async () => {
      await draw({ type: 'line', series: [{ dataKey: 'sales', activeDot: false }, { dataKey: 'cost' }] });
      press(70, 100);
      expect(marks('c-cursor', 'fill')).toEqual(['none', '#222222']);
    });

    it('of a bar chart is a band under its bars', async () => {
      await draw({ type: 'bar' });
      press(70, 100);
      // The black that makes recharts' own grey on white: in dark it is a white, so the bars still show on it.
      expect(marks('c-band', 'fill')).toEqual(['rgba(0, 0, 0, 0.16)']);
      expect(marks('c-cursor', 'fill')).toEqual([]);
      expect(plot().compareDocumentPosition(screen.getByTestId('c-band'))).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    });

    it('of a bar chart in dark is a band of white', async () => {
      await draw({ type: 'bar' }, undefined, 'dark');
      press(70, 100);
      expect(marks('c-band', 'fill')).toEqual(['rgba(255, 255, 255, 0.18)']);
    });

    it('of a radar is its spoke, with a dot of 4 px at each value', async () => {
      await draw({ type: 'radar' });
      press(MIDDLE, 150);
      expect(marks('c-cursor', 'stroke')).toEqual([QUIET, '#fff', '#fff']);
      expect(marks('c-cursor', 'd')[1]).toContain('a4,4');
    });

    it('of a pie is not marked', async () => {
      await draw({ type: 'pie' });
      press(MIDDLE - 50, PIE_Y);
      expect(marks('c-cursor', 'd')).toEqual([]);
      expect(marks('c-band', 'd')).toEqual([]);
    });
  });

  describe('its first drawing', () => {
    const reduceMotion = (reduced: boolean) => vi.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    /** An animation that never moves, so its first frame can be read. */
    const frozen = () =>
      vi.spyOn(ReactNative.Animated, 'timing').mockReturnValue({ start: vi.fn(), stop: vi.fn(), reset: vi.fn() } as unknown as ReactNative.Animated.CompositeAnimation);
    const layers = (): CSSStyleDeclaration[] => [...plot().querySelectorAll<HTMLElement>('div')].map((layer) => layer.style);

    it.each([['pie'], ['radar']] as const)('grows a %s out of its own middle', async (type) => {
      reduceMotion(false);
      const timing = frozen();
      await draw({ type, animate: true });
      const [, across, down] = /translateX\((-?[\d.]+)px\) translateY\((-?[\d.]+)px\) scale\(0\)/.exec(layers().map(({ transform }) => transform).join(' ')) ?? [];
      expect(Number(across)).toBe(0);
      // Scaled around the middle of a box 400 high.
      expect(Number(down) + 200).toBeCloseTo(type === 'pie' ? 186.04 : 200);
      expect(timing).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ duration: 1500 }));
    });

    it('shows a pie’s values and a scatter’s dots little by little', async () => {
      reduceMotion(false);
      frozen();
      await draw({ type: 'pie', animate: true, showValues: true });
      expect(layers().filter(({ opacity }) => opacity === '0')).toHaveLength(1);
      cleanup();
      await draw({ type: 'scatter', animate: true });
      expect(layers().filter(({ opacity }) => opacity === '0')).toHaveLength(1);
    });

    it.each([['pie'], ['radar'], ['scatter']] as const)('of a %s is whole at once under reduced motion', async (type) => {
      reduceMotion(true);
      frozen();
      await draw({ type, animate: true, showValues: true });
      await waitFor(() => expect(layers().filter(({ opacity, transform }) => opacity === '0' || transform.includes('scale(0)'))).toHaveLength(0));
    });

    it.each([['pie'], ['radar'], ['scatter']] as const)('of a %s starts no run under reduced motion', async (type) => {
      reduceMotion(true);
      const start = vi.fn();
      frozen().mockReturnValue({ start, stop: vi.fn(), reset: vi.fn() } as unknown as ReactNative.Animated.CompositeAnimation);
      await draw({ type, animate: true, showValues: true });
      await waitFor(() => expect(layers().filter(({ opacity, transform }) => opacity === '0' || transform.includes('scale(0)'))).toHaveLength(0));
      expect(start).not.toHaveBeenCalled();
    });

    it.each([['pie'], ['radar'], ['scatter']] as const)('of a %s is unseen until its texts and its legend have been drawn once', async (type) => {
      await draw({ type, showValues: true });
      const shown = (): boolean => getComputedStyle(plot()).opacity !== '0';
      expect(shown()).toBe(false);
      for (const text of [...(plot().nextElementSibling?.children ?? [])]) await layOut(text, 30, 24);
      expect(shown()).toBe(false);
      await layOut(screen.getByTestId('c-legend').parentElement as Element, 300, 30);
      await waitFor(() => expect(shown()).toBe(true));
    });
  });

  describe('inks', () => {
    const theme = createUiTheme();

    it.each([['line'], ['scatter']] as const)("names the axes of a neon %s in the chart's own ink for a name", async (type) => {
      await draw({ type, variant: 'neon', xAxisLabel: 'Eixo', yAxisLabel: 'Reais' });
      const { axisName } = inkOfChart(theme, { variant: 'neon' });
      expect(['Eixo', 'Reais'].map((name) => spelled(label(name).style.color))).toEqual([spelled(axisName), spelled(axisName)]);
    });

    it.each([
      ['line', 'stroke'],
      ['bar', 'fill'],
      ['pie', 'fill'],
      ['radar', 'fill'],
      ['scatter', 'fill'],
    ] as const)('draws a %s given no colour in the first role of the theme', async (type, paint) => {
      await draw({ type, colors: [], showLegend: false, showCartesianGrid: false });
      const { unset } = inkOfChart(theme, {});
      expect(attributes('', paint)).toContain(unset);
    });
  });
});
