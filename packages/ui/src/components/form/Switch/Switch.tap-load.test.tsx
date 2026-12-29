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
/** A file that lands when told to, under a clock that moves only in `afterTheClick`. */
function heldFile() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const landing = new AbortController();
  const landed = new Promise<void>((resolve) => {
    landing.signal.addEventListener('abort', () => resolve(), { once: true });
  });
  const arrive = async (): Promise<void> => {
    landing.abort();
    await settle();
  };
  return { load: () => landed.then(real), arrive };
}
/** A pointer held down, as the page tells it: jsdom has no pointer state, so only the root answers, only to `:active`. */
const pointerIsDown = () =>
  vi.spyOn(document.documentElement, 'matches').mockImplementation((query) => query === ':active');
/** Past the task a release waits for, so that its click is delivered first. */
const afterTheClick = (): void => act(() => void vi.runAllTimers());
/** Time passing on that clock, with no event from the page. */
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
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
  vi.useRealTimers();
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

  it('keeps the size it is given, also one changed after it arrived', async () => {
    const { Switch } = await withFile(real);
    const reach = (): string => {
      const drawn = screen.getByTestId('s-tap-area').querySelector('rect') as Element;
      return getComputedStyle(drawn).width;
    };
    const { rerender } = render(<Switch dataTestId="s" tapSize={60} />);
    await screen.findByTestId('s-tap-area');
    const at60 = reach();
    rerender(<Switch dataTestId="s" tapSize={52} />);
    expect([at60, reach()]).toEqual(['max(100%, 3.75rem)', 'max(100%, 3.25rem)']);
  });

  it.each([
    ['pointerup', 'on the switch'],
    ['pointercancel', 'on the switch'],
    ['pointerup', 'elsewhere on the page, which keeps the event to itself'],
  ])('that lands during a press waits for its %s (%s), and for the click after it', async (end, where) => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    render(
      <>
        <Switch dataTestId="s" tapSize={44} />
        <Switch dataTestId="t" tapSize={44} />
        <p data-testid="page" onPointerDown={(event) => event.stopPropagation()} />
      </>,
    );
    const target = where === 'on the switch' ? control() : screen.getByTestId('page');
    fireEvent(target, new Event('pointerdown', { bubbles: true }));
    await arrive();
    afterTheClick();
    expect(areas()).toHaveLength(0);
    expect(letsThrough()).toBe(false);

    fireEvent(target, new Event(end, { bubbles: true }));
    expect(areas()).toHaveLength(0);
    afterTheClick();
    expect(areas()).toHaveLength(2);
  });

  it('waits for a press that follows one ended before it landed', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    render(<Switch dataTestId="s" tapSize={44} />);
    fireEvent.pointerDown(control());
    fireEvent.pointerUp(control());
    afterTheClick();
    fireEvent.pointerDown(control());
    await arrive();
    expect(areas()).toHaveLength(0);
    fireEvent.pointerUp(control());
    afterTheClick();
    expect(areas()).toHaveLength(1);
  });

  it('waits for a second press that begins before the first one is settled', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    render(<Switch dataTestId="s" tapSize={44} />);
    fireEvent.pointerDown(control());
    await arrive();
    fireEvent.pointerUp(control());
    fireEvent.pointerDown(control());
    afterTheClick();
    expect(areas()).toHaveLength(0);
    fireEvent.pointerUp(control());
    afterTheClick();
    expect(areas()).toHaveLength(1);
  });

  it('waits for a press that a later mount came in the middle of', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    render(<Switch dataTestId="a" tapSize={44} />);
    fireEvent.pointerDown(control('a'));
    render(<Switch dataTestId="b" tapSize={44} />);
    await arrive();
    expect(areas()).toHaveLength(0);
    fireEvent.pointerUp(control('a'));
    afterTheClick();
    expect(areas()).toHaveLength(2);
  });

  it('waits for a press that began on the server-drawn page, before it was asked for', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const down = pointerIsDown();
    const page = <Switch dataTestId="s" tapSize={44} />;
    const host = document.createElement('div');
    host.innerHTML = renderToString(page);
    document.body.append(host);
    const root = await act(async () => hydrateRoot(host, page));
    await arrive();
    pass(500);
    expect(areas()).toHaveLength(0);
    down.mockRestore();
    fireEvent.pointerUp(control());
    afterTheClick();
    expect(areas()).toHaveLength(1);
    act(() => root.unmount());
    host.remove();
  });

  it('waits for a press that outlived a failed load, when another mount asks again during it', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(offline);
    render(<Switch dataTestId="a" tapSize={44} />);
    fireEvent.pointerDown(control('a'));
    await settle();
    vi.doMock(TAP, load);
    const down = pointerIsDown();
    render(<Switch dataTestId="b" tapSize={44} />);
    await arrive();
    pass(500);
    expect(areas()).toHaveLength(0);
    down.mockRestore();
    fireEvent.pointerUp(control('a'));
    afterTheClick();
    expect(areas()).toHaveLength(2);
  });

  it("arrives for a switch that a tap opened, though the tap's release was over before it mounted", async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const down = pointerIsDown();
    render(<Switch dataTestId="s" tapSize={44} />);
    await arrive();
    pass(100);
    expect(areas()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(1);
    down.mockRestore();
    pass(50);
    expect(areas()).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits for the release of a press that begins while the tap that opened the switch fades', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const down = pointerIsDown();
    render(<Switch dataTestId="s" tapSize={44} />);
    await arrive();
    fireEvent.pointerDown(control());
    down.mockRestore();
    pass(500);
    expect(areas()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.pointerUp(control());
    expect(vi.getTimerCount()).toBe(1);
    expect(areas()).toHaveLength(0);
    afterTheClick();
    expect(areas()).toHaveLength(1);
  });

  it('waits for the click of a release that comes just before the page is asked again', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const down = pointerIsDown();
    render(<Switch dataTestId="s" tapSize={44} />);
    await arrive();
    pass(49);
    down.mockRestore();
    fireEvent.pointerDown(control());
    fireEvent.pointerUp(control());
    expect(vi.getTimerCount()).toBe(1);
    afterTheClick();
    expect(areas()).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves no clock running after a file that failed during a press', async () => {
    const { Switch } = await withFile(offline);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const down = pointerIsDown();
    render(<Switch dataTestId="s" tapSize={44} />);
    fireEvent.pointerDown(control());
    fireEvent.pointerUp(control());
    expect(vi.getTimerCount()).toBe(1);
    await settle();
    expect(vi.getTimerCount()).toBe(0);
    expect(areas()).toHaveLength(0);
    down.mockRestore();
  });

  it('still arrives for the next mount when the pressed switch left', async () => {
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const failure = vi.spyOn(console, 'error');
    const first = render(<Switch dataTestId="s" tapSize={44} />);
    fireEvent.pointerDown(control());
    await arrive();
    first.unmount();
    fireEvent.pointerUp(document.body);
    afterTheClick();
    expect(failure).not.toHaveBeenCalled();
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(areas()).toHaveLength(1);
    failure.mockRestore();
  });

  it('listens to presses only while a file is on its way', async () => {
    const listening = new Set<string>();
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    const pointer = (calls: unknown[][]): string[] =>
      calls.map(([type]) => String(type)).filter((type) => type.startsWith('pointer'));
    const now = (): number => {
      listening.clear();
      pointer(added.mock.calls).forEach((type) => listening.add(type));
      pointer(removed.mock.calls).forEach((type) => listening.delete(type));
      return listening.size;
    };
    const { load, arrive } = heldFile();
    const { Switch } = await withFile(load);
    const { rerender } = render(<Switch dataTestId="s" />);
    expect(now()).toBe(0);
    rerender(<Switch dataTestId="s" tapSize={44} />);
    expect(now()).toBe(3);
    await arrive();
    expect(now()).toBe(0);
    added.mockRestore();
    removed.mockRestore();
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
    const removed = vi.spyOn(document, 'removeEventListener');
    const first = render(<Switch dataTestId="s" tapSize={44} onChange={onChange} />);
    fireEvent.pointerDown(control());
    await settle();
    expect(removed).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    removed.mockRestore();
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
