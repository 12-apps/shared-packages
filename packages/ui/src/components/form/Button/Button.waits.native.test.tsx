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
import { FormScopeProvider } from '../../../platform/form-scope.native';
import { UiProvider } from '../../../provider/UiProvider.native';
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
/** The end of each press with the click a browser gives of it, unless told not to. Only a pointer's counts its clicks. */
const CLICK = {
  Mouse: () => {
    BY.mouse.up();
    fireEvent.click(save(), { detail: 1 });
  },
  Space: () => {
    if (BY.Space.up()) fireEvent.click(save());
  },
  /** An Enter clicks as it goes down, again at each repeat. */
  Enter: (held?: { repeat: boolean }) => {
    if (fireEvent.keyDown(save(), { key: 'Enter', ...held })) fireEvent.click(save());
  },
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

  it.each(WAITS)('gives no click of a mouse pressed while it waited and released after: %s', (_name, wait) => {
    const press = { onClick: vi.fn(), onPress: vi.fn() };
    const { rerender } = render(view({ ...wait, ...press }));
    BY.mouse.down();
    rerender(view({ type: wait.type, ...press }));
    CLICK.Mouse();
    for (const heard of Object.values(press)) expect(heard).not.toHaveBeenCalled();
    BY.mouse.down();
    CLICK.Mouse();
    for (const heard of Object.values(press)) expect(heard).toHaveBeenCalledTimes(1);
  });

  it('sends no form by a press begun while its submit waited', () => {
    const form = { submit: vi.fn() };
    const { rerender } = render(<FormScopeProvider value={form}>{view({ type: 'submit', loading: true })}</FormScopeProvider>);
    BY.mouse.down();
    rerender(<FormScopeProvider value={form}>{view({ type: 'submit' })}</FormScopeProvider>);
    CLICK.Mouse();
    expect(form.submit).not.toHaveBeenCalled();
    BY.mouse.down();
    CLICK.Mouse();
    expect(form.submit).toHaveBeenCalledTimes(1);
  });

  it('gives no click of a space bar pressed while it waited and released after', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    BY.Space.down();
    rerender(view({ onClick }));
    CLICK.Space();
    expect(onClick).not.toHaveBeenCalled();
    BY.Space.down();
    CLICK.Space();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('gives one click of an Enter held through a wait, until it is pressed anew', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    CLICK.Enter();
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    CLICK.Enter({ repeat: true });
    CLICK.Enter({ repeat: true });
    BY.Enter.up();
    expect(onClick).toHaveBeenCalledTimes(1);
    CLICK.Enter();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('gives no click of an Enter first pressed while it waited', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    CLICK.Enter();
    rerender(view({ onClick }));
    CLICK.Enter({ repeat: true });
    expect(onClick).not.toHaveBeenCalled();
  });

  it('takes a key pressed anew though its release was never told', () => {
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    BY.Enter.down();
    rerender(view({ onClick, ...{ onKeyDown } }));
    CLICK.Enter();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it.each(['mouse', 'Space'] as const)('takes a click with no start after a refused one released outside, by %s', (way) => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    BY[way].down();
    rerender(view({ onClick }));
    if (way === 'mouse') fireEvent.mouseUp(document.body);
    else fireEvent.keyUp(document.body, { key: ' ' });
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('refuses nothing for a key that was up before it waited', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    CLICK.Enter();
    BY.Enter.up();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('keeps a held key refused as another one goes up', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    BY.Enter.down();
    rerender(view({ onClick }));
    fireEvent.keyUp(save(), { key: 'Shift' });
    CLICK.Enter({ repeat: true });
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each(['Enter', 'Space'] as const)('takes every click with no start after a wait begun under a key whose release was never told: %s', (key) => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    BY[key].down();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    fireEvent.click(save());
    fireEvent.click(save());
    // Told only now, for the page's listener to go with this case.
    BY[key].up();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])('gives no click of a refused space bar with a Shift tapped before it goes up, pressed in the wait: %s', (inside) => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: inside }));
    BY.Space.down();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    fireEvent.keyDown(save(), { key: 'Shift' });
    fireEvent.keyUp(save(), { key: 'Shift' });
    CLICK.Space();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('gives one click of an Enter held through a wait, with a Shift pressed during it', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    CLICK.Enter();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    fireEvent.keyDown(save(), { key: 'Shift' });
    CLICK.Enter({ repeat: true });
    CLICK.Enter({ repeat: true });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('gives no click of a second key pressed while it waited and released after', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    BY.Enter.down();
    rerender(view({ onClick, loading: true }));
    BY.Space.down();
    rerender(view({ onClick }));
    BY.Enter.up();
    CLICK.Space();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('takes a key pressed anew after the wait, though another is still held through it', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    CLICK.Enter();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    BY.Space.down();
    CLICK.Space();
    expect(onClick).toHaveBeenCalledTimes(2);
    CLICK.Enter({ repeat: true });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('gives nothing more of a key held through a wait as the focus leaves and comes back', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    CLICK.Enter();
    rerender(view({ onClick, loading: true }));
    rerender(view({ onClick }));
    fireEvent.blur(save());
    focusOn(save());
    CLICK.Enter({ repeat: true });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('leaves the release of a refused key to another button that has the focus by then', () => {
    render(view({ loading: true }));
    BY.Space.down();
    expect(fireEvent.keyUp(document.body, { key: ' ' })).toBe(true);
  });

  it('gives each key to the caller, who may refuse it as well', () => {
    const onKeyDown = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const { rerender } = render(view({ loading: false, ...{ onKeyDown } }));
    expect(BY.Enter.down()).toBe(false);
    rerender(view({ loading: true, ...{ onKeyDown } }));
    BY.Space.down();
    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });

  it('leaves a key that presses nothing alone while it waits', () => {
    render(view({ loading: true }));
    expect(fireEvent.keyDown(save(), { key: 'Tab' })).toBe(true);
  });

  it('refuses a space bar pressed in the wait that was pressed and released before it as well', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick }));
    BY.Space.down();
    BY.Space.up();
    rerender(view({ onClick, loading: true }));
    BY.Space.down();
    rerender(view({ onClick }));
    CLICK.Space();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('listens to the page once, however long the key is held', () => {
    const added = vi.spyOn(document, 'addEventListener');
    render(view());
    BY.Enter.down();
    CLICK.Enter({ repeat: true });
    CLICK.Enter({ repeat: true });
    BY.Enter.up();
    expect(added.mock.calls.filter(([type, , capture]) => type === 'keyup' && capture === true)).toHaveLength(1);
  });

  it('stops listening to the page when the key goes up', () => {
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    render(view());
    const capturing = (spy: typeof added | typeof removed) => spy.mock.calls.filter(([type, , capture]) => type === 'keyup' && capture === true);
    BY.Enter.down();
    expect(capturing(added)).toHaveLength(1);
    BY.Enter.up();
    expect(capturing(removed)).toContainEqual(capturing(added)[0]);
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

/** Last: react-native-web hears no pointer over anything in the second after a touch. */
describe('Button that waits (native, under a finger)', () => {
  it('takes the click of a finger put down while it waited, as a disabled one does', () => {
    const onClick = vi.fn();
    const { rerender } = render(view({ onClick, loading: true }));
    fireEvent.touchStart(save(), { changedTouches: [{ identifier: 1, target: save() }], touches: [{ identifier: 1, target: save() }] });
    rerender(view({ onClick }));
    fireEvent.click(save(), { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
