/**
 * A native `Button` that waits, in a browser: `disabled` would drop the focus
 * to the page the moment it starts, so it only says it is off, as the web's does.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform, type View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { FormHoldProvider, useFormHold } from '../FormHold/FormHold';

type Wait = Partial<ButtonProps> & { held?: boolean };

function Upload({ held }: { held: boolean }): null {
  useFormHold('photo', held);
  return null;
}

const view = ({ held = false, ...props }: Wait = {}): React.JSX.Element => (
  <UiProvider>
    <FormHoldProvider>
      <Upload held={held} />
      <Button dataTestId="save" {...props}>
        Salvar
      </Button>
    </FormHoldProvider>
  </UiProvider>
);
const save = (): HTMLElement => screen.getByTestId('save');
/** Through the prototype: the flakiness lint crashes on `act(() => x.focus())` (as `Tabs`' tests say). */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

/** The ways to press it: each one's start and its release. A mouse is told of its start 50ms after it. */
const BY = {
  'a held mouse': {
    down: () => {
      fireEvent.mouseDown(save(), { button: 0, buttons: 1 });
      act(() => void vi.advanceTimersByTime(100));
    },
    up: () => fireEvent.mouseUp(save()),
  },
  mouse: { down: () => fireEvent.mouseDown(save(), { button: 0, buttons: 1 }), up: () => fireEvent.mouseUp(save()) },
  Enter: { down: () => fireEvent.keyDown(save(), { key: 'Enter' }), up: () => fireEvent.keyUp(save(), { key: 'Enter' }) },
  Space: { down: () => fireEvent.keyDown(save(), { key: ' ' }), up: () => fireEvent.keyUp(save(), { key: ' ' }) },
};
const WAYS = ['a held mouse', 'mouse', 'Enter', 'Space'] as const;

const WAITS: [string, Wait][] = [
  ['progress', { progress: { fraction: 0.4, label: 'Enviando' } }],
  ['loading', { loading: true }],
  ['loading with the usual disabled beside it', { loading: true, disabled: true }],
  ['a submit held by its form', { type: 'submit', held: true }],
];

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Button that waits (native, in a browser)', () => {
  it.each(WAITS)('keeps the focus and its tab stop, and says it is off: %s', async (_name, wait) => {
    const { rerender } = render(view({ type: wait.type }));
    focusOn(save());
    rerender(view(wait));
    expect(save()).toBeEnabled();
    expect(save()).toHaveAttribute('tabindex', '0');
    await waitFor(() => expect(save()).toHaveFocus());
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    expect(save()).toHaveStyle({ cursor: 'default' });
    rerender(view({ type: wait.type }));
    expect(save()).not.toHaveAttribute('aria-disabled');
    await waitFor(() => expect(save()).toHaveFocus());
  });

  it.each(WAITS)('takes no press of any kind, and gives no release of one: %s', (_name, wait) => {
    vi.useFakeTimers();
    const press = { onClick: vi.fn(), onPress: vi.fn(), onPressIn: vi.fn(), onPressOut: vi.fn(), onLongPress: vi.fn() };
    const around = vi.fn();
    render(<div onClick={around}>{view({ ...wait, ...press })}</div>);
    fireEvent.click(save());
    for (const { down, up } of Object.values(BY)) {
      down();
      act(() => void vi.advanceTimersByTime(1000));
      up();
    }
    for (const heard of [...Object.values(press), around]) expect(heard).not.toHaveBeenCalled();
  });

  it.each(WAYS)('gives the release of a press begun before it waits, by %s', (way) => {
    vi.useFakeTimers();
    const press = { onPressIn: vi.fn(), onPressOut: vi.fn() };
    const { rerender } = render(view(press));
    BY[way].down();
    rerender(view({ ...press, loading: true }));
    expect(press.onPressOut).not.toHaveBeenCalled();
    BY[way].up();
    expect(press.onPressIn).toHaveBeenCalledTimes(1);
    expect(press.onPressOut).toHaveBeenCalledTimes(1);
  });

  it.each(WAYS)('gives no release of a press begun while it waited, and hears the next one, by %s', (way) => {
    vi.useFakeTimers();
    const press = { onPressIn: vi.fn(), onPressOut: vi.fn() };
    const { rerender } = render(view({ ...press, loading: true }));
    BY[way].down();
    rerender(view(press));
    BY[way].up();
    expect(press.onPressOut).not.toHaveBeenCalled();
    BY[way].down();
    BY[way].up();
    expect(press.onPressIn).toHaveBeenCalledTimes(1);
    expect(press.onPressOut).toHaveBeenCalledTimes(1);
  });

  it('gives the long press of a press begun before it waits', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { rerender } = render(view({ onLongPress }));
    BY.mouse.down();
    rerender(view({ onLongPress, loading: true }));
    act(() => void vi.advanceTimersByTime(1000));
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('still takes the click of a long press, with no long press of the caller', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(view({ onClick }));
    BY.mouse.down();
    act(() => void vi.advanceTimersByTime(1000));
    BY.mouse.up();
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('still asks the caller who takes a touch', () => {
    const onStartShouldSetResponderCapture = vi.fn(() => false);
    render(view({ onStartShouldSetResponderCapture }));
    BY.mouse.down();
    expect(onStartShouldSetResponderCapture).toHaveBeenCalledTimes(1);
  });

  it.each(WAITS)('hears no pointer come over it, nor leave: %s', (_name, wait) => {
    const hover = { onHoverIn: vi.fn(), onHoverOut: vi.fn() };
    const { rerender } = render(view({ ...wait, ...hover }));
    fireEvent.mouseEnter(save());
    rerender(view({ type: wait.type, ...hover }));
    fireEvent.mouseLeave(save());
    for (const heard of Object.values(hover)) expect(heard).not.toHaveBeenCalled();
    fireEvent.mouseEnter(save());
    expect(hover.onHoverIn).toHaveBeenCalledTimes(1);
  });

  it('gives the leave of a pointer that was over it before it waits', () => {
    const hover = { onHoverIn: vi.fn(), onHoverOut: vi.fn() };
    const { rerender } = render(view(hover));
    fireEvent.mouseEnter(save());
    rerender(view({ ...hover, loading: true }));
    fireEvent.mouseLeave(save());
    expect(hover.onHoverIn).toHaveBeenCalledTimes(1);
    expect(hover.onHoverOut).toHaveBeenCalledTimes(1);
  });

  it('reads the style of the caller at rest under a press and a pointer', () => {
    vi.useFakeTimers();
    const style = vi.fn(() => null);
    render(view({ loading: true, style }));
    fireEvent.mouseEnter(save());
    BY['a held mouse'].down();
    expect(style).not.toHaveBeenCalledWith(expect.objectContaining({ pressed: true }));
    expect(style).not.toHaveBeenCalledWith(expect.objectContaining({ hovered: true }));
  });

  it('keeps the ink of its label under a press while its form holds it', () => {
    vi.useFakeTimers();
    // A theme whose pressed ink is not its resting one, as `Button.native.test.tsx` holds.
    const theme = createUiTheme({ contrast: { text: 3 } });
    render(<UiProvider theme={theme}>{view({ type: 'submit', held: true, variant: 'outline', color: 'warning' })}</UiProvider>);
    const label = screen.getByText('Salvar');
    const { color } = getComputedStyle(label);
    BY['a held mouse'].down();
    expect(getComputedStyle(label).color).toBe(color);
  });

  it('is still said off when it goes from waiting to disabled, and back', () => {
    const { rerender } = render(view({ loading: true }));
    rerender(view({ disabled: true }));
    expect(save()).toBeDisabled();
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    rerender(view({ loading: true }));
    expect(save()).toBeEnabled();
    expect(save()).toHaveAttribute('aria-disabled', 'true');
  });

  it('gives its node to the ref of the caller', () => {
    const ref = React.createRef<View>();
    const { unmount } = render(
      <Button ref={ref} dataTestId="save" loading>
        Salvar
      </Button>,
    );
    expect(ref.current).toBe(save());
    unmount();
    expect(ref.current).toBeNull();
  });

  it('is the one tab stop inside a Tooltip', () => {
    render(
      <UiProvider>
        <PortalHost>
          <Tooltip title="Aguarde o envio" dataTestId="tip">
            <Button dataTestId="save" loading>
              Salvar
            </Button>
          </Tooltip>
        </PortalHost>
      </UiProvider>,
    );
    expect(document.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(save()).toHaveAttribute('tabindex', '0');
  });
});

describe('Button that waits (native, on a device)', () => {
  it.each(['ios', 'android'] as const)('is disabled on %s, where that is what a screen reader is told', (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    render(view({ loading: true }));
    expect(save()).toBeDisabled();
  });
});
