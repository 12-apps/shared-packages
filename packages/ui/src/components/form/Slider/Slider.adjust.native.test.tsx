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
