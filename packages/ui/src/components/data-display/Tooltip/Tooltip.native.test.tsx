import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Platform, Pressable, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './index.native';
import { closeDelay } from './Tooltip.look.native';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Button } from '../../form/Button/index.native';
import { FormControl } from '../../form/Form/index.native';
import { Input } from '../../form/Input/index.native';
import { Label } from '../../form/Label/index.native';
import { NumberField } from '../../form/NumberField/index.native';
import { Toggle } from '../../form/Toggle/index.native';
import { Avatar } from '../Avatar/index.native';
import { Chip } from '../Chip/index.native';
import { Carousel } from '../Carousel/index.native';
import { Chart, SpecChart, parseChartSpec } from '../Chart/index.native';
import { StatCard } from '../StatCard/index.native';
import { Card } from '../../layout/Card/index.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Text } from '../../typography/Text/Text.native';

/** react-native-web ignores `accessibilityHint`: what a Pressable is given is kept here. */
const hints = vi.hoisted((): unknown[] => []);
/** And everything it is given: react-native-web drops the disabled state a device reads. */
const pressables = vi.hoisted((): Array<Record<string, unknown>> => []);

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Pressable: React.forwardRef<InstanceType<typeof actual.View>, React.ComponentProps<typeof actual.Pressable>>((props, ref) => {
      hints.push(props.accessibilityHint);
      pressables.push(props as Record<string, unknown>);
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
  hints.splice(0);
  pressables.splice(0);
  vi.useFakeTimers();
  layout = layOut(WINDOW, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const COPY = { previous: 'Anterior', next: 'Próximo' } as never;
const SPEC = parseChartSpec({ type: 'line', xAxis: { key: 'name' }, series: [{ key: 'value', label: 'Total' }] });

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

/** A child that holds state, and says each time it is mounted. */
function Field({ onMount }: { onMount: () => void; disabled?: boolean; loading?: boolean; onPress?: () => void }): React.JSX.Element {
  const [text, setText] = React.useState('');
  React.useEffect(() => onMount(), [onMount]);
  return <TextInput testID="field" value={text} onChangeText={setText} />;
}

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

  /** A display component with no handler takes no press from the wrapper around it. */
  it.each<[string, React.ReactElement, string]>([
    ['a plain Chip', <Chip key="c" label="Salão" />, 'Salão'],
    ['a Chip that can only be deleted', <Chip key="d" label="Salão" deletable onDelete={() => {}} />, 'Salão'],
    ['a plain Avatar', <Avatar key="a">MA</Avatar>, 'MA'],
  ])('opens on a tap on the content of %s', (_name, child, content) => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{child}</Tooltip>));
    tap(screen.getByText(content));
    expect(bubble()?.textContent).toBe(HINT);
  });

  describe.each<[string, (extra: object) => React.ReactElement, string]>([
    ['Chip', (extra) => <Chip label="Salão" deletable onDelete={() => {}} {...extra} />, 'Salão'],
    ['Avatar', (extra) => <Avatar {...extra}>MA</Avatar>, 'MA'],
  ])('a plain %s handed the bubble press', (_name, child, content) => {
    const inRow = (title: string, around: () => void, extra: object = {}): React.JSX.Element =>
      wrap(
        <Pressable onPress={around}>
          <Tooltip title={title} dataTestId="tip">
            {child(extra)}
          </Tooltip>
        </Pressable>,
      );

    it('opens on a tap, closes on the next, and the row around hears neither', () => {
      const around = vi.fn();
      render(inRow(HINT, around));
      tap(screen.getByText(content));
      expect(bubble()?.textContent).toBe(HINT);
      tap(screen.getByText(content));
      expect(bubble()).toBeNull();
      expect(around).not.toHaveBeenCalled();
    });

    it('stays open when a long press lifts', () => {
      render(inRow(HINT, vi.fn()));
      hold(screen.getByText(content));
      expect(bubble()?.textContent).toBe(HINT);
    });

    it('is not said to act: it gets no role', () => {
      render(inRow(HINT, vi.fn()));
      expect(screen.getByText(content).closest('[role="button"]')).toBeNull();
      expect(screen.getByText(content).closest('button')).toBeNull();
    });

    it('leaves the tap where it went without a Tooltip while the title is empty', () => {
      const around = vi.fn();
      const bare = vi.fn();
      render(<Pressable onPress={bare}>{child({})}</Pressable>);
      tap(screen.getByText(content));
      cleanup();
      render(inRow('', around));
      tap(screen.getByText(content));
      expect(around.mock.calls.length).toBe(bare.mock.calls.length);
      expect(bubble()).toBeNull();
    });
  });

  it('opens no bubble for the delete button of a plain Chip', () => {
    const remove = vi.fn();
    render(wrap(<Tooltip title={HINT} dataTestId="tip"><Chip label="Salão" deletable onDelete={remove} dataTestId="chip" /></Tooltip>));
    tap(screen.getByTestId('chip-delete'));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeNull();
  });

  it.each<[string, React.ReactElement, string]>([
    ['a selectable Chip', <Chip key="s" label="Salão" selectable />, 'Salão'],
    ['an interactive Avatar', <Avatar key="i" interactive>MA</Avatar>, 'MA'],
  ])('opens once on a tap on %s with no handler', (_name, child, content) => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{child}</Tooltip>));
    tap(screen.getByText(content));
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('opens on a long press and stays open when the finger lifts', () => {
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    act(() => {
      fireEvent.mouseDown(trigger(), { button: 0 });
      vi.advanceTimersByTime(600);
    });
    expect(bubble()?.textContent).toBe(HINT);
    act(() => {
      fireEvent.mouseUp(trigger(), { button: 0 });
      fireEvent.click(trigger());
    });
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

  /** `press`, by a finger: the mouse events a browser sends after it are no second press. */
  const byFinger = (node: HTMLElement, ms: number): void => {
    const touch = { identifier: 1, target: node, pageX: 0, pageY: 0 };
    act(() => {
      fireEvent.touchStart(node, { touches: [touch], changedTouches: [touch], targetTouches: [touch] });
      vi.advanceTimersByTime(ms);
    });
    act(() => {
      fireEvent.touchEnd(node, { touches: [], changedTouches: [touch], targetTouches: [] });
      fireEvent.mouseDown(node, { button: 0 });
      fireEvent.mouseUp(node, { button: 0 });
      fireEvent.click(node);
    });
  };

  it.each<[string, React.ComponentProps<typeof Label>, typeof press]>([
    ['by a finger', {}, byFinger],
    ['by a mouse', {}, press],
    ['by a finger, with a helper text', { helperText: 'Só números' }, byFinger],
    ['by a mouse, with a helper text', { helperText: 'Só números' }, press],
    ['by a mouse, with a press of its own', { onClick: () => {} }, press],
  ])('opens on a long press on the Label of a field, %s, and its tap still goes to the field', (_name, props, pressed) => {
    const onFocus = vi.fn();
    render(
      wrap(
        <FormControl>
          <Tooltip title={HINT} dataTestId="tip"><Label htmlFor="cep" {...props}>CEP</Label></Tooltip>
          <Input id="cep" onFocus={onFocus} />
        </FormControl>,
      ),
    );
    // Kept: the mock lays every box out higher than one line, so the Label draws an unseen copy of its word later.
    const words = screen.getByText('CEP');
    pressed(words, 600);
    expect(bubble()?.textContent).toBe(HINT);
    expect(onFocus).not.toHaveBeenCalled();
    pressed(words, 50);
    elapse(100);
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it.each<[string, 'ios' | 'android', number, React.ComponentProps<typeof Label>]>([
    ['a tap on iOS', 'ios', 50, {}],
    ['a long press on iOS', 'ios', 700, {}],
    ['a tap on Android', 'android', 50, {}],
    ['a long press on Android', 'android', 700, {}],
    ['a tap on iOS, with a helper text', 'ios', 50, { helperText: 'Só números' }],
    ['a tap on Android, with a press of its own', 'android', 50, { onClick: () => {} }],
  ])('opens over the disabled Label of a field, whose press it takes, on %s', (_name, os, ms, props) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    const onFocus = vi.fn();
    render(
      wrap(
        <FormControl>
          <Tooltip title={HINT} dataTestId="tip"><Label htmlFor="cep" disabled {...props}>CEP</Label></Tooltip>
          <Input id="cep" onFocus={onFocus} />
        </FormControl>,
      ),
    );
    byFinger(screen.getByText('CEP'), ms);
    expect(bubble()?.textContent).toBe(HINT);
    elapse(100);
    expect(onFocus).not.toHaveBeenCalled();
  });

  it.each<['ios' | 'android']>([['ios'], ['android']])('leaves the tap of an enabled Label to its field on %s', (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    const onFocus = vi.fn();
    render(
      wrap(
        <FormControl>
          <Tooltip title={HINT} dataTestId="tip"><Label htmlFor="cep">CEP</Label></Tooltip>
          <Input id="cep" onFocus={onFocus} />
        </FormControl>,
      ),
    );
    byFinger(screen.getByText('CEP'), 50);
    elapse(100);
    expect(onFocus).toHaveBeenCalledTimes(1);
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
    expect(drawn({ size: 'lg' }).padding).toBeGreaterThan(drawn({ size: 'sm' }).padding);
    // Unasked, the window's margin is what caps a 320 screen.
    expect(drawn({}).cap).toBe(`${WINDOW.width - 32}px`);
    expect(drawn({ maxWidth: 180 }).cap).toBe('180px');
  });

  it('keeps the child mounted, with what it holds, through every change of title, disabled and pressable', () => {
    const mounted = vi.fn();
    const press = (): void => undefined;
    const view = (title: string, props: { disabled?: boolean; loading?: boolean; onPress?: () => void }): React.JSX.Element =>
      wrap(
        <Tooltip title={title} dataTestId="tip">
          <Field onMount={mounted} {...props} />
        </Tooltip>,
      );
    const { rerender } = render(view('', {}));
    fireEvent.change(screen.getByTestId('field'), { target: { value: 'abc' } });
    const steps: Array<Parameters<typeof view>> = [
      [HINT, {}],
      ['', {}],
      [HINT, { disabled: true }],
      [HINT, {}],
      [HINT, { onPress: press }],
      ['', { onPress: press }],
      [HINT, { onPress: press, disabled: true }],
      [HINT, {}],
      [HINT, { onPress: press, loading: true }],
      ['', { loading: true }],
      [HINT, {}],
    ];
    for (const step of steps) rerender(view(...step));
    expect(mounted).toHaveBeenCalledTimes(1);
    expect((screen.getByTestId('field') as HTMLInputElement).value).toBe('abc');
  });

  it('takes no touch from what is around it while the title is empty', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const around = vi.fn();
    render(
      wrap(
        <Pressable onPress={around}>
          <Tooltip title="">{row()}</Tooltip>
        </Pressable>,
      ),
    );
    tap(screen.getByText('Imprimir conta'));
    expect(around).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a child with no press', row()],
    [
      'a disabled child',
      <Pressable key="off" disabled>
        <Text>Imprimir conta</Text>
      </Pressable>,
    ],
  ])('leaves the tap and the long press to the pressable around %s on react-native-web while the title is empty', (_name, child) => {
    const tapped = vi.fn();
    const held = vi.fn();
    render(
      wrap(
        <Pressable onPress={tapped} onLongPress={held}>
          <Tooltip title="">{child}</Tooltip>
        </Pressable>,
      ),
    );
    const label = screen.getByText('Imprimir conta');
    tap(label);
    expect(tapped).toHaveBeenCalledTimes(1);
    hold(label);
    expect(held).toHaveBeenCalledTimes(1);
  });

  const titled = (title: string): React.JSX.Element =>
    wrap(
      <Tooltip title={title} dataTestId="tip">
        {row()}
      </Tooltip>,
    );

  it('closes the bubble at once when the title is emptied', () => {
    const { rerender } = render(titled(HINT));
    tap(trigger());
    rerender(titled(''));
    expect(bubble()).toBeNull();
  });

  it('releases Back when the title is emptied while open', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const remove = vi.fn();
    const listen = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const { rerender } = render(titled(HINT));
    tap(screen.getByText('Imprimir conta'));
    expect(listen).toHaveBeenCalled();
    rerender(titled(''));
    expect(remove).toHaveBeenCalledTimes(listen.mock.calls.length);
  });

  it('does not reopen by itself when an emptied title comes back', () => {
    const { rerender } = render(titled(HINT));
    tap(trigger());
    rerender(titled(''));
    rerender(titled(HINT));
    expect(bubble()).toBeNull();
  });

  it('reads the wrapper of a disabled control as a disabled button named by the control, then the hint', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable disabled aria-label="Fechar conta da mesa">
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    expect(trigger().getAttribute('role')).toBe('button');
    expect(trigger().getAttribute('aria-label')).toBe('Fechar conta da mesa');
    expect(pressables).toContainEqual(
      expect.objectContaining({ testID: 'tip-trigger', 'aria-disabled': true, accessibilityHint: HINT }),
    );
  });

  it('gives that wrapper the role the control declares', () => {
    const Box = (_props: { disabled: boolean; role: 'checkbox' }): React.JSX.Element => row();
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Box disabled role="checkbox" />
        </Tooltip>,
      ),
    );
    expect(trigger().getAttribute('role')).toBe('checkbox');
  });

  it('adds no tab stop around a disabled control on react-native-web, which reads the control itself', () => {
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable disabled>
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    expect(trigger().hasAttribute('tabindex')).toBe(false);
    tap(trigger());
    expect(bubble()).not.toBeNull();
  });

  /**
   * What a finger on a control's label lands on. jsdom has no hit testing: the
   * view laid over the control is above its label. The browser half is in
   * `harness/native/tests/overlays.spec.ts`.
   */
  const onTopOf = (label: string): HTMLElement => screen.queryByTestId('tip-cover') ?? screen.getByText(label);

  it.each([
    ['disabled', { disabled: true }],
    ['loading', { loading: true }],
  ])('opens from the label of a %s Button, by tap and by long press', (_state, props) => {
    const onClick = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Button {...props} onClick={onClick}>
            Fechar conta
          </Button>
        </Tooltip>,
      ),
    );
    tap(onTopOf('Fechar conta'));
    expect(bubble()?.textContent).toBe(HINT);
    tap(onTopOf('Fechar conta'));
    expect(bubble()).toBeNull();
    hold(onTopOf('Fechar conta'));
    expect(bubble()?.textContent).toBe(HINT);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lays nothing over a Button that takes its own press', () => {
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Button onClick={vi.fn()}>Fechar conta</Button>
        </Tooltip>,
      ),
    );
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion.
    expect(screen.queryByTestId('tip-cover')).toBeNull();
    // Its wrapper only holds its place: marked disabled, a screen reader would take that to cover the button.
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never set: a document query for absence.
    expect(screen.getByText('Fechar conta').closest('[aria-disabled]')).toBeNull();
  });

  describe.each(['web', 'android'] as const)('around a control that keeps its press while loading, on %s', (os) => {
    beforeEach(() => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    });

    it.each([
      ['Toggle', (onClick: () => void) => <Toggle loading value="mesa" onClick={onClick}>Mesa</Toggle>],
    ])('leaves a loading %s its tap, with nothing over it and not read as disabled', (_name, control) => {
      const onClick = vi.fn();
      render(
        wrap(
          <Tooltip title={HINT} dataTestId="tip">
            {control(onClick)}
          </Tooltip>,
        ),
      );
      tap(screen.queryByTestId('tip-cover') ?? trigger());
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(bubble()).toBeNull();
      expect(pressables).not.toContainEqual(expect.objectContaining({ testID: 'tip-trigger', 'aria-disabled': true }));
    });

    it('does not read a loading StatCard, which is no control, as a disabled one', () => {
      render(
        wrap(
          <Tooltip title={HINT} dataTestId="tip">
            <StatCard loading label="Receita" value="R$ 12,00" />
          </Tooltip>,
        ),
      );
      tap(onTopOf('Receita'));
      expect(bubble()?.textContent).toBe(HINT);
      // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion.
      expect(screen.queryByTestId('tip-cover')).toBeNull();
      expect(pressables).not.toContainEqual(expect.objectContaining({ testID: 'tip-trigger', 'aria-disabled': true }));
    });
  });

  /** Each of these refuses a press for a reason of its own, told by its rule and not by `disabled`. */
  it.each<[string, (onClick: () => void) => React.ReactElement]>([
    ['Input', (onClick) => <Input label="Nome" loading onClick={onClick} />],
    ['NumberField', (onClick) => <NumberField label="Pessoas" loading value={2} onChange={onClick} />],
    ['Card', (onClick) => <Card loading onClick={onClick}>Mesa 4</Card>],
    ['Carousel', (onClick) => <Carousel loading copy={COPY} items={[{ id: 'a', content: 'Mesa 4' }]} onClick={onClick} />],
    ['Chart', (onClick) => <Chart loading data={[]} onClick={onClick} />],
    ['SpecChart', (onClick) => <SpecChart loading spec={SPEC} data={[]} onClick={onClick} />],
  ])('opens on a press over a loading %s', (_name, control) => {
    const onClick = vi.fn();
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          {control(onClick)}
        </Tooltip>,
      ),
    );
    tap(screen.getByTestId('tip-cover'));
    expect(bubble()?.textContent).toBe(HINT);
    expect(onClick).not.toHaveBeenCalled();
  });

  /** A loading `Avatar` is not off: its spinner takes the pointer, and a keyboard still presses it. */
  describe.each(['web', 'android'] as const)('around a loading Avatar, on %s', (os) => {
    const draw = (onClick: () => void): void => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
      render(
        wrap(
          <Tooltip title={HINT} dataTestId="tip">
            <Avatar loading fallback="MA" onClick={onClick} dataTestId="avatar" />
          </Tooltip>,
        ),
      );
    };

    it('opens its hint on a press on the spinner, and marks nothing as disabled', () => {
      draw(vi.fn());
      tap(screen.getByTestId('avatar-loading'));
      expect(bubble()?.textContent).toBe(HINT);
      expect(pressables).not.toContainEqual(expect.objectContaining({ 'aria-disabled': true }));
      // eslint-disable-next-line test-flakiness/no-element-removal-check -- never set: a document query for absence.
      expect(screen.getByTestId('avatar').closest('[aria-disabled]')).toBeNull();
    });

    it('keeps the press of the avatar itself, told the hint, with no stop of its own', () => {
      const onClick = vi.fn();
      draw(onClick);
      const avatar = screen.getByTestId('avatar');
      // The click is what a browser sends a focused `<button>` for Enter and Space; `overlays.spec.ts` presses the keys.
      fireEvent.click(avatar);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(bubble()).toBeNull();
      const stop = os === 'web' ? { tabIndex: null } : { focusable: false };
      expect(pressables).toContainEqual(expect.objectContaining({ testID: 'tip-trigger', accessible: false, ...stop }));
      expect(pressables).toContainEqual(expect.objectContaining({ testID: 'avatar', accessibilityHint: HINT }));
    });
  });

  it('reads the wrapper of a loading Button as a busy, disabled button', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Button loading>Fechar conta</Button>
        </Tooltip>,
      ),
    );
    expect(pressables).toContainEqual(
      expect.objectContaining({ testID: 'tip-trigger', role: 'button', 'aria-disabled': true, 'aria-busy': true }),
    );
  });

  it('adds no tab stop around a loading Button on react-native-web', () => {
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Button loading>Fechar conta</Button>
        </Tooltip>,
      ),
    );
    expect(trigger().hasAttribute('tabindex')).toBe(false);
  });

  it('opens from the label of a Button showing its progress', () => {
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Button progress={{ fraction: 0.4, label: 'Enviando' }}>Fechar conta</Button>
        </Tooltip>,
      ),
    );
    tap(onTopOf('Fechar conta'));
    expect(screen.queryByTestId('tip-cover')).not.toBeNull();
    expect(bubble()?.textContent).toBe(HINT);
  });

  it('names the wrapper of a control that is off by its `accessibilityLabel` too', () => {
    const Named = (_props: { disabled: boolean; accessibilityLabel: string }): React.JSX.Element => row();
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Named disabled accessibilityLabel="Fechar conta da mesa" />
        </Tooltip>,
      ),
    );
    expect(trigger().getAttribute('aria-label')).toBe('Fechar conta da mesa');
  });

  it('makes no accessibility element of the wrapper on a device while the title is empty', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(wrap(<Tooltip title="">{row()}</Tooltip>));
    expect(pressables).toContainEqual(expect.objectContaining({ accessible: false, disabled: true }));
  });

  it.each([
    ['under a trigger at the upper left, lined up with its left', { x: 20, y: 100 }, { left: 20, top: 124 }],
    ['over a trigger in the lower half, where it would also fit under', { x: 20, y: 350 }, { left: 20, bottom: 346 }],
    ['lined up with the right of a trigger in the right half, where it would also fit from the left', { x: 400, y: 100 }, { right: 440, top: 124 }],
  ])('draws the bubble %s', (_name, at, edges) => {
    layout.resizeWindow({ width: 640, height: 568 });
    render(wrap(<Tooltip title={HINT} dataTestId="tip">{row()}</Tooltip>));
    // The trigger's box, which jsdom does not lay out.
    Object.assign(trigger(), anchorAt(at.x, at.y));
    tap(trigger());
    // react-native-web measures a box, and a size, in zero timers.
    elapse(10);
    expect(drawnAt(screen.getByTestId('popover-content-paper'))).toMatchObject(edges);
  });

  it('leaves a pressable child its own accessibility hint', () => {
    render(
      wrap(
        <Tooltip title={HINT} dataTestId="tip">
          <Pressable onPress={vi.fn()} accessibilityHint="Abre o fechamento">
            <Text>Fechar conta</Text>
          </Pressable>
        </Tooltip>,
      ),
    );
    expect(hints).toContain('Abre o fechamento');
    expect(hints).not.toContain(HINT);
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
