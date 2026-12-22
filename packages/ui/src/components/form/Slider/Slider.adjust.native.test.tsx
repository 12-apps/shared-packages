/**
 * The adjust gesture of a screen reader, on the native Slider's thumbs.
 * react-native-web drops accessibility actions, so nothing of them reaches the
 * DOM: the props each thumb hands its `View` are read here instead.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { AccessibilityActionEvent } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Slider } from './Slider.native';
import { focusOn, type FocusTarget } from '../../../platform/focus-on.native';

const views: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const View = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    views.push(props);
    return React.createElement(actual.View as React.ElementType, { ...props, ref });
  });
  return { ...actual, View };
});

afterEach(() => {
  views.length = 0;
});

/** What the platform does when the reader swipes up or down on the thumb named `label`. */
function adjust(label: string, actionName: 'increment' | 'decrement'): void {
  const props = views.filter((view) => view.role === 'slider' && view['aria-label'] === label).at(-1);
  const onAction = props?.onAccessibilityAction as (event: AccessibilityActionEvent) => void;
  act(() => onAction({ nativeEvent: { actionName } } as AccessibilityActionEvent));
}
const shown = (): Array<string | null> =>
  screen.getAllByRole('slider').map((thumb) => thumb.getAttribute('aria-valuenow'));

describe('Slider (native) adjust gesture', () => {
  it('moves the value one step, and reports and commits it', () => {
    const onChange = vi.fn();
    const onChangeCommitted = vi.fn();
    render(<Slider label="Volume" defaultValue={50} step={5} {...{ onChange, onChangeCommitted }} />);
    adjust('Volume', 'increment');
    expect(shown()).toEqual(['55']);
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 55, 0);
    expect(onChangeCommitted).toHaveBeenLastCalledWith(expect.anything(), 55);
    adjust('Volume', 'decrement');
    adjust('Volume', 'decrement');
    expect(shown()).toEqual(['45']);
  });

  it('moves only the end of a range the reader is on', () => {
    const names = ['Preço mínimo', 'Preço máximo'];
    render(<Slider defaultValue={[20, 80]} getAriaLabel={(index) => names[index] ?? ''} />);
    adjust('Preço máximo', 'decrement');
    expect(shown()).toEqual(['20', '79']);
  });

  it('moves nothing while disabled', () => {
    const onChange = vi.fn();
    render(<Slider label="Volume" defaultValue={50} disabled onChange={onChange} />);
    adjust('Volume', 'increment');
    expect(shown()).toEqual(['50']);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('stays on the end it is adjusting when that end passes the other', async () => {
    const names = ['Preço mínimo', 'Preço máximo'];
    render(<Slider defaultValue={[59, 60]} getAriaLabel={(index) => names[index] ?? ''} />);
    adjust('Preço mínimo', 'increment');
    expect(shown()).toEqual(['60', '60']);
    adjust('Preço mínimo', 'increment');
    expect(shown()).toEqual(['60', '61']);
    const reader = screen.getByRole('slider', { name: 'Preço máximo' });
    await waitFor(() => expect(reader).toHaveFocus());
    adjust('Preço máximo', 'increment');
    expect(shown()).toEqual(['60', '62']);
    // And back down through it, the other way round.
    for (let step = 0; step < 3; step += 1) adjust(document.activeElement?.getAttribute('aria-label') ?? '', 'decrement');
    expect(shown()).toEqual(['59', '60']);
  });

  it('counts each step from the value the host gave, also after it refused one', () => {
    const onChange = vi.fn();
    const Capped = (): React.JSX.Element => {
      const [value, setValue] = React.useState(50);
      return (
        <Slider
          label="Teto"
          value={value}
          onChange={(_event, next) => {
            onChange(next);
            setValue(Math.min(50, Number(next)));
          }}
        />
      );
    };
    render(<Capped />);
    for (let step = 0; step < 3; step += 1) adjust('Teto', 'increment');
    expect(onChange.mock.calls).toEqual([[51], [51], [51]]);
    adjust('Teto', 'decrement');
    expect(onChange).toHaveBeenLastCalledWith(49);
    for (let step = 0; step < 4; step += 1) fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(100);
    adjust('Teto', 'decrement');
    expect(onChange).toHaveBeenLastCalledWith(49);
  });
});

type Pair = [number, number];
/** When a host puts the value it was handed on the screen. */
const LATER = {
  // eslint-disable-next-line test-flakiness/no-unconditional-wait -- the host's own delay; the tests wait on what it shows
  'a timer': (apply: () => void) => void setTimeout(apply, 5),
  'a promise': (apply: () => void) => void Promise.resolve().then(apply),
  'a transition': (apply: () => void) => React.startTransition(apply),
} as const;
type Later = keyof typeof LATER;
const LATE_HOSTS = Object.keys(LATER) as Later[];

/** A step from the end that has the focus, or from end `first` before any has it. */
const press = (key: string, first = 0) => (): void =>
  void fireEvent.keyDown(focused() ?? (ends()[first] as HTMLElement), { key });
const swipe = (action: 'increment' | 'decrement', first = 0) => (): void =>
  adjust((focused() ?? ends()[first])?.getAttribute('aria-label') ?? '', action);
const ends = (): HTMLElement[] => screen.getAllByRole('slider');
const focused = (): HTMLElement | undefined => ends().find((end) => end === document.activeElement);

/** A range whose host answers later, with `answer`; `asked` hears what each step asked for. */
function renderLate(later: Later, start: Pair, { step = 1, answer = (next: Pair): Pair => next } = {}) {
  const asked = vi.fn();
  const answered = vi.fn();
  const Host = (): React.JSX.Element => {
    const [value, setValue] = React.useState<Pair>(start);
    return (
      <Slider
        value={value}
        step={step}
        getAriaLabel={(index) => `Ponta ${index}`}
        onChange={(_event, next) => {
          asked(next);
          LATER[later](() => {
            setValue([...answer(next as Pair)]);
            answered();
          });
        }}
      />
    );
  };
  render(<Host />);
  return { asked, answered };
}
/** Steps once from the end in use, and waits for the host's answer and for the focus. */
async function stepTo(step: () => void, values: string[], end?: number): Promise<void> {
  step();
  await waitFor(() => expect(shown()).toEqual(values));
  if (end !== undefined) await waitFor(() => expect(ends()[end]).toHaveFocus());
}

describe('Slider (native) under a host that answers later', () => {
  describe.each(LATE_HOSTS)('after %s', (later) => {
    it.each([
      ['a key', press('ArrowRight')],
      ['the adjust gesture', swipe('increment')],
    ])('goes on raising the same end past the other with %s', async (_with, up) => {
      renderLate(later, [40, 41]);
      await stepTo(up, ['41', '41']);
      await stepTo(up, ['41', '42'], 1);
      await stepTo(up, ['41', '43'], 1);
      await stepTo(up, ['41', '44'], 1);
    });

    it.each([
      ['a key', press('ArrowLeft', 1)],
      ['the adjust gesture', swipe('decrement', 1)],
    ])('goes on lowering the same end past the other with %s', async (_with, down) => {
      renderLate(later, [40, 41], { step: 2 });
      await stepTo(down, ['39', '40'], 0);
      await stepTo(down, ['37', '40'], 0);
      await stepTo(down, ['35', '40'], 0);
    });

    it.each([
      ['a key', press('ArrowRight')],
      ['the adjust gesture', swipe('increment')],
    ])('goes on raising the same end with %s when the host rounds the value', async (_with, up) => {
      const nearest = (next: Pair): Pair => [Math.round(next[0] / 5) * 5, Math.round(next[1] / 5) * 5];
      renderLate(later, [40, 45], { step: 3, answer: nearest });
      await stepTo(up, ['45', '45']);
      await stepTo(up, ['45', '50'], 1);
      await stepTo(up, ['45', '55'], 1);
    });

    it.each([
      ['a key', press('ArrowRight')],
      ['the adjust gesture', swipe('increment')],
    ])('moves the focus with %s, as the web does, when the swap is refused', async (_with, up) => {
      const { asked, answered } = renderLate(later, [50, 50], { answer: () => [50, 50] });
      for (let step = 1; step <= 2; step += 1) {
        up();
        await waitFor(() => expect(answered).toHaveBeenCalledTimes(step));
        expect(shown()).toEqual(['50', '50']);
        await waitFor(() => expect(ends()[1]).toHaveFocus());
      }
      expect(asked.mock.calls).toEqual([[[50, 51]], [[50, 51]]]);
    });
  });

  /** The slider beside another control. */
  const held = (value: Pair): React.JSX.Element => (
    <>
      <Slider value={value} getAriaLabel={(index) => `Ponta ${index}`} />
      <button type="button">Outro</button>
    </>
  );
  const other = (): HTMLElement => screen.getByRole('button', { name: 'Outro' });
  const goTo = (target: HTMLElement): void => act(() => focusOn(target as unknown as FocusTarget));

  it.each([
    ['a key', press('ArrowRight')],
    ['the adjust gesture', swipe('increment')],
  ])('moves the focus at %s, and never for a change the host makes after it', async (_with, up) => {
    const { rerender } = render(held([50, 50]));
    up();
    await waitFor(() => expect(ends()[1]).toHaveFocus());
    goTo(ends()[0] as HTMLElement);
    for (const value of [[20, 80], [50, 51], [51, 51], [50, 50]] as Pair[]) {
      rerender(held(value));
      await waitFor(() => expect(ends()[0]).toHaveFocus());
    }
  });

  it.each([
    ['a key', press('ArrowRight')],
    ['the adjust gesture', swipe('increment')],
  ])('does not take the focus back after %s once the person has left the thumb', async (_with, up) => {
    const { rerender } = render(held([50, 50]));
    up();
    goTo(other());
    for (const value of [[50, 51], [50, 52]] as Pair[]) {
      rerender(held(value));
      await waitFor(() => expect(other()).toHaveFocus());
    }
  });

  it.each([300, 1500])('leaves the focus on the control the reader went to when the host answers after %s ms', async (delay) => {
    vi.useFakeTimers();
    const Late = (): React.JSX.Element => {
      const [value, setValue] = React.useState<Pair>([40, 40]);
      // eslint-disable-next-line test-flakiness/no-unconditional-wait -- the host's own delay, on a fake clock
      const answer = (next: Pair): void => void setTimeout(() => setValue(next), delay);
      return (
        <>
          <Slider value={value} getAriaLabel={(index) => `Ponta ${index}`} onChange={(_event, next) => answer(next as Pair)} />
          <button type="button">Outro</button>
        </>
      );
    };
    render(<Late />);
    adjust('Ponta 0', 'increment');
    goTo(other());
    act(() => vi.advanceTimersByTime(delay));
    vi.useRealTimers();
    expect(shown()).toEqual(['40', '41']);
    await waitFor(() => expect(other()).toHaveFocus());
  });

  it('counts a step on one end from the values the host gave while a step on the other one waits', () => {
    const asked = vi.fn();
    render(<Slider value={[40, 60]} getAriaLabel={(index) => `Ponta ${index}`} onChange={(_event, next) => asked(next)} />);
    adjust('Ponta 0', 'increment');
    adjust('Ponta 1', 'increment');
    expect(asked.mock.calls).toEqual([[[41, 60]], [[40, 61]]]);
  });

  it('gives the focus to the first of two equal ends at a limit, as the web does, though nothing moves', async () => {
    const { rerender } = render(held([100, 100]));
    fireEvent.keyDown(ends()[1] as HTMLElement, { key: 'End' });
    rerender(held([100, 100]));
    await waitFor(() => expect(ends()[0]).toHaveFocus());
  });
});
