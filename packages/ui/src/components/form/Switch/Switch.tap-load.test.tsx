/** How the web's touch area arrives: a file of its own, asked for only by a mount with `tapSize`. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TAP = './Switch.tap';
const real = (): Promise<object> => vi.importActual<object>(TAP);
const offline = (): Promise<object> => Promise.reject(new Error('offline'));

/** Stands in for the file; answers how many times it was asked for, and a `Switch` that never had it. */
async function withFile(load: () => Promise<object>) {
  const asked = vi.fn(load);
  vi.doMock(TAP, asked);
  const { Switch } = await import('./Switch');
  return { asked, Switch };
}

const areas = (): HTMLElement[] => screen.queryAllByTestId(/-tap-area$/);
const control = (id = 's'): HTMLElement => screen.getByTestId(id);
/** Whether the drawn control lets a press through to an area behind it. */
const letsThrough = (id = 's'): boolean =>
  getComputedStyle(control(id).closest('.MuiSwitch-root') as Element).pointerEvents === 'none';
/** Lets a file that was asked for settle, and React with it. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
};

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.doUnmock(TAP);
});

describe('the touch area of Switch', () => {
  it('is asked for on mount, not at the first press, and leaves the control as it was', async () => {
    const { asked, Switch } = await withFile(real);
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} onChange={onChange} />);
    const input = control();
    expect(areas()).toHaveLength(0);
    expect(letsThrough()).toBe(false);
    fireEvent.click(input);
    expect(onChange).toHaveBeenCalledTimes(1);

    const area = await screen.findByTestId('s-tap-area');
    expect(asked).toHaveBeenCalledTimes(1);
    expect(control()).toBe(input);
    expect(input).toBeChecked();
    expect(letsThrough()).toBe(true);
    fireEvent.click(area);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(input).not.toBeChecked();
  });

  it('is not asked for without tapSize, until it is turned on, and goes when it is turned off', async () => {
    const { asked, Switch } = await withFile(real);
    const { rerender } = render(<Switch dataTestId="s" />);
    await settle();
    expect(asked).not.toHaveBeenCalled();

    rerender(<Switch dataTestId="s" tapSize={44} />);
    await screen.findByTestId('s-tap-area');
    expect(asked).toHaveBeenCalledTimes(1);

    rerender(<Switch dataTestId="s" />);
    expect(areas()).toHaveLength(0);
    expect(letsThrough()).toBe(false);
  });

  it('is one file for two switches, never given to one without tapSize', async () => {
    const { asked, Switch } = await withFile(real);
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
        <Switch dataTestId="c" />
      </>,
    );
    await settle();
    expect(areas().map((area) => area.dataset.testid)).toEqual(['a-tap-area', 'b-tap-area']);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(letsThrough('c')).toBe(false);
  });

  it('is there from the first commit of a later mount, also after a mount that left before it arrived', async () => {
    const { Switch } = await withFile(real);
    const failure = vi.spyOn(console, 'error');
    render(<Switch dataTestId="s" tapSize={44} />).unmount();
    await settle();
    expect(failure).not.toHaveBeenCalled();
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(areas()).toHaveLength(1);
    failure.mockRestore();
  });

  it('is not drawn by the server, nor by hydration when it is already here', async () => {
    const { Switch } = await withFile(real);
    render(<Switch dataTestId="first" tapSize={44} />);
    await screen.findByTestId('first-tap-area');

    const page = <Switch dataTestId="late" tapSize={44} />;
    const host = document.createElement('div');
    host.innerHTML = renderToString(page);
    document.body.append(host);
    const drawn = host.querySelector('input');
    expect(drawn).not.toBeNull();
    expect(host.innerHTML).not.toContain('tap-area');

    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(host, page, { onRecoverableError }));
    await screen.findByTestId('late-tap-area');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(host.querySelector('input')).toBe(drawn);
    act(() => root.unmount());
    host.remove();
  });

  it('leaves the switch working at its own size when the file fails, and the next mount asks again', async () => {
    const { Switch } = await withFile(offline);
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const onChange = vi.fn();
    const first = render(<Switch dataTestId="s" tapSize={44} onChange={onChange} />);
    await settle();
    // Node reports an unhandled rejection after the microtasks, before the next macrotask.
    await new Promise((resolve) => setImmediate(resolve));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(areas()).toHaveLength(0);
    expect(letsThrough()).toBe(false);
    fireEvent.click(control());
    expect(onChange).toHaveBeenCalledTimes(1);
    first.unmount();

    vi.doMock(TAP, real);
    render(<Switch dataTestId="s" tapSize={44} />);
    await screen.findByTestId('s-tap-area');
  });
});
