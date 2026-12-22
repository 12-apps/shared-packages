import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './index.native';
import { closeDelay } from './Tooltip.look.native';
import { TOOLTIP_MAX_WIDTH } from './Tooltip.metrics';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Text } from '../../typography/Text/Text.native';

/** react-native-web ignores `accessibilityHint`: what a Pressable is given is kept here. */
const hints = vi.hoisted((): unknown[] => []);

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Pressable: React.forwardRef<InstanceType<typeof actual.View>, React.ComponentProps<typeof actual.Pressable>>((props, ref) => {
      hints.push(props.accessibilityHint);
      return React.createElement(actual.Pressable, { ...props, ref });
    }),
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

/** jsdom lays nothing out: the bubble's size and the window's are given here. */
const WINDOW = { width: 320, height: 568 };
const HINT = 'Mesa sem pedidos em aberto';
const LONG =
  'Esta mesa não pode ser impressa porque ainda não há nenhum pedido lançado nela. Lance um pedido e tente de novo.';

let layout: LaidOut;
beforeEach(() => {
  vi.useFakeTimers();
  layout = layOut(WINDOW, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const row = (): React.JSX.Element => (
  <View>
    <Text>Imprimir conta</Text>
  </View>
);

const wrap = (node: React.ReactNode): React.JSX.Element => (
  <UiProvider>
    <PortalHost>{node}</PortalHost>
  </UiProvider>
);
const trigger = (id = 'tip'): HTMLElement => screen.getByTestId(`${id}-trigger`);
const bubble = (id = 'tip'): HTMLElement | null => screen.queryByTestId(`${id}-content`);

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
const elapse = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('Tooltip (native)', () => {
  it('draws the child and no bubble while closed', () => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    expect(screen.getByText('Imprimir conta')).toBeTruthy();
    expect(bubble()).toBeNull();
  });

  it('opens on a tap when the child is not pressable, and closes on a second one', () => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    tap(trigger());
    expect(bubble()?.textContent).toBe(HINT);
    tap(trigger());
    expect(bubble()).toBeNull();
  });

  it('opens on a long press and stays open when the finger lifts', () => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    hold(trigger());
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('leaves a pressable child its own tap, and opens it on a long press without running that tap', () => {
    const onPress = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable onPress={onPress}>
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    tap(trigger());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeNull();
    hold(trigger());
    expect(bubble()?.textContent).toBe(HINT);
    expect(onPress).toHaveBeenCalledTimes(1);
    tap(trigger());
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(bubble()).toBeNull();
  });

  it('keeps the pressable child own long press and press-in', () => {
    const onLongPress = vi.fn();
    const onPressIn = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable onLongPress={onLongPress} onPressIn={onPressIn}>
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    hold(trigger());
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(bubble()).not.toBeNull();
  });

  it('gives a disabled child a press target of its own', () => {
    const onPress = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable disabled onPress={onPress}>
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    tap(trigger());
    expect(bubble()?.textContent).toBe(HINT);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each([
    ['empty', ''],
    ['null', null],
    ['false', false],
  ])('adds no bubble and no press target for a %s title', (_name, title) => {
    render(wrap(<Tooltip title={title} dataTestId="tip">{row()}</Tooltip>));
    tap(screen.getByText('Imprimir conta'));
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion.
    expect(bubble()).toBeNull();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion.
    expect(screen.queryByTestId('tip-trigger')).toBeNull();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never subscribed by anything: a document query for absence.
    expect(document.querySelector('[tabindex]')).toBeNull();
  });

  it('draws an element title as it is given', () => {
    render(wrap(<Tooltip title={<Text>Sem pedidos</Text>} dataTestId="tip">{row()}</Tooltip>));
    tap(trigger());
    expect(bubble()?.textContent).toBe('Sem pedidos');
  });

  it('closes by itself, later for a longer hint', () => {
    expect(closeDelay(LONG)).toBeGreaterThan(closeDelay(HINT));
    // Long enough to read the wrapped hint at about 15 characters a second.
    expect(closeDelay(LONG)).toBeGreaterThanOrEqual((LONG.length / 15) * 1000);
    render(wrap(<Tooltip title={LONG} dataTestId="tip">{row()}</Tooltip>));
    tap(trigger());
    elapse(closeDelay(LONG) - 100);
    expect(bubble()).not.toBeNull();
    elapse(100);
    expect(bubble()).toBeNull();
  });

  it('closes the open tooltip when another one opens', () => {
    render(
      wrap(
        <>
          <Tooltip title={HINT} dataTestId="a">{row()}</Tooltip>
          <Tooltip title={LONG} dataTestId="b">{row()}</Tooltip>
        </>,
      ),
    );
    tap(trigger('a'));
    tap(trigger('b'));
    expect(bubble('a')).toBeNull();
    expect(bubble('b')).not.toBeNull();
  });

  it('closes for Android Back and lets go of it', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const heard: Array<() => boolean | null | undefined> = [];
    const remove = vi.fn();
    vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      heard.push(handler);
      return { remove };
    });
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    expect(heard).toHaveLength(0);
    tap(trigger());
    const consumed: unknown[] = [];
    act(() => {
      consumed.push(heard.at(-1)?.());
    });
    expect(consumed).toEqual([true]);
    expect(bubble()).toBeNull();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('clears the timer and the Back listener when it is unmounted open', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const remove = vi.fn();
    vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const { unmount } = render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    const set = vi.spyOn(globalThis, 'setTimeout');
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    tap(trigger());
    const timer = set.mock.results[set.mock.calls.findIndex(([, delay]) => delay === closeDelay(HINT))]?.value as number;
    expect(timer).toBeDefined();
    expect(clear).not.toHaveBeenCalledWith(timer);
    unmount();
    expect(clear).toHaveBeenCalledWith(timer);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('takes the data-testid spelling too', () => {
    render(wrap(<Tooltip title={HINT} data-testid="outro">{row()}</Tooltip>));
    tap(trigger('outro'));
    expect(bubble('outro')).not.toBeNull();
  });

  it('writes a light ink on the dark grounds and a dark one on the light ground', () => {
    const inkOf = (variant: 'default' | 'light'): string => {
      const { unmount } = render(wrap(<Tooltip title={HINT} variant={variant} dataTestId="tip">{row()}</Tooltip>));
      tap(trigger());
      const ink = getComputedStyle(screen.getByText(HINT)).color;
      unmount();
      return ink;
    };
    expect(inkOf('default')).toBe('rgb(255, 255, 255)');
    expect(inkOf('light')).not.toBe(inkOf('default'));
  });

  it('gives the trigger the text title as its screen reader hint, before anything opens', () => {
    const given = vi.fn<(hint: string | undefined) => void>();
    const Row = (props: { onPress: () => void; accessibilityHint?: string }): React.JSX.Element => {
      given(props.accessibilityHint);
      return row();
    };
    hints.length = 0;
    render(wrap(<Tooltip title={HINT}>{row()}</Tooltip>));
    expect(hints).toContain(HINT);
    render(
      wrap(
        <Tooltip title={LONG}>
          <Row onPress={() => undefined} />
        </Tooltip>,
      ),
    );
    expect(given).toHaveBeenLastCalledWith(LONG);
  });

  it('sizes the bubble by `size` and caps the bubble at `maxWidth`', () => {
    const drawn = (props: { size?: 'sm' | 'lg'; maxWidth?: number }): { padding: number; cap: string } => {
      const { unmount } = render(wrap(<Tooltip title={HINT} dataTestId="tip" {...props}>{row()}</Tooltip>));
      tap(trigger());
      const padding = Number.parseFloat(getComputedStyle(screen.getByTestId('tip-content')).paddingLeft);
      let node = bubble()?.parentElement ?? null;
      while (node !== null && ['', 'none'].includes(getComputedStyle(node).maxWidth)) node = node.parentElement;
      const cap = node === null ? '' : getComputedStyle(node).maxWidth;
      unmount();
      return { padding, cap };
    };
    // Wider than the cap, so it is the tooltip's own number that limits it, not the window.
    layout.undo();
    layout = layOut({ width: 800, height: 568 }, { width: 200, height: 40 });
    expect(drawn({ size: 'lg' }).padding).toBeGreaterThan(drawn({ size: 'sm' }).padding);
    expect(drawn({}).cap).toBe(`${TOOLTIP_MAX_WIDTH}px`);
    expect(drawn({ maxWidth: 180 }).cap).toBe('180px');
  });

  it('is drawn by the PortalHost, over the view the trigger sits in', () => {
    render(
      wrap(
        <View testID="page">
          <Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>
        </View>,
      ),
    );
    tap(trigger());
    expect(bubble()).not.toBeNull();
    expect(screen.getByTestId('page').contains(bubble())).toBe(false);
  });
});
