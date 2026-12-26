/* eslint-disable test-flakiness/no-focus-check -- the clock is stopped and the focus moves in the same task: a wait would hang. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingGroup, SettingToggle } from './index.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/**
 * A mouse on the surface round the switch, as a browser sends it: the press
 * focuses the surface, which hands the focus on to the switch.
 */
const HINT = 'Vale só para esta loja';
const SETTING = {
  title: 'Avisos',
  summary: 'Recebe um aviso',
  checked: true,
  copy: { saving: 'Salvando', saveFailed: 'Não salvou' },
  testID: 's',
};

type Make = (onChange: () => void) => React.ReactElement;
/** The surface is the row itself, or the box round the title's words. */
const SURFACES: Array<[string, Make, () => HTMLElement]> = [
  ['the row of a SettingToggle', (onChange) => <SettingToggle {...SETTING} onChange={onChange} />, () => screen.getByTestId('s')],
  [
    'the title of a SettingGroup',
    (onChange) => (
      <SettingGroup {...SETTING} inactiveHint="Ligue antes" onChange={onChange}>
        Dentro
      </SettingGroup>
    ),
    () => screen.getByTestId('s-title').parentElement as HTMLElement,
  ],
];

let layout: LaidOut;
beforeEach(() => {
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  vi.restoreAllMocks();
  layout.undo();
  vi.useRealTimers();
});

/** The button goes down, and the browser then focuses what it is on. */
const pressDown = (surface: HTMLElement, button = 0): void => {
  act(() => {
    fireEvent.mouseDown(surface, { button });
    HTMLElement.prototype.focus.call(surface);
  });
};
const hold = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const letGo = async (surface: HTMLElement): Promise<void> => {
  await act(async () => {
    fireEvent.mouseUp(surface, { button: 0 });
    fireEvent.click(surface);
  });
};

describe.each(SURFACES)('%s under a Tooltip', (_name, make, surface) => {
  const draw = (): ReturnType<typeof vi.fn> => {
    const onChange = vi.fn();
    render(
      <UiProvider>
        <PortalHost>
          <Tooltip title={HINT} dataTestId="tip">
            {make(onChange)}
          </Tooltip>
        </PortalHost>
      </UiProvider>,
    );
    return onChange;
  };
  const bubble = (): string | undefined => screen.queryByTestId('tip-content')?.textContent ?? undefined;
  const toggle = (): HTMLElement => screen.getByRole('switch');

  it('opens the hint on a hold of the mouse, and the release flips nothing', async () => {
    const onChange = draw();
    pressDown(surface());
    hold(600);
    expect(bubble()).toBe(HINT);
    await letGo(surface());
    expect(bubble()).toBe(HINT);
    expect(onChange).not.toHaveBeenCalled();
    expect(toggle()).toHaveFocus();
  });

  it('flips once on a click, and leaves the focus on the switch with no ring', async () => {
    const onChange = draw();
    const focus = vi.spyOn(toggle(), 'focus');
    pressDown(surface());
    await letGo(surface());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(bubble()).toBeUndefined();
    expect(toggle()).toHaveFocus();
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true, focusVisible: false });
  });

  it.each([
    ['main', 0],
    ['middle', 1],
  ])('takes no key while the %s button of the mouse is down on it', async (_button, button) => {
    const onChange = draw();
    pressDown(surface(), button);
    hold(600);
    const focused = document.activeElement as HTMLElement;
    await act(async () => {
      fireEvent.keyDown(focused, { key: 'Enter' });
      fireEvent.keyUp(focused, { key: 'Enter' });
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['contextmenu', 'dragend', 'blur'])('hands the focus on where the press ends in a %s, with no release', (end) => {
    draw();
    pressDown(surface());
    act(() => {
      // It reaches `window` by bubbling: jsdom's own `window` is not the one react-native-web compares with.
      document.dispatchEvent(new Event(end, { bubbles: true }));
    });
    expect(toggle()).toHaveFocus();
  });

  it('listens for no end of a press once it is gone', () => {
    const added = vi.spyOn(globalThis, 'addEventListener');
    const removed = vi.spyOn(globalThis, 'removeEventListener');
    draw();
    added.mockClear();
    removed.mockClear();
    pressDown(surface());
    const waiting = added.mock.calls.filter(([type]) => ['mouseup', 'contextmenu', 'dragend', 'blur'].includes(type));
    expect(waiting).toHaveLength(4);
    cleanup();
    for (const [type, listener] of waiting) expect(removed).toHaveBeenCalledWith(type, listener);
  });

  it('leaves a focus that has moved on during the press where it went', async () => {
    draw();
    pressDown(surface());
    act(() => {
      HTMLElement.prototype.blur.call(document.activeElement);
    });
    await letGo(surface());
    expect(document.body).toHaveFocus();
  });
});
