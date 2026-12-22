import { act, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { adjustActions, Slider } from './Slider.native';
import type { SliderProps } from './Slider.types.native';
import { Finger, Hand } from '../../../__tests__/finger';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/**
 * The rail's length reaches the component through `onLayout`, which
 * react-native-web measures from ONE shared ResizeObserver and the element's
 * offset box, one timer later. jsdom lays nothing out, so both are supplied here: a slider is
 * 200 long, so 2 px is one value of a 0 to 100 range.
 */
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
let finger: Finger;
let hand: Hand;
beforeEach(() => {
  vi.useFakeTimers();
  finger = new Finger();
  hand = new Hand();
});
afterEach(() => {
  finger.lift();
  hand.lift();
  vi.useRealTimers();
});
afterAll(() => vi.unstubAllGlobals());

const RAIL = 200;
const theme = createUiTheme();

const area = (): HTMLElement => screen.getByTestId('s-slider');
/** The invisible view behind the thumbs, where a touch off a thumb lands. */
const surface = (): HTMLElement => area().firstElementChild as HTMLElement;
const thumbs = (): HTMLElement[] => screen.getAllByRole('slider');
const thumb = (index = 0): HTMLElement => {
  const found = thumbs()[index];
  if (!found) throw new Error(`no thumb ${index}`);
  return found;
};
const shown = (): string[] => thumbs().map((one) => one.getAttribute('aria-valuenow') ?? '');

/** What react-native-web measures of `element`, one timer later. */
function measure(element: Element, size: { offsetWidth?: number; offsetHeight?: number }): void {
  for (const [name, value] of Object.entries(size)) {
    Object.defineProperty(element, name, { configurable: true, value });
  }
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    vi.runAllTimers();
  });
}

function renderSlider(props: SliderProps = {}, laidOut = true): ReturnType<typeof render> {
  const result = render(<Slider dataTestId="s" {...props} />);
  if (laidOut) {
    const across = { offsetWidth: RAIL, offsetHeight: 48 };
    measure(area(), props.orientation === 'vertical' ? { offsetWidth: 48, offsetHeight: RAIL } : across);
  }
  return result;
}

/** Lands on `from`; every move and the release are heard by `over`. */
function drag(from: HTMLElement, path: Array<[number, number]>, release = true, over = from): void {
  const [start, ...rest] = path;
  if (!start) return;
  finger.down(from, ...start);
  for (const point of rest) finger.move(over, ...point);
  if (release) finger.up(over, ...(path[path.length - 1] ?? start));
}
const tap = (target: HTMLElement, x: number, y = 24): void => drag(target, [[x, y]]);
const taken = (target: Element): void => finger.taken(target);
/** Two fingers on the rail, by number: each lands on a thumb, moves and lifts. */
const land = (id: number, on: Element, x: number): void => hand.down(id, on, x, 24);
const slideTo = (id: number, x: number): void => hand.move(id, x, 24);
const lift = (id: number): void => hand.up(id);

describe('Slider (native) drawing', () => {
  it('puts every web test id on its part', () => {
    renderSlider({ label: 'Volume', showValue: true, unit: '%', value: 30 });
    expect(screen.getByTestId('s')).toContainElement(area());
    expect(screen.getByTestId('s-label')).toHaveTextContent('Volume');
    expect(screen.getByTestId('s-value-label')).toHaveTextContent('30%');
    expect(screen.getByTestId('s-track')).toHaveStyle({ left: '0%', width: '30%' });
    expect(screen.getByTestId('s-thumb')).toHaveStyle({ left: '30%', width: '44px', height: '44px' });
  });

  it('puts a raw test id on the slider area, as the web does', () => {
    render(<Slider {...{ 'data-testid': 'raw' }} />);
    expect(within(screen.getByTestId('raw')).getByRole('slider')).toBeInTheDocument();
  });

  it('draws one thumb per value and fills between them', () => {
    renderSlider({ variant: 'range', value: [80, 20], showValue: true, formatValue: (n) => `R$ ${n}` });
    expect(shown()).toEqual(['20', '80']);
    expect(screen.getByTestId('s-track')).toHaveStyle({ left: '20%', width: '60%' });
    expect(screen.getByTestId('s-value-label')).toHaveTextContent('R$ 20 - R$ 80');
  });

  it('draws the marks and their words, and none without a reason to', () => {
    const customMarks = [{ value: 0, label: 'Mínimo' }, { value: 100, label: 'Máximo' }];
    const { rerender } = renderSlider({ variant: 'marks', customMarks });
    expect(screen.getByText('Mínimo')).toBeInTheDocument();
    expect(screen.getByText('Máximo')).toBeInTheDocument();
    rerender(<Slider dataTestId="s" customMarks={customMarks} />);
    expect(screen.queryAllByText('Mínimo')).toHaveLength(0);
  });

  it('paints from the host palette, in both modes', () => {
    const dark = createUiTheme({ mode: 'dark', palette: { danger: '#ff8a80' } });
    render(
      <UiProvider theme={dark}>
        <Slider dataTestId="s" color="danger" glass />
      </UiProvider>,
    );
    expect(screen.getByTestId('s-track')).toHaveStyle({ backgroundColor: alpha('#ff8a80', 0.8) });
  });

  it('greys the track out when disabled', () => {
    renderSlider({ disabled: true, value: 40 });
    expect(screen.getByTestId('s-track')).toHaveStyle({ backgroundColor: theme.palette.grey[400] });
  });

  it('draws no track for track={false}', () => {
    renderSlider({ track: false });
    expect(thumb()).toBeInTheDocument();
    expect(screen.queryAllByTestId('s-track')).toHaveLength(0);
  });

  it('shows the value over the thumb while it is focused, or always when asked', () => {
    const { rerender } = renderSlider({ showValue: true, value: 30, unit: '%', onFocus: vi.fn() });
    expect(within(thumb()).queryAllByText('30')).toHaveLength(0);
    fireEvent.focusIn(thumb());
    expect(within(thumb()).getByText('30')).toBeInTheDocument();
    fireEvent.focusOut(thumb());
    expect(within(thumb()).queryAllByText('30')).toHaveLength(0);
    rerender(<Slider value={30} valueLabelDisplay="on" valueLabelFormat={(n, i) => `${i}:${n}`} />);
    expect(within(thumb()).getByText('0:30')).toBeInTheDocument();
  });
});

describe('Slider (native) accessibility', () => {
  it('announces the name, the range and the value as the caller formats it', () => {
    renderSlider({ label: 'Distância', min: 5, max: 50, value: 12.5, step: 0.5, unit: ' km' });
    const slider = screen.getByRole('slider', { name: 'Distância' });
    expect(slider).toHaveAttribute('aria-valuemin', '5');
    expect(slider).toHaveAttribute('aria-valuemax', '50');
    expect(slider).toHaveAttribute('aria-valuenow', '12.5');
    expect(slider).toHaveAttribute('aria-valuetext', '12.5 km');
    expect(slider).toHaveAttribute('aria-orientation', 'horizontal');
    expect(slider).not.toHaveAttribute('aria-disabled');
  });

  it('names each thumb of a range by the caller', () => {
    renderSlider({
      value: [10, 90],
      label: 'Preço',
      getAriaLabel: (index) => ['Preço mínimo', 'Preço máximo'][index] ?? '',
      getAriaValueText: (value) => `${value} reais`,
    });
    expect(screen.getByRole('slider', { name: 'Preço máximo' })).toHaveAttribute('aria-valuetext', '90 reais');
  });

  it('takes its name and its description from other elements', () => {
    renderSlider({ 'aria-labelledby': 'titulo', ...{ 'aria-describedby': 'ajuda' } });
    expect(thumb()).toHaveAttribute('aria-labelledby', 'titulo');
    expect(thumb()).toHaveAttribute('aria-describedby', 'ajuda');
  });

  it('tells the caller of its focus, its blur and its layout', () => {
    const heard = { onFocus: vi.fn(), onBlur: vi.fn(), onLayout: vi.fn() };
    renderSlider(heard);
    expect(heard.onLayout).toHaveBeenCalled();
    fireEvent.focusIn(thumb());
    expect(heard.onFocus).toHaveBeenCalledOnce();
    fireEvent.focusOut(thumb());
    expect(heard.onBlur).toHaveBeenCalledOnce();
  });

  it('is out of reach when disabled', () => {
    renderSlider({ disabled: true });
    expect(thumb()).toHaveAttribute('aria-disabled', 'true');
    expect(thumb()).not.toHaveAttribute('tabindex', '0');
  });

  it('adjusts one step up and down from a screen reader', () => {
    // react-native-web drops accessibility actions, so the handler is called here.
    const onAdjust = vi.fn();
    const { accessibilityActions, onAccessibilityAction } = adjustActions(onAdjust);
    expect(accessibilityActions.map(({ name }) => name)).toEqual(['increment', 'decrement']);
    type Action = Parameters<typeof onAccessibilityAction>[0];
    const fire = (actionName: string) => onAccessibilityAction({ nativeEvent: { actionName } } as Action);
    fire('increment');
    fire('decrement');
    fire('activate');
    expect(onAdjust.mock.calls).toEqual([[1], [-1]]);
  });
});

describe('Slider (native) dragging', () => {
  it('moves the thumb with the finger and reports as the web does', () => {
    const onChange = vi.fn();
    const onChangeCommitted = vi.fn();
    renderSlider({ defaultValue: 50, step: 5, name: 'volume', onChange, onChangeCommitted });
    drag(thumb(), [[100, 24], [120, 24], [141, 26]]);

    expect(onChange.mock.calls.map((call) => call[1])).toEqual([60, 70]);
    expect(onChange).toHaveBeenLastCalledWith({ target: { value: 70, name: 'volume' } }, 70, 0);
    expect(onChangeCommitted).toHaveBeenCalledExactlyOnceWith({ target: { value: 70, name: 'volume' } }, 70);
    expect(shown()).toEqual(['70']);
  });

  it('does not jump when the thumb is taken off its middle', () => {
    const onChange = vi.fn();
    renderSlider({ defaultValue: 50, onChange });
    drag(thumb(), [[112, 24], [122, 24]]);
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 55, 0);
  });

  it('stops at the ends of the range', () => {
    renderSlider({ defaultValue: 50, min: 10, max: 60 });
    drag(thumb(), [[160, 24], [900, 24]]);
    expect(shown()).toEqual(['60']);
    drag(thumb(), [[200, 24], [-900, 24]]);
    expect(shown()).toEqual(['10']);
  });

  it('leaves a vertical movement to the scroll around it', () => {
    const onChange = vi.fn();
    renderSlider({ defaultValue: 50, onChange });
    drag(thumb(), [[100, 24], [106, 90]]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps to the controlled value until the caller changes it', () => {
    const onChange = vi.fn();
    renderSlider({ value: 50, onChange });
    drag(thumb(), [[100, 24], [140, 24]]);
    expect(onChange).toHaveBeenCalled();
    expect(shown()).toEqual(['50']);
  });

  it('moves the end of the range nearest to the touch, and swaps past the other', () => {
    const onChange = vi.fn();
    renderSlider({ defaultValue: [20, 60], onChange });
    drag(thumb(0), [[40, 24], [80, 24], [160, 24]]);
    expect(onChange.mock.calls.map((call) => [call[1], call[2]])).toEqual([[[40, 60], 0], [[60, 80], 1]]);
    expect(shown()).toEqual(['60', '80']);
  });

  it('stops at the other thumb with disableSwap', () => {
    renderSlider({ defaultValue: [20, 60], disableSwap: true });
    drag(thumb(0), [[40, 24], [80, 24], [160, 24]]);
    expect(shown()).toEqual(['60', '60']);
  });

  it('keeps and commits the value when the system takes the touch away', () => {
    const onChangeCommitted = vi.fn();
    renderSlider({ defaultValue: 50, onChangeCommitted });
    drag(thumb(), [[100, 24], [140, 24]], false);
    taken(thumb());
    expect(onChangeCommitted).toHaveBeenCalledExactlyOnceWith(expect.anything(), 70);
    expect(shown()).toEqual(['70']);
  });

  it('drags upwards for more when vertical', () => {
    renderSlider({ defaultValue: 50, orientation: 'vertical', style: { height: RAIL } });
    drag(thumb(), [[24, 100], [24, 60]]);
    expect(shown()).toEqual(['70']);
    expect(thumb()).toHaveAttribute('aria-orientation', 'vertical');
  });

  it('answers nothing while disabled', () => {
    const onChange = vi.fn();
    const onPress = vi.fn();
    renderSlider({ defaultValue: 50, disabled: true, onChange, onPress });
    drag(thumb(), [[100, 24], [140, 24]]);
    tap(surface(), 20);
    fireEvent.keyDown(thumb(), { key: 'ArrowRight' });
    expect(onChange).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('Slider (native) taps and keys', () => {
  it('moves the nearest thumb to a tap on the rail', () => {
    const onChange = vi.fn();
    const onChangeCommitted = vi.fn();
    const onPress = vi.fn();
    const onClick = vi.fn();
    renderSlider({ defaultValue: [20, 80], onChange, onChangeCommitted, onPress, onClick });
    tap(surface(), 120);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ target: { value: [20, 60] } }, [20, 60], 1);
    expect(onChangeCommitted).toHaveBeenCalledOnce();
    expect(onPress).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('drags on from where the rail was touched', () => {
    renderSlider({ defaultValue: 10 });
    drag(surface(), [[100, 24], [120, 24]]);
    expect(shown()).toEqual(['60']);
  });

  it('leaves the value alone on a tap on the thumb', () => {
    const onChange = vi.fn();
    const onPress = vi.fn();
    renderSlider({ defaultValue: 50, onChange, onPress });
    tap(thumb(), 110);
    expect(onChange).not.toHaveBeenCalled();
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('changes nothing on a tap before it is laid out', () => {
    const onChange = vi.fn();
    renderSlider({ defaultValue: 50, onChange }, false);
    tap(surface(), 20);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('snaps to the marks alone when the step is null', () => {
    renderSlider({
      defaultValue: 0,
      step: null,
      showMarks: true,
      customMarks: [{ value: 0 }, { value: 30 }, { value: 100 }],
    });
    tap(surface(), 80);
    expect(shown()).toEqual(['30']);
  });

  it('answers the keys, and carries the focus over a swap', async () => {
    const onChange = vi.fn();
    const onChangeCommitted = vi.fn();
    renderSlider({ defaultValue: [49, 50], step: 2, onChange, onChangeCommitted });
    vi.useRealTimers();
    fireEvent.focusIn(thumb(0));
    fireEvent.keyDown(thumb(0), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), [50, 51], 1);
    expect(onChangeCommitted).toHaveBeenCalledOnce();
    await waitFor(() => expect(thumb(1)).toHaveFocus());
    fireEvent.keyDown(thumb(1), { key: 'End' });
    expect(shown()).toEqual(['50', '100']);
    fireEvent.keyDown(thumb(1), { key: 'Tab' });
    expect(onChangeCommitted).toHaveBeenCalledTimes(2);
  });
});

/**
 * Where the thumbs are drawn on the 200 long rail, which jsdom does not know:
 * a touch is then measured from the thumb it lands on, as on a phone.
 */
function placeThumbs(): void {
  for (const one of thumbs()) {
    one.getBoundingClientRect = () => new DOMRect((parseFloat(one.style.left) / 100) * RAIL - 22, 2, 44, 44);
  }
}
/** A finger on the thumb drawn on top at `from`, slid to `to`. */
function slide(index: number, from: number, ...to: number[]): string[] {
  placeThumbs();
  drag(thumb(index), [from, ...to].map((x) => [x, 24]));
  return shown();
}

describe('Slider (native) thumbs that overlap', () => {
  it.each([false, true])('moves the nearest end, whichever is on top (disableSwap: %s)', (disableSwap) => {
    renderSlider({ defaultValue: [45, 50], disableSwap });
    // 45 is drawn at 90 and 50 at 100, over it: a finger at 88 is on the second one's square.
    expect(slide(1, 88, 68, 48)).toEqual(['25', '50']);
  });

  it.each([false, true])('moves the upper end from its own side (disableSwap: %s)', (disableSwap) => {
    renderSlider({ defaultValue: [45, 50], disableSwap });
    expect(slide(1, 102, 122, 142)).toEqual(['45', '70']);
  });

  it.each([false, true])('lets the first direction choose at one same value (disableSwap: %s)', (disableSwap) => {
    renderSlider({ defaultValue: [50, 50], disableSwap });
    expect(slide(1, 104, 84)).toEqual(['40', '50']);
    expect(slide(1, 100, 120)).toEqual(['40', '60']);
  });

  it.each([[0, 10, ['0', '10']], [100, -10, ['90', '100']]] as const)(
    'has neither end stuck when both are at %s',
    (value, by, after) => {
      renderSlider({ defaultValue: [value, value], disableSwap: true });
      expect(slide(1, value * 2, value * 2 + by * 2)).toEqual(after);
    },
  );
});

describe('Slider (native) the finger', () => {
  it('follows the first finger alone, and commits when that one lifts', () => {
    const onChangeCommitted = vi.fn();
    renderSlider({ defaultValue: [20, 60], onChangeCommitted });
    placeThumbs();
    land(0, thumb(0), 40);
    slideTo(0, 60);
    land(1, thumb(1), 120);
    slideTo(1, 180);
    expect(shown()).toEqual(['30', '60']);
    lift(0);
    expect(onChangeCommitted).toHaveBeenCalledExactlyOnceWith(expect.anything(), [30, 60]);
    slideTo(1, 190);
    lift(1);
    expect(shown()).toEqual(['30', '60']);
    expect(onChangeCommitted).toHaveBeenCalledOnce();
  });

  it('starts a drag when the first move has already left the thumb', () => {
    renderSlider({ defaultValue: 50 });
    placeThumbs();
    drag(thumb(), [[100, 24], [140, 24]], true, surface());
    expect(shown()).toEqual(['70']);
  });

  it('commits the value at once when it is disabled under the finger', () => {
    const onChangeCommitted = vi.fn();
    const { rerender } = renderSlider({ defaultValue: 50, onChangeCommitted });
    drag(thumb(), [[100, 24], [140, 24]], false);
    rerender(<Slider dataTestId="s" defaultValue={50} disabled onChangeCommitted={onChangeCommitted} />);
    expect(onChangeCommitted).toHaveBeenCalledExactlyOnceWith(expect.anything(), 70);
  });
});

describe('Slider (native) under a host that refuses', () => {
  const Held = ({ start, allow, ...props }: SliderProps & {
    start: number | number[];
    allow: (next: number | number[]) => number | number[];
  }): React.JSX.Element => {
    const [value, setValue] = React.useState(start);
    return (
      <Slider
        dataTestId="s"
        {...props}
        value={value}
        onChange={(event, next, active) => {
          props.onChange?.(event, next, active);
          setValue(allow(next));
        }}
      />
    );
  };

  it('counts a key from the value the host gave, after a drag it capped', () => {
    const onChange = vi.fn();
    render(<Held start={40} allow={(next) => Math.min(50, Number(next))} onChange={onChange} />);
    measure(area(), { offsetWidth: RAIL });
    drag(thumb(), [[80, 24], [120, 24], [160, 24]]);
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 80, 0);
    expect(shown()).toEqual(['50']);
    for (const x of [160, 160]) tap(surface(), x);
    fireEvent.keyDown(thumb(), { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 49, 0);
    expect(shown()).toEqual(['49']);
  });

  it('does not hand the focus over when the host refuses the swap', async () => {
    render(<Held start={[50, 50]} allow={() => [50, 50]} />);
    vi.useRealTimers();
    fireEvent.keyDown(thumb(0), { key: 'ArrowRight' });
    expect(shown()).toEqual(['50', '50']);
    await waitFor(() => expect(thumb(1)).not.toHaveFocus());
  });

  it('forgets a step that waits once a finger moves an end', async () => {
    const { rerender } = renderSlider({ value: [40, 45] });
    fireEvent.keyDown(thumb(0), { key: 'PageUp' });
    tap(surface(), 92);
    vi.useRealTimers();
    rerender(<Slider dataTestId="s" value={[40, 46]} />);
    await waitFor(() => expect(thumb(1)).not.toHaveFocus());
  });
});

describe('Slider (native) long words', () => {
  it.each([
    [100, 1250000, { left: '116px' }],
    [0, 80, { left: '0px' }],
  ])('keeps the bubble at %s on one line, as wide as its text, within the slider', (value, text, place) => {
    renderSlider({ value, valueLabelDisplay: 'on', valueLabelFormat: () => `R$ ${text}` });
    const words = screen.getByText(`R$ ${text}`);
    const bubble = words.parentElement as HTMLElement;
    expect(words).toHaveStyle({ whiteSpace: 'nowrap' });
    expect(bubble.style.width).toBe('');
    measure(bubble, { offsetWidth: 100 });
    // The slider is the 200 long rail and 8 either side of it.
    expect(bubble.parentElement).toHaveStyle({ width: '216px' });
    expect(bubble).toHaveStyle(place);
    // Its point, half a diagonal (11.3) in from the end, stays inside it.
    const point = bubble.firstElementChild as HTMLElement;
    const middle = parseFloat(point.style.left) + 8;
    expect(Math.min(middle, 100 - middle)).toBeGreaterThan(11);
  });

  it('gives a long value at most three fifths of its row, and lets it wrap', () => {
    renderSlider({ label: 'Faixa de faturamento mensal', showValue: true, value: [1, 8] });
    expect(screen.getByTestId('s-value-label')).toHaveStyle({ maxWidth: '60%', textAlign: 'right' });
  });

  it('shrinks the label before the value, and the value once a long word can shrink no further', () => {
    renderSlider({ label: 'Responsabilidade financeira', showValue: true, value: [1, 8] });
    const shrink = (id: string) => Number(getComputedStyle(screen.getByTestId(id)).flexShrink);
    expect(shrink('s-value-label')).toBeGreaterThan(0);
    // A smaller ratio takes a pixel from the value, which then wraps with room to spare.
    expect(shrink('s-label') / shrink('s-value-label')).toBeGreaterThanOrEqual(1_000_000);
  });

  it('makes room under the slider for the words of a mark that wrap', () => {
    const customMarks = [{ value: 0, label: 'Um nome que ocupa duas linhas' }, { value: 100, label: 'B' }];
    renderSlider({ variant: 'marks', customMarks });
    expect(area()).toHaveStyle({ marginBottom: '20px' });
    const words = screen.getByText(/duas linhas/).parentElement as HTMLElement;
    measure(words, { offsetWidth: 64, offsetHeight: 51 });
    expect(parseFloat(area().style.marginBottom)).toBeGreaterThan(40);
  });
});
