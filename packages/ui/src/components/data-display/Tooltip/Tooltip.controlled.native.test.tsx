/**
 * THE CALLER HOLDS THE BUBBLE (FUT-8746).
 *
 * `open`, `onOpen` and `onClose` were web-only: a trigger that opens a panel
 * could not keep its hint shut over the panel on a device. Given `open`, every
 * way the bubble opens or closes by itself only asks, and `open` decides.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './index.native';
import { closeDelay } from './Tooltip.look.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Button } from '../../form/Button/index.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Text } from '../../typography/Text/Text.native';

const HINT = 'Trocar de loja';

let layout: LaidOut;
beforeEach(() => {
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
  cleanup();
});

const wrap = (node: React.ReactNode): React.JSX.Element => (
  <UiProvider>
    <PortalHost>{node}</PortalHost>
  </UiProvider>
);
const trigger = (): HTMLElement => screen.getByTestId('tip-trigger');
const bubble = (): HTMLElement | null => screen.queryByTestId('tip-content');

/** A finger down, `ms` later up again, and the click a browser sends after it. */
const press = (node: HTMLElement, ms: number): void => {
  act(() => {
    fireEvent.mouseDown(node, { button: 0 });
    vi.advanceTimersByTime(ms);
  });
  act(() => {
    fireEvent.mouseUp(node, { button: 0 });
    fireEvent.click(node);
  });
};
const tap = (node: HTMLElement): void => press(node, 50);
const hold = (node: HTMLElement): void => press(node, 600);

const row = (): React.JSX.Element => (
  <View>
    <Text>Loja Centro</Text>
  </View>
);

describe('Tooltip (native): held by the caller', () => {
  it('asks to open on a tap and draws nothing while `open` stays false', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(wrap(<Tooltip title={HINT} open={false} onOpen={onOpen} onClose={onClose} dataTestId="tip">{row()}</Tooltip>));
    tap(trigger());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(bubble()).toBeNull();
  });

  it('draws the bubble while `open` is true, and only asks to close on a second tap', () => {
    const onClose = vi.fn();
    render(wrap(<Tooltip title={HINT} open onClose={onClose} dataTestId="tip">{row()}</Tooltip>));
    expect(bubble()?.textContent).toBe(HINT);
    tap(trigger());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('asks to close when its own time is up, and stays drawn while the caller keeps it open', () => {
    const onClose = vi.fn();
    render(wrap(<Tooltip title={HINT} open onClose={onClose} dataTestId="tip">{row()}</Tooltip>));
    act(() => {
      vi.advanceTimersByTime(closeDelay(HINT));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('opens and closes as the caller follows what it is asked', () => {
    function Followed(): React.JSX.Element {
      const [open, setOpen] = React.useState(false);
      return (
        <Tooltip title={HINT} open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)} dataTestId="tip">
          {row()}
        </Tooltip>
      );
    }
    render(wrap(<Followed />));
    tap(trigger());
    expect(bubble()?.textContent).toBe(HINT);
    tap(trigger());
    expect(bubble()).toBeNull();
  });

  it('stays shut over the panel its button opens, though the hold asked to open it', () => {
    function Trigger(): React.JSX.Element {
      const [hint, setHint] = React.useState(false);
      const [panel, setPanel] = React.useState(false);
      return (
        <Tooltip title={HINT} open={hint && !panel} onOpen={() => setHint(true)} onClose={() => setHint(false)} dataTestId="tip">
          <Button onClick={() => setPanel((was) => !was)}>Loja Centro</Button>
        </Tooltip>
      );
    }
    render(wrap(<Trigger />));
    hold(screen.getByText('Loja Centro'));
    expect(bubble()?.textContent).toBe(HINT);
    tap(screen.getByText('Loja Centro'));
    expect(bubble()).toBeNull();
  });

  it('asks nothing that would change nothing: a press on a shut bubble does not ask to close it', () => {
    const onClose = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} open={false} onClose={onClose} dataTestId="tip">
          <Button onClick={() => undefined}>Loja Centro</Button>
        </Tooltip>,
      ),
    );
    tap(screen.getByText('Loja Centro'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('still tells `onOpen` and `onClose` when it holds itself', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(wrap(<Tooltip title={HINT} onOpen={onOpen} onClose={onClose} dataTestId="tip">{row()}</Tooltip>));
    tap(trigger());
    expect(bubble()?.textContent).toBe(HINT);
    expect(onOpen).toHaveBeenCalledTimes(1);
    tap(trigger());
    expect(bubble()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
