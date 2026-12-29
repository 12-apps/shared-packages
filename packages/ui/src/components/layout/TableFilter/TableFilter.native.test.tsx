import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { AccessibilityInfo, Animated, BackHandler, Dimensions, Keyboard, Text, UIManager, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxForm } from '../BoxForm/index.native';
import { TableFilter, type TableFilterRange, type TableFilterRangeFieldProps } from './index.native';
import { PT_BR_TABLE_FILTER_COPY as copy } from '../../../pt-BR';

const PHONE = 390;
const DESKTOP = 1280;
const windowOf = (width: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};

beforeEach(() => {
  windowOf(DESKTOP);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => undefined));
});
afterEach(() => {
  vi.restoreAllMocks();
});

function Shell({ open = true, onOpenChange = () => undefined, onClearAll = () => undefined, children }: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClearAll?: () => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <TableFilter open={open} onOpenChange={onOpenChange} copy={copy}>
      <TableFilter.Layout>
        <TableFilter.Main><Text>Lista</Text></TableFilter.Main>
        <TableFilter.Panel onClearAll={onClearAll} ariaLabel="Filtros" clearTestId="clear-all">{children}</TableFilter.Panel>
      </TableFilter.Layout>
    </TableFilter>
  );
}

const panel = (): HTMLElement => screen.getByLabelText('Filtros');
const input = (id: string): HTMLInputElement => screen.getByTestId<HTMLInputElement>(id);
const change = (id: string, value: string): void => {
  fireEvent.change(input(id), { target: { value } });
};
const shows = (id: string, value: string): Promise<void> => waitFor(() => expect(input(id)).toHaveValue(value));

describe('TableFilter (native) panel', () => {
  it('draws text given to any slot inside a Text, as React Native requires', () => {
    const slot = (name: string): React.ReactNode => <>{name} {false}{[42]}</>;
    const { container } = render(
      <TableFilter open onOpenChange={() => undefined} copy={copy}>
        {slot('raiz')}
        <TableFilter.Layout>
          {slot('layout')}
          <TableFilter.Main>{slot('lista')}</TableFilter.Main>
          <TableFilter.Panel onClearAll={() => undefined}>
            {slot('painel')}
            <TableFilter.Section title="Atributos">{slot('grupo')}</TableFilter.Section>
          </TableFilter.Panel>
        </TableFilter.Layout>
      </TableFilter>,
    );
    for (const name of ['raiz', 'layout', 'lista', 'painel', 'grupo']) {
      expect(screen.getByText(`${name} 42`)).toBeInTheDocument();
    }
    // react-native-web draws a string under a View without a word, so every text node's parent is read.
    const loose = [...container.querySelectorAll('*')].filter((node) =>
      !/css-text/.test(node.getAttribute('class') ?? '')
      && [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE));
    expect(loose.map((node) => node.outerHTML)).toEqual([]);
  });

  it('stands beside a list that stays in reach, from the compact width up', () => {
    render(<Shell />);
    expect(panel()).toHaveStyle({ width: '280px' });
    expect(panel()).not.toHaveStyle({ position: 'absolute' });
    expect(screen.getByText('Lista').closest('[aria-hidden="true"]')).toBeNull();
  });

  it('covers the list below the compact width, and takes it from a screen reader', () => {
    windowOf(PHONE);
    render(<Shell />);
    expect(panel()).toHaveStyle({ position: 'absolute', left: '0px', right: '0px' });
    expect(screen.getByText('Lista').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it.each([PHONE, DESKTOP])('is out of reach while closed, at %i', async (width) => {
    windowOf(width);
    render(<Shell open={false} />);
    expect(panel()).toHaveAttribute('aria-hidden', 'true');
    expect(panel()).toHaveStyle({ pointerEvents: 'none' });
    await waitFor(() => expect(screen.getByTestId('clear-all')).not.toBeVisible());
    expect(screen.getByText('Lista').closest('[aria-hidden="true"]')).toBeNull();
  });

  describe('while the panel slides', () => {
    // react-native-web finishes every animation at once under a test runner, so the test moves and ends each slide itself.
    let slides: { to: number; at: (value: number) => void; end: () => void; stopped: boolean }[];
    let change: (reduced: boolean) => void;
    const typed = (words: string): void => { fireEvent.change(input('kw'), { target: { value: words } }); };
    const slide = (): (typeof slides)[number] => {
      const last = slides.at(-1);
      if (!last) throw new Error('nothing slides');
      return last;
    };
    const halfWay = (): void => { act(() => slide().at(0.5)); };
    const lastEnds = (): void => { act(() => slide().end()); };
    const stopped = (): boolean => slide().stopped;
    const goingTo = (): number => slide().to;
    const count = (): number => slides.length;
    const setting = (reduced: boolean): void => { act(() => change(reduced)); };
    const press = (): void => { fireEvent.click(screen.getByRole('button', { name: 'Alternar' })); };
    const opacity = (): number => Number(getComputedStyle(panel()).opacity);
    /** `display: none` is what takes the content from the eye, the tab order and the accessibility tree together. */
    const inReach = (): boolean => {
      for (let el: Element | null = screen.getByTestId('clear-all'); el; el = el.parentElement) {
        if (getComputedStyle(el).display === 'none') return false;
      }
      return true;
    };
    const cleared = vi.fn();
    const draw = (opened = false): { unmount: () => void } => {
      function Host(): React.JSX.Element {
        const [open, setOpen] = React.useState(opened);
        const [keyword, setKeyword] = React.useState('');
        return (
          <>
            <button type="button" onClick={() => setOpen(!open)}>Alternar</button>
            <Shell open={open} onClearAll={cleared}><TableFilter.Keyword value={keyword} onChange={setKeyword} testId="kw" /></Shell>
          </>
        );
      }
      return render(<Host />);
    };
    /** Mounted, on a device that has said its motion is not reduced. */
    const mount = (opened = false): { unmount: () => void } => {
      const view = draw(opened);
      setting(false);
      return view;
    };

    beforeEach(() => {
      cleared.mockClear();
      slides = [];
      vi.spyOn(Animated, 'timing').mockImplementation((value, { toValue }) => {
        const to = Number(toValue);
        const move = (next: number): void => { (value as Animated.Value).setValue(next); };
        const next = { to, at: move, end: () => move(to), stopped: false };
        return {
          start: () => { slides.push(next); },
          stop: () => { next.stopped = true; },
        } as unknown as Animated.CompositeAnimation;
      });
      vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, listener) => {
        change = listener as unknown as (reduced: boolean) => void;
        return { remove: () => undefined } as unknown as EmitterSubscription;
      });
    });

    it('stands still, open, until the device answers, and slides from then on', async () => {
      vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
      draw(true);
      expect(count()).toBe(0);
      expect(panel()).toHaveStyle({ width: '280px' });
      await act(async () => {});
      expect(panel()).toHaveStyle({ width: '280px' });
      press();
      expect(goingTo()).toBe(0);
      halfWay();
      expect(panel()).toHaveStyle({ width: '140px' });
    });

    it.each([PHONE, DESKTOP])('takes the content away from the first frame of a close after a finished opening, at %i', (width) => {
      windowOf(width);
      mount();
      press();
      lastEnds();
      expect(inReach()).toBe(true);
      press();
      expect(inReach()).toBe(false);
      halfWay();
      expect(inReach()).toBe(false);
      lastEnds();
      expect(inReach()).toBe(false);
    });

    it.each([PHONE, DESKTOP])('takes the content away from the first frame of a close that interrupts the opening, at %i', (width) => {
      windowOf(width);
      mount();
      press();
      halfWay();
      expect(inReach()).toBe(true);
      press();
      expect(inReach()).toBe(false);
      lastEnds();
      expect(inReach()).toBe(false);
    });

    it.each([PHONE, DESKTOP])('keeps Clear all out of the tab order and the accessibility tree during a close, at %i', (width) => {
      windowOf(width);
      mount(true);
      const button = { name: copy.clearAllFilters };
      expect(screen.getByRole('button', button)).toBe(screen.getByTestId('clear-all'));
      press();
      halfWay();
      expect(screen.queryAllByRole('button', button)).toHaveLength(0);
      expect(inReach()).toBe(false);
      expect(panel()).toHaveAttribute('aria-hidden', 'true');
      expect(panel()).toHaveStyle({ pointerEvents: 'none' });
      expect(screen.getByText('Lista').closest('[aria-hidden="true"]')).toBeNull();
      expect(cleared).not.toHaveBeenCalled();
    });

    it('slides its empty frame shut beside the list, with no border', () => {
      mount(true);
      press();
      expect(Animated.timing).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, duration: 300 }));
      expect(panel()).toHaveStyle({ width: '280px', borderLeftWidth: '0px' });
      halfWay();
      expect(panel()).toHaveStyle({ width: '140px' });
      lastEnds();
      expect(panel()).toHaveStyle({ width: '0px' });
    });

    it('fades its empty sheet out over the list', () => {
      windowOf(PHONE);
      mount(true);
      press();
      expect(opacity()).toBe(1);
      halfWay();
      expect(opacity()).toBeCloseTo(0.75);
      lastEnds();
      expect(opacity()).toBe(0);
    });

    it.each([PHONE, DESKTOP])('ends open, with what was typed, after a quick open, close and open, at %i', (width) => {
      windowOf(width);
      mount();
      press();
      halfWay();
      typed('arroz');
      press();
      halfWay();
      press();
      expect(goingTo()).toBe(1);
      lastEnds();
      expect(inReach()).toBe(true);
      expect(input('kw')).toHaveValue('arroz');
      expect(panel()).not.toHaveAttribute('aria-hidden', 'true');
    });

    it.each([PHONE, DESKTOP])('leaves at once, frame and all, under reduced motion, at %i', (width) => {
      windowOf(width);
      mount(true);
      setting(true);
      const before = count();
      press();
      expect(count()).toBe(before);
      expect(inReach()).toBe(false);
      expect(width === PHONE ? opacity() : panel().style.width).toBe(width === PHONE ? 0 : '0px');
    });

    it('ends the close at once when reduced motion comes on in the middle, and slides again once it goes off', () => {
      mount(true);
      press();
      halfWay();
      setting(true);
      expect(stopped()).toBe(true);
      expect(panel()).toHaveStyle({ width: '0px' });
      setting(false);
      press();
      expect(goingTo()).toBe(1);
      expect(panel()).toHaveStyle({ width: '0px' });
      lastEnds();
      expect(panel()).toHaveStyle({ width: '280px' });
    });

    it('stops the slide of a panel that unmounts', () => {
      const { unmount } = mount(true);
      press();
      unmount();
      expect(stopped()).toBe(true);
    });
  });

  it('follows the window through open and closed, and lets go of it at the end', () => {
    vi.mocked(ReactNative.useWindowDimensions).mockRestore(); // the real hook: its state and its listener are the point
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const added = vi.spyOn(Dimensions, 'addEventListener');
    const removed = vi.spyOn(Dimensions as unknown as { removeEventListener: () => void }, 'removeEventListener');
    const { rerender, unmount } = render(<Shell open={false} />);
    rerender(<Shell />);
    rerender(<Shell open={false} />);
    unmount();
    expect(errors.mock.calls.filter(([message]) => /Hooks/.test(String(message)))).toEqual([]);
    expect(added).toHaveBeenCalled();
    expect(removed).toHaveBeenCalledTimes(added.mock.calls.length);
  });

  it('clears every filter', () => {
    const onClearAll = vi.fn();
    render(<Shell onClearAll={onClearAll} />);
    fireEvent.click(screen.getByRole('button', { name: copy.clearAllFilters }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('refuses a part outside the root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<TableFilter.Main>x</TableFilter.Main>)).toThrow(/inside <TableFilter>/);
  });
});

describe('TableFilter (native) and the back button', () => {
  it('closes the covering panel, and leaves Back alone once closed', () => {
    windowOf(PHONE);
    const remove = vi.fn();
    const add = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const onOpenChange = vi.fn();
    const { rerender } = render(<Shell onOpenChange={onOpenChange} />);
    const back = add.mock.calls[0]?.[1] as () => boolean;
    expect(back()).toBe(true);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    rerender(<Shell open={false} onOpenChange={onOpenChange} />);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('does not listen while the panel stands beside the list', () => {
    const add = vi.spyOn(BackHandler, 'addEventListener');
    render(<Shell />);
    expect(add).not.toHaveBeenCalled();
  });
});

describe('TableFilter (native) under the soft keyboard', () => {
  /** react-native-web builds one observer for every `onLayout`, on first use; jsdom has none. */
  const layout: { notify?: ResizeObserverCallback } = {};
  class LayoutObserver {
    constructor(notify: ResizeObserverCallback) {
      layout.notify = notify;
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  const layOutAgain = (target: HTMLElement): void => {
    act(() => layout.notify?.([{ target } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  };
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('ends where the keyboard starts, and takes the room back after', async () => {
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => undefined } as EmitterSubscription;
    });
    let height = 680;
    vi.spyOn(UIManager, 'measureInWindow').mockImplementation((_node, done) => done(0, 120, 390, height));
    windowOf(PHONE);
    render(<Shell />);
    act(() => listeners.get('keyboardDidShow')?.({ endCoordinates: { screenX: 0, screenY: 500, width: 390, height: 300 } } as KeyboardEvent));
    expect(panel()).toHaveStyle({ paddingBottom: '300px' });
    // The panel is laid out again while the keyboard stays up, as when a bar opens under it.
    height = 600;
    layOutAgain(panel());
    await waitFor(() => expect(panel()).toHaveStyle({ paddingBottom: '220px' }));
    act(() => listeners.get('keyboardDidHide')?.({} as KeyboardEvent));
    expect(panel()).toHaveStyle({ paddingBottom: '0px' });
  });
});

describe('TableFilter.Keyword (native)', () => {
  const setup = (value = ''): { onChange: ReturnType<typeof vi.fn>; show: (next: string, open?: boolean) => void } => {
    const onChange = vi.fn();
    const view = (next: string, open = true): React.JSX.Element => (
      <Shell open={open}><TableFilter.Keyword value={next} onChange={onChange} label="Palavra-chave" testId="kw" /></Shell>
    );
    const { rerender } = render(view(value));
    return { onChange, show: (next, open) => rerender(view(next, open)) };
  };

  it('commits on blur and never on a keystroke', () => {
    const { onChange } = setup();
    expect(screen.getByRole('textbox', { name: 'Palavra-chave' })).toBe(input('kw'));
    change('kw', 'arroz');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input('kw'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('arroz');
  });

  it('commits on Enter, and not a value it already has', () => {
    const { onChange, show } = setup();
    change('kw', 'arroz');
    fireEvent.keyDown(input('kw'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('arroz');
    show('arroz');
    fireEvent.blur(input('kw'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('keeps its Enter from a form around, as on the web', () => {
    const onSend = vi.fn();
    const onChange = vi.fn();
    render(<BoxForm onSend={onSend}><Shell><TableFilter.Keyword label="Palavra-chave" value="" onChange={onChange} testId="kw" /></Shell></BoxForm>);
    change('kw', 'arroz');
    fireEvent.keyDown(input('kw'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('arroz');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('empties at once from its clear button, which keeps the field from blurring first', () => {
    const { onChange } = setup('arroz');
    const clear = screen.getByRole('button', { name: copy.clearKeyword });
    expect(clear).toBe(screen.getByTestId('kw-clear'));
    expect(fireEvent.mouseDown(clear)).toBe(false);
    fireEvent.click(clear);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
    expect(input('kw').value).toBe('');
    expect(screen.queryAllByTestId('kw-clear')).toHaveLength(0);
  });

  it('takes a value changed from outside over the draft', () => {
    const { show } = setup('arroz');
    change('kw', 'arroz inte');
    show('feijão');
    expect(input('kw').value).toBe('feijão');
  });

  it('commits its draft when the panel closes under it', () => {
    const { onChange, show } = setup();
    // A focused field answers blur() with the event; the one here was never focused, so the test sends it.
    vi.spyOn(input('kw'), 'blur').mockImplementation(() => { fireEvent.blur(input('kw')); });
    change('kw', 'arroz');
    show('', false);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('arroz');
  });
});

/** A finger on a button does not blur a text field, so no test here sends a blur before the press. */
describe('TableFilter (native) drafts under a finger', () => {
  const commits = vi.fn();
  function Shop({ open, keyword: startKeyword = '', range = {} }: { open?: boolean; keyword?: string; range?: TableFilterRange }): React.JSX.Element {
    const [keyword, setKeyword] = React.useState(startKeyword);
    const [price, setPrice] = React.useState(range);
    const [drinks, setDrinks] = React.useState(false);
    return (
      <Shell open={open} onClearAll={() => { setKeyword(''); setPrice({}); }}>
        <TableFilter.Keyword value={keyword} onChange={(next) => { commits(next); setKeyword(next); }} testId="kw" />
        <TableFilter.CheckboxField
          label="Categoria"
          options={[{ value: 'drinks', label: 'Bebidas' }]}
          selected={new Set(drinks ? ['drinks'] : [])}
          onToggle={(_value, checked) => setDrinks(checked)}
          testId="cat"
        />
        <TableFilter.RangeField label="Preço" value={price} onChange={(next) => { commits(next); setPrice(next); }} testId="price" />
      </Shell>
    );
  }
  const clearAll = (): void => { fireEvent.click(screen.getByTestId('clear-all')); };
  beforeEach(() => commits.mockClear());

  it.each(['', 'arroz'])('clears a keyword that was typed over "%s" and never committed, for good', async (keyword) => {
    render(<Shop keyword={keyword} />);
    change('kw', 'arroz inte');
    clearAll();
    await shows('kw', '');
    fireEvent.blur(input('kw'));
    expect(input('kw')).toHaveValue('');
    expect(commits).not.toHaveBeenCalled();
  });

  it('commits nothing when the panel closes after a clear', async () => {
    const { rerender } = render(<Shop />);
    const blur = vi.spyOn(input('kw'), 'blur').mockImplementation(() => { fireEvent.blur(input('kw')); });
    change('kw', 'arroz');
    clearAll();
    rerender(<Shop open={false} />);
    expect(blur).toHaveBeenCalledTimes(1);
    await shows('kw', '');
    expect(commits).not.toHaveBeenCalled();
  });

  it('clears the text of a bound that is no number yet', async () => {
    render(<Shop range={{ min: 5 }} />);
    change('price-max', '-');
    await shows('price-max', '-');
    const typed = commits.mock.calls.length;
    clearAll();
    await shows('price-min', '');
    await shows('price-max', '');
    fireEvent.blur(input('price-max'));
    expect(commits).toHaveBeenCalledTimes(typed);
  });

  it('clears the text of a min bound that is no number yet', async () => {
    render(<Shop />);
    change('price-min', '-');
    await shows('price-min', '-');
    clearAll();
    await shows('price-min', '');
  });

  it('commits nothing when the panel closes over a bound after a clear', async () => {
    const { rerender } = render(<Shop range={{ min: 5 }} />);
    const blur = vi.spyOn(input('price-max'), 'blur').mockImplementation(() => { fireEvent.blur(input('price-max')); });
    change('price-max', '-');
    await shows('price-max', '-');
    const typed = commits.mock.calls.length;
    clearAll();
    rerender(<Shop open={false} />);
    expect(blur).toHaveBeenCalledTimes(1);
    await shows('price-min', '');
    await shows('price-max', '');
    expect(commits).toHaveBeenCalledTimes(typed);
  });

  it('takes the alert of an inverted range away', async () => {
    render(<Shop range={{ min: 9, max: 3 }} />);
    expect(screen.getByRole('alert')).toBe(screen.getByTestId('price-error'));
    clearAll();
    await waitFor(() => expect(screen.queryAllByRole('alert')).toHaveLength(0));
    expect(input('price-min')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('clears again what was typed after a clear', async () => {
    render(<Shop />);
    for (const words of ['arroz', 'feijão']) {
      change('kw', words);
      await shows('kw', words);
      clearAll();
      await shows('kw', '');
    }
    fireEvent.blur(input('kw'));
    expect(commits).not.toHaveBeenCalled();
  });

  it('leaves empty fields empty, and commits nothing', async () => {
    render(<Shop />);
    clearAll();
    for (const id of ['kw', 'price-min', 'price-max']) {
      await shows(id, '');
      fireEvent.blur(input(id));
      expect(input(id)).toHaveValue('');
    }
    expect(commits).not.toHaveBeenCalled();
  });

  it('commits a keyword typed after a clear', async () => {
    render(<Shop keyword="arroz" />);
    clearAll();
    await shows('kw', '');
    change('kw', 'feijão');
    fireEvent.blur(input('kw'));
    expect(commits).toHaveBeenCalledExactlyOnceWith('feijão');
    await shows('kw', 'feijão');
  });

  it('ends empty when the host clears its values later than the press', async () => {
    const onChange = vi.fn();
    const view = (keyword: string, range: TableFilterRange): React.JSX.Element => (
      <Shell>
        <TableFilter.Keyword value={keyword} onChange={onChange} testId="kw" />
        <TableFilter.RangeField label="Preço" value={range} onChange={() => undefined} testId="price" />
      </Shell>
    );
    const { rerender } = render(view('arroz', { min: 5 }));
    change('kw', 'arroz inte');
    clearAll();
    fireEvent.blur(input('kw'));
    rerender(view('', {}));
    await shows('kw', '');
    await shows('price-min', '');
    fireEvent.blur(input('kw'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves a bound's text alone when the keyword's own button clears it", async () => {
    render(<Shop />);
    change('price-min', '-');
    change('kw', 'arroz');
    fireEvent.click(screen.getByTestId('kw-clear'));
    await shows('kw', '');
    expect(input('price-min')).toHaveValue('-');
  });

  it('reaches a keyword inside a section', async () => {
    const onChange = vi.fn();
    render(
      <Shell>
        <TableFilter.Section title="Atributos">
          <TableFilter.Keyword value="" onChange={onChange} testId="kw" />
        </TableFilter.Section>
      </Shell>,
    );
    change('kw', 'arroz');
    clearAll();
    await shows('kw', '');
    fireEvent.blur(input('kw'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps what a host does not clear', async () => {
    const onChange = vi.fn();
    render(<Shell><TableFilter.Keyword value="arroz" onChange={onChange} testId="kw" /></Shell>);
    change('kw', 'arroz inte');
    clearAll();
    await shows('kw', 'arroz');
    fireEvent.blur(input('kw'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('drops an uncommitted keyword from its own clear button', async () => {
    render(<Shop />);
    change('kw', 'arroz');
    fireEvent.click(screen.getByTestId('kw-clear'));
    await shows('kw', '');
    fireEvent.blur(input('kw'));
    expect(commits).not.toHaveBeenCalled();
  });

  it('keeps an uncommitted keyword while an option is toggled, and commits it once', async () => {
    render(<Shop />);
    change('kw', 'arroz');
    fireEvent.click(screen.getByTestId('cat-drinks'));
    await waitFor(() => expect(screen.getByTestId('cat-drinks')).toBeChecked());
    expect(input('kw')).toHaveValue('arroz');
    expect(commits).not.toHaveBeenCalled();
    fireEvent.blur(input('kw'));
    expect(commits).toHaveBeenCalledExactlyOnceWith('arroz');
  });
});

describe('TableFilter.Section and CheckboxField (native)', () => {
  it('titles a section, and toggles an option from its words', () => {
    const onToggle = vi.fn();
    render(
      <Shell>
        <TableFilter.Section title="Atributos">
          <TableFilter.CheckboxField
            label="Categoria"
            options={[{ value: 'drinks', label: 'Bebidas', count: 12 }, { value: 'snacks', label: 'Petiscos' }]}
            selected={new Set(['drinks'] as const)}
            onToggle={onToggle}
            testId="cat"
          />
        </TableFilter.Section>
      </Shell>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Atributos' })).toBeInTheDocument();
    const drinks = screen.getByRole('checkbox', { name: 'Bebidas (12)' });
    expect(drinks).toBe(screen.getByTestId('cat-drinks'));
    expect(drinks).toBeChecked();
    fireEvent.click(drinks);
    expect(onToggle).toHaveBeenLastCalledWith('drinks', false);
    const snacks = screen.getByRole('checkbox', { name: 'Petiscos' });
    expect(snacks).not.toBeChecked();
    fireEvent.click(screen.getByText('Petiscos'));
    expect(onToggle).toHaveBeenLastCalledWith('snacks', true);
    fireEvent.keyDown(snacks, { key: ' ' });
    expect(onToggle).toHaveBeenCalledTimes(3);
  });

  it('toggles an option once for a held Space, not on every key repeat', () => {
    const toggled = vi.fn();
    function Held(): React.JSX.Element {
      const [selected, setSelected] = React.useState<ReadonlySet<'snacks'>>(new Set());
      return (
        <Shell>
          <TableFilter.CheckboxField
            label="Categoria"
            options={[{ value: 'snacks', label: 'Petiscos' }]}
            selected={selected}
            onToggle={(value, checked) => {
              toggled(value, checked);
              setSelected(checked ? new Set([value]) : new Set());
            }}
          />
        </Shell>
      );
    }
    render(<Held />);
    const snacks = screen.getByRole('checkbox', { name: 'Petiscos' });
    fireEvent.keyDown(snacks, { key: ' ' });
    fireEvent.keyDown(snacks, { key: ' ', repeat: true });
    fireEvent.keyDown(snacks, { key: ' ', repeat: true });
    fireEvent.keyDown(snacks, { key: ' ', repeat: true });
    fireEvent.keyUp(snacks, { key: ' ' });
    expect(toggled).toHaveBeenCalledTimes(1);
    expect(toggled).toHaveBeenLastCalledWith('snacks', true);
    expect(snacks).toBeChecked();
    fireEvent.keyDown(snacks, { key: ' ' });
    fireEvent.keyUp(snacks, { key: ' ' });
    expect(toggled).toHaveBeenCalledTimes(2);
    expect(snacks).not.toBeChecked();
  });
});

describe('TableFilter.RangeField (native)', () => {
  const onChange = vi.fn();
  function Price({ start = {}, open }: { start?: TableFilterRange; open?: boolean }): React.JSX.Element {
    const [value, setValue] = React.useState(start);
    return (
      <Shell open={open} onClearAll={() => setValue({})}>
        <TableFilter.RangeField
          label="Preço"
          unit="R$"
          value={value}
          onChange={(next) => { onChange(next); setValue(next); }}
          testId="price"
        />
      </Shell>
    );
  }
  beforeEach(() => onChange.mockClear());

  it("has no `step` in its props, which only the web's stepper reads", () => {
    expectTypeOf<TableFilterRangeFieldProps>().not.toHaveProperty('step');
    expectTypeOf<React.ComponentProps<typeof TableFilter.RangeField>>().not.toHaveProperty('step');
  });

  it('names both ends, and hands over numbers', async () => {
    render(<Price />);
    expect(screen.getByText('Preço (R$)')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Preço Mínimo' })).toHaveAttribute('placeholder', 'Mínimo');
    expect(screen.getByRole('textbox', { name: 'Preço Máximo' })).toBe(input('price-max'));
    change('price-min', '10');
    change('price-max', '20');
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ min: 10, max: 20 }));
    change('price-min', '');
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ min: undefined, max: 20 }));
  });

  it('keeps a number on its way, comma included, and drops what is none', async () => {
    render(<Price />);
    change('price-min', '1,');
    await shows('price-min', '1,');
    change('price-min', '1,5');
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ min: 1.5 }));
    fireEvent.blur(input('price-min'));
    await shows('price-min', '1,5');
    change('price-max', '-');
    await shows('price-max', '-');
    fireEvent.blur(input('price-max'));
    await shows('price-max', '');
  });

  it('follows a clear from outside', async () => {
    render(<Price start={{ min: 3, max: 9 }} />);
    await shows('price-min', '3');
    fireEvent.click(screen.getByTestId('clear-all'));
    await shows('price-min', '');
    await shows('price-max', '');
  });

  it('gives the keyboard back when the panel closes over a bound', () => {
    const { rerender } = render(<Price />);
    const blur = vi.spyOn(input('price-max'), 'blur');
    expect(blur).not.toHaveBeenCalled();
    rerender(<Price open={false} />);
    expect(blur).toHaveBeenCalledTimes(1);
  });

  it('announces an inverted range', async () => {
    render(<Price start={{ min: 9 }} />);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    change('price-max', '3');
    await waitFor(() => expect(screen.getByRole('alert')).toBe(screen.getByTestId('price-error')));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.invalidRange);
    expect(input('price-min')).toHaveAttribute('aria-invalid', 'true');
  });
});
