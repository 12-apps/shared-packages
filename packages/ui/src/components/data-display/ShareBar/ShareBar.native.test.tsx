import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { shareBarPalette } from './share-bar-colors';
import type { ShareBarProps } from './ShareBar.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { readableInk } from '../HeatMap/heat-map-colors';

const { viewSpy, textSpy } = vi.hoisted(() => ({
  viewSpy: vi.fn<(props: Record<string, unknown>) => void>(),
  textSpy: vi.fn<(props: Record<string, unknown>) => void>(),
}));

// react-native-web drops `accessible`, and jsdom drops `font-variant`, without
// a trace: only the props a `View` or a `Text` was given can tell.
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const spied = (Real: unknown, spy: (props: Record<string, unknown>) => void) =>
    React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      spy(props);
      return React.createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
  return { ...actual, View: spied(actual.View, viewSpy), Text: spied(actual.Text, textSpy) };
});

const { ShareBar } = await import('./index.native');

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Gives the bar a width, as a device's layout pass does: react-native-web reads the box a tick later. */
async function layOut(width: number): Promise<void> {
  const element = screen.getByTestId('pay-bar');
  const readWidth = vi.fn(() => width);
  Object.defineProperty(element, 'offsetWidth', { configurable: true, get: readWidth });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 24 });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  await waitFor(() => expect(readWidth).toHaveBeenCalled());
}

const readerScale = (fontScale: number) =>
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 800, scale: 1, fontScale });

const sales = () => [
  { key: 'pix', label: 'Pix', value: 4500 },
  { key: 'card', label: 'Cartão', value: 3500 },
  { key: 'cash', label: 'Dinheiro', value: 2000 },
  { key: 'voucher', label: 'Vale', value: 0 },
];

const BASE: ShareBarProps = { segments: sales(), label: 'Vendas por forma de pagamento', dataTestId: 'pay' };

const tree = (props: Partial<ShareBarProps>, mode: 'light' | 'dark' = 'light') => (
  <UiProvider theme={{ mode }}>
    <ShareBar {...BASE} {...props} />
  </UiProvider>
);
const draw = (props: Partial<ShareBarProps> = {}, mode?: 'light' | 'dark') => render(tree(props, mode));

const segment = (key: string): HTMLElement => screen.getByTestId(`pay-segment-${key}`);
const item = (key: string): HTMLElement => screen.getByTestId(`pay-item-${key}`);
const swatch = (key: string): HTMLElement => item(key).firstElementChild as HTMLElement;
const styleOf = (element: Element): CSSStyleDeclaration => getComputedStyle(element);
/** What is written inside the bar, left to right; '' where a segment says nothing. */
const inline = (): string[] => Array.from(screen.getByTestId('pay-bar').children, (part) => part.textContent ?? '');
/** The props of every `Text` that said `words`, its style flattened. */
const saying = (words: string) =>
  textSpy.mock.calls
    .filter(([props]) => props.children === words)
    .map(([props]) => ({ ...props, style: ReactNative.StyleSheet.flatten(props.style as ReactNative.TextStyle) }));
/** Each digit variant a `Text` saying `words` was given, once. */
const digitsOf = (words: string): string[] => [
  ...new Set(saying(words).map(({ style }) => String(style.fontVariant))),
];
/** A colour as the DOM writes it back. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

describe('ShareBar (native)', () => {
  beforeEach(() => {
    viewSpy.mockClear();
    textSpy.mockClear();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('the bar', () => {
    it('draws one segment per part with a share, in order, sized by it', () => {
      draw();
      const parts = Array.from(screen.getByTestId('pay-bar').children);
      expect(parts.map((part) => part.getAttribute('data-testid'))).toEqual([
        'pay-segment-pix',
        'pay-segment-card',
        'pay-segment-cash',
      ]);
      expect(parts.map((part) => part.getAttribute('data-share'))).toEqual(['0.4500', '0.3500', '0.2000']);
      expect(parts.map((part) => styleOf(part).flexGrow)).toEqual(['0.45', '0.35', '0.2']);
      expect(parts.map((part) => styleOf(part).flexBasis)).toEqual(['0px', '0px', '0px']);
    });

    it('is a rounded row on the track colour, 24 high with 2 between its parts', () => {
      draw();
      const bar = styleOf(screen.getByTestId('pay-bar'));
      expect(bar.flexDirection).toBe('row');
      expect(bar.height).toBe('24px');
      expect(bar.columnGap || bar.gap).toBe('2px');
      expect(bar.borderTopLeftRadius).toBe('4px');
      expect(bar.overflowX).toBe('hidden');
      expect(bar.backgroundColor).toBe(css(createUiTheme({ mode: 'light' }).palette.action.disabledBackground));
    });

    it('takes the height the host asks for', () => {
      draw({ height: 40 });
      expect(styleOf(screen.getByTestId('pay-bar')).height).toBe('40px');
    });

    it('grows with the reader’s text size, and so do its gaps, corners and swatches', () => {
      readerScale(2);
      draw();
      const bar = styleOf(screen.getByTestId('pay-bar'));
      expect([bar.height, bar.columnGap || bar.gap, bar.borderTopLeftRadius]).toEqual(['48px', '4px', '8px']);
      const mark = styleOf(swatch('pix'));
      expect([mark.width, mark.height, mark.borderTopLeftRadius]).toEqual(['20px', '20px', '4px']);
    });

    it('is hidden from a screen reader, which reads the list', () => {
      draw();
      expect(screen.getByTestId('pay-bar')).toHaveAttribute('aria-hidden', 'true');
    });

    it.each(['light', 'dark'] as const)('fills the parts from the palette, then starts it again (%s)', (mode) => {
      const many = Array.from({ length: 7 }, (_, index) => ({ key: `${index}`, label: `Parte ${index}`, value: 10 }));
      draw({ segments: many }, mode);
      const palette = shareBarPalette(createUiTheme({ mode })).map(css);
      const fills = many.map(({ key }) => styleOf(segment(key)).backgroundColor);
      expect(fills).toEqual([...palette, palette[0]]);
      expect(many.map(({ key }) => styleOf(swatch(key)).backgroundColor)).toEqual(fills);
    });

    it('takes a part’s own colour, for its segment and its swatch, and keeps the others’ places', () => {
      const own = createUiTheme({ mode: 'light' }).palette.primary.dark;
      const segments = [
        { key: 'pix', label: 'Pix', value: 60, color: own },
        { key: 'card', label: 'Cartão', value: 40 },
      ];
      draw({ segments });
      const palette = shareBarPalette(createUiTheme({ mode: 'light' }));
      expect(styleOf(segment('pix')).backgroundColor).toBe(css(own));
      expect(styleOf(swatch('pix')).backgroundColor).toBe(css(own));
      expect(styleOf(segment('card')).backgroundColor).toBe(css(palette[1] ?? ''));
    });
  });

  describe('the percent inside a segment', () => {
    it('waits for the bar’s width, then follows it', async () => {
      draw();
      expect(inline()).toEqual(['', '', '']);
      await layOut(320);
      expect(inline()).toEqual(['45%', '35%', '20%']);
      // 20% of what the gaps leave of 160 is 31 px; "20%" needs 33.
      await layOut(160);
      expect(inline()).toEqual(['45%', '35%', '']);
      await layOut(0);
      expect(inline()).toEqual(['', '', '']);
    });

    it('takes the gaps off the bar before it asks whether the text fits', async () => {
      // "20%" needs 33.2: 0.2 × 169 is 33.8, but 0.2 × (169 − 4) is 33.
      draw();
      await layOut(169);
      expect(inline()).toEqual(['45%', '35%', '']);
      await layOut(171);
      expect(inline()).toEqual(['45%', '35%', '20%']);
    });

    it('is left out where the reader’s larger text no longer fits', async () => {
      readerScale(2);
      draw();
      await layOut(320);
      expect(inline()).toEqual(['45%', '35%', '']);
    });

    it('measures the host’s own words, and writes them whole or not at all', async () => {
      draw({ formatPercent: (percent) => `${percent} por cento` });
      await layOut(320);
      expect(inline()).toEqual(['45 por cento', '35 por cento', '']);
    });

    it('is off with inlinePercent={false}, and stays in the list', async () => {
      draw({ inlinePercent: false });
      await layOut(320);
      expect(inline()).toEqual(['', '', '']);
      expect(item('pix')).toHaveTextContent('Pix45%');
    });

    it('is centred, on one line, in the ink the web picks for its fill', async () => {
      draw();
      await layOut(320);
      const theme = createUiTheme({ mode: 'light' });
      const text = within(segment('pix')).getByText('45%');
      expect(text).toHaveAttribute('data-share-inline', '');
      expect(text.parentElement).toBe(segment('pix'));
      const drawn = text.style;
      expect(drawn.color).toBe(css(readableInk(theme, theme.palette.info.main, [])));
      expect([drawn.fontSize, drawn.fontWeight, styleOf(text).whiteSpace]).toEqual(['12px', '500', 'nowrap']);
      // Said twice, in the bar and in the list, and with one voice.
      expect(digitsOf('45%')).toEqual(['tabular-nums']);
      // Cut like the web's, never an ellipsis, and in the theme's face.
      const [inBar] = saying('45%').filter((props) => 'numberOfLines' in props);
      expect(inBar).toMatchObject({
        ellipsizeMode: 'clip',
        style: { fontFamily: theme.typography.fontFamily },
      });
      const box = styleOf(segment('pix'));
      expect([box.alignItems, box.justifyContent, box.overflowX]).toEqual(['center', 'center', 'hidden']);
    });
  });

  describe('the list', () => {
    it('is named by the host and reads every part in the bar’s order, one at zero too', () => {
      draw({ formatValue: (value) => `R$ ${value}` });
      const list = screen.getByRole('list', { name: 'Vendas por forma de pagamento' });
      expect(list).toBe(screen.getByTestId('pay-list'));
      expect(within(list).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
        'Pix45%R$ 4500',
        'Cartão35%R$ 3500',
        'Dinheiro20%R$ 2000',
        'Vale0%R$ 0',
      ]);
    });

    it('shows no figure without formatValue, and the host’s own percent', () => {
      draw({ formatPercent: (percent) => `${percent} %` });
      expect(item('pix')).toHaveTextContent(/^Pix45 %$/);
    });

    it('is one stop per part for a device’s screen reader, its swatch left out', () => {
      draw();
      const stops = viewSpy.mock.calls.map(([props]) => props).filter((props) => props.accessible === true);
      expect(stops.map((props) => props.testID)).toEqual(sales().map(({ key }) => `pay-item-${key}`));
      expect(swatch('pix')).toHaveAttribute('aria-hidden', 'true');
    });

    it('wraps its rows, and a row wraps rather than leave the screen', () => {
      draw();
      const list = styleOf(screen.getByTestId('pay-list'));
      expect([list.flexDirection, list.flexWrap, list.columnGap, list.rowGap, list.marginTop]).toEqual([
        'row',
        'wrap',
        '16px',
        '4px',
        '8px',
      ]);
      const row = styleOf(item('pix'));
      expect([row.flexDirection, row.alignItems, row.columnGap || row.gap, row.maxWidth]).toEqual([
        'row',
        'center',
        '6px',
        '100%',
      ]);
      const words = item('pix').children[1] as HTMLElement;
      expect([styleOf(words).flexWrap, styleOf(words).flexShrink, styleOf(words).columnGap]).toEqual(['wrap', '1', '6px']);
      expect(Array.from(words.children, (word) => styleOf(word).maxWidth)).toEqual(['100%', '100%']);
      expect(styleOf(swatch('pix')).flexShrink).toBe('0');
    });

    it.each(['light', 'dark'] as const)('writes the name and figure quietly and the percent strongly (%s)', (mode) => {
      draw({ formatValue: (value) => `R$ ${value}` }, mode);
      const { text } = createUiTheme({ mode }).palette;
      const [name, percent, figure] = Array.from(
        item('pix').children[1]?.children ?? [],
        (word) => (word as HTMLElement).style,
      );
      expect([name?.color, percent?.color, figure?.color]).toEqual([css(text.secondary), css(text.primary), css(text.secondary)]);
      expect([name?.fontSize, percent?.fontSize, figure?.fontSize]).toEqual(['14px', '14px', '14px']);
      expect([name?.fontWeight, percent?.fontWeight, figure?.fontWeight]).toEqual(['400', '600', '400']);
      expect([digitsOf('Pix'), digitsOf('45%'), digitsOf('R$ 4500')]).toEqual([
        ['undefined'],
        ['tabular-nums'],
        ['tabular-nums'],
      ]);
    });
  });

  describe('awkward figures', () => {
    it('draws an empty whole as a bare track and an empty list', async () => {
      draw({ segments: [] });
      await layOut(320);
      expect(inline()).toEqual([]);
      expect(screen.getByRole('list', { name: BASE.label })).toBeEmptyDOMElement();
    });

    it('lists a zero, negative or missing figure at 0%, with no segment', async () => {
      draw({
        segments: [
          { key: 'zero', label: 'Zero', value: 0 },
          { key: 'back', label: 'Estorno', value: -5 },
          { key: 'none', label: 'Sem dado', value: Number.NaN },
        ],
      });
      await layOut(320);
      expect(inline()).toEqual([]);
      expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Zero0%', 'Estorno0%', 'Sem dado0%']);
    });

    it('gives one part the whole bar', async () => {
      draw({ segments: [{ key: 'pix', label: 'Pix', value: 7 }] });
      await layOut(320);
      expect(inline()).toEqual(['100%']);
    });

    it('follows new figures without measuring again', async () => {
      const { rerender } = draw();
      await layOut(280);
      rerender(tree({ segments: sales().map((part) => ({ ...part, value: part.key === 'cash' ? 9 : 1 })) }));
      expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
        'Pix9%',
        'Cartão8%',
        'Dinheiro75%',
        'Vale8%',
      ]);
      expect(inline()).toEqual(['', '', '75%', '']);
    });
  });

  it('takes its test id under any of the three names, else share-bar', () => {
    const only = (props: Partial<ShareBarProps>) =>
      render(<ShareBar segments={sales()} label="Vendas" {...props} />).container.firstElementChild?.getAttribute('data-testid');
    expect(only({ testID: 'a' })).toBe('a');
    expect(only({ 'data-testid': 'b' })).toBe('b');
    expect(only({ dataTestId: 'c' })).toBe('c');
    expect(only({})).toBe('share-bar');
  });
});
