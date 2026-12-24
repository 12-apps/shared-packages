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

  it.each(WAITS)('takes no press of any kind: %s', (_name, wait) => {
    vi.useFakeTimers();
    const press = { onClick: vi.fn(), onPress: vi.fn(), onPressIn: vi.fn(), onLongPress: vi.fn() };
    const around = vi.fn();
    render(<div onClick={around}>{view({ ...wait, ...press })}</div>);
    fireEvent.click(save());
    fireEvent.keyDown(save(), { key: 'Enter' });
    fireEvent.keyUp(save(), { key: 'Enter' });
    fireEvent.mouseDown(save(), { button: 0, buttons: 1 });
    act(() => void vi.advanceTimersByTime(1000));
    fireEvent.mouseUp(save());
    for (const heard of [...Object.values(press), around]) expect(heard).not.toHaveBeenCalled();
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
