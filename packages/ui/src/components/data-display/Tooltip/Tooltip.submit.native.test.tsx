/**
 * The `Tooltip` over a button that sends its form: a tap sends once, a hold
 * opens the hint and sends nothing, and one that is off opens it either way.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/Button.native';
import { FormMessage } from '../../form/Form/index.native';
import { FormContainer, SubmitButton, useFormHold } from '../../form/total-form/index.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/**
 * react-native-web drops `accessibilityHint` before the DOM, so what each
 * pressable is handed is kept here by its test id. It drops
 * `importantForAccessibility` too, so a view keeps that as a data attribute.
 */
const handed = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    handed.set(String(props.testID), props);
    return createElement(native.Pressable as unknown as React.ComponentType<Record<string, unknown>>, { ...props, ref });
  });
  Pressable.displayName = 'Pressable';
  const View = forwardRef<unknown, Record<string, unknown>>((props, ref) =>
    createElement(native.View as unknown as React.ComponentType<Record<string, unknown>>, {
      ...props,
      ...(props.importantForAccessibility !== undefined && { dataSet: { hides: props.importantForAccessibility } }),
      ref,
    }),
  );
  View.displayName = 'View';
  return {
    ...native,
    Pressable,
    View,
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const HINT = 'Salva o prato no cardápio';
const NOTE = 'O preço vale a partir de hoje';
const NO_VALUES = {};
const neverDone = (): Promise<void> => new Promise(() => undefined);

let layout: LaidOut;
beforeEach(() => {
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  handed.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Waiting({ held }: { held: boolean }): null {
  useFormHold('photo', held);
  return null;
}

interface FormOptions {
  onSubmit?: () => void | Promise<void>;
  held?: boolean;
  title?: string;
  /** A second submit button, which sends the form as Enter in a field does. */
  other?: React.ReactNode;
}

const form = (child: React.ReactElement, { onSubmit = () => undefined, held = false, title = HINT, other }: FormOptions = {}): React.JSX.Element => (
  <UiProvider>
    <PortalHost>
      <FormContainer initialValues={NO_VALUES} onSubmit={onSubmit}>
        <Waiting held={held} />
        <Tooltip title={title} dataTestId="tip">
          {child}
        </Tooltip>
        {other}
        <FormMessage id="note">{NOTE}</FormMessage>
      </FormContainer>
    </PortalHost>
  </UiProvider>
);

const bubble = (): string | undefined => screen.queryByTestId('tip-content')?.textContent ?? undefined;
const words = (): HTMLElement => screen.getByText('Salvar');
const hintOf = (testID: string): unknown => handed.get(testID)?.accessibilityHint;

type Pointer = 'a mouse' | 'a finger';
const touchesOf = (target: HTMLElement, on: boolean): TouchEventInit => {
  const touch = { identifier: 1, target, pageX: 0, pageY: 0, clientX: 0, clientY: 0 } as unknown as Touch;
  return { touches: on ? [touch] : [], targetTouches: on ? [touch] : [], changedTouches: [touch] };
};
/** What a browser sends as a pointer goes down: for a finger, no mouse event yet. */
const goesDown = (node: HTMLElement, by: Pointer, init: MouseEventInit = { button: 0 }): void => {
  fireEvent.pointerDown(node, init);
  if (by === 'a finger') fireEvent.touchStart(node, touchesOf(node, true));
  else fireEvent.mouseDown(node, init);
};
/** What a browser sends as a finger lifts from what it `pressed`, before the mouse events it makes up for it. */
const lifts = (pressed: HTMLElement): void => {
  fireEvent.pointerUp(pressed, { button: 0 });
  fireEvent.touchEnd(pressed, touchesOf(pressed, false));
};

const down = async (node: HTMLElement, ms: number, by: Pointer = 'a mouse'): Promise<void> => {
  await act(async () => {
    goesDown(node, by);
    await vi.advanceTimersByTimeAsync(ms);
  });
};
/** The pointer up over `node`, and the click a browser sends after it. A finger's mouse down comes only now, on what is under it. */
const up = async (node: HTMLElement, { by = 'a mouse', pressed = node, clicks = node }: { by?: Pointer; pressed?: HTMLElement; clicks?: HTMLElement } = {}): Promise<void> => {
  await act(async () => {
    if (by === 'a finger') {
      lifts(pressed);
      fireEvent.mouseDown(node, { button: 0 });
    } else fireEvent.pointerUp(node, { button: 0 });
    fireEvent.mouseUp(node, { button: 0 });
    fireEvent.click(clicks, { detail: 1 });
    await vi.advanceTimersByTimeAsync(0);
  });
};
const press = async (node: HTMLElement, ms: number, by: Pointer = 'a mouse'): Promise<void> => {
  await down(node, ms, by);
  await up(node, { by });
};

/** A key on a button as a browser takes it: Enter clicks as it goes down and Space as it comes up, unless either is refused. */
const key = async (node: HTMLElement, name: 'Enter' | ' '): Promise<void> => {
  await act(async () => {
    const taken = fireEvent.keyDown(node, { key: name });
    if (taken && name === 'Enter') fireEvent.click(node);
    const released = fireEvent.keyUp(node, { key: name });
    if (taken && released && name === ' ') fireEvent.click(node);
    await vi.advanceTimersByTimeAsync(0);
  });
};
const tabStops = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('*')].filter((node) => node.tabIndex >= 0);

type Make = (props?: { disabled?: boolean }) => React.ReactElement;
const SUBMITS: [string, Make][] = [
  ['SubmitButton', (props) => <SubmitButton {...props}>Salvar</SubmitButton>],
  ['Button type="submit"', (props) => <Button type="submit" {...props}>Salvar</Button>],
];

describe.each(SUBMITS)('a %s that is on', (_name, make) => {
  it('sends the form once on a tap, and opens no hint', async () => {
    const onSubmit = vi.fn();
    render(form(make(), { onSubmit }));
    await press(words(), 50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeUndefined();
  });

  it('opens the hint on a hold, sends nothing on release, and sends once on the next tap', async () => {
    const onSubmit = vi.fn();
    render(form(make(), { onSubmit }));
    await press(words(), 600);
    expect(bubble()).toBe(HINT);
    expect(onSubmit).not.toHaveBeenCalled();
    await press(words(), 50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeUndefined();
  });

  it('is one Tab stop, where Enter and Space each send once', async () => {
    const onSubmit = vi.fn();
    render(form(make(), { onSubmit }));
    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(tabStops()).toEqual([button]);
    await key(button, 'Enter');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await key(button, ' ');
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

describe.each(SUBMITS)('a %s that is off', (_name, make) => {
  it.each([
    ['disabled, on a tap', { disabled: true }, false, 50],
    ['disabled, on a hold', { disabled: true }, false, 600],
    ['held by its busy form, on a tap', {}, true, 50],
    ['held by its busy form, on a hold', {}, true, 600],
  ])('opens the hint and sends nothing, %s', async (_case, props, held, ms) => {
    const onSubmit = vi.fn();
    render(form(make(props), { onSubmit, held }));
    await press(screen.getByTestId('tip-cover'), ms);
    expect(bubble()).toBe(HINT);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends nothing for a mouse press or a space bar begun while the form holds it, and once for the next', async () => {
    const onSubmit = vi.fn();
    const child = make();
    const { rerender } = render(form(child, { onSubmit, held: true }));
    await down(words(), 50);
    rerender(form(child, { onSubmit }));
    await up(words());
    expect(onSubmit).not.toHaveBeenCalled();
    rerender(form(child, { onSubmit, held: true }));
    const button = screen.getByRole('button', { name: 'Salvar' });
    fireEvent.keyDown(button, { key: ' ' });
    rerender(form(child, { onSubmit }));
    expect(fireEvent.keyUp(button, { key: ' ' })).toBe(false);
    await press(words(), 50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe.each(SUBMITS)('a %s whose form goes busy and free again under the finger', (_name, make) => {
  const child = make();

  it.each<[string, Pointer, number, number, string | undefined]>([
    ['opens the hint and sends nothing, held for long', 'a mouse', 600, 0, HINT],
    ['opens the hint and sends nothing, held for long', 'a finger', 600, 0, HINT],
    ['sends once and opens no hint, let go soon', 'a mouse', 50, 1, undefined],
    ['sends once and opens no hint, let go soon', 'a finger', 50, 1, undefined],
  ])('%s by %s', async (_case, by, ms, sent, shown) => {
    const onSubmit = vi.fn();
    const { rerender } = render(form(child, { onSubmit }));
    await down(words(), 100, by);
    rerender(form(child, { onSubmit, held: true }));
    await act(() => vi.advanceTimersByTimeAsync(ms));
    rerender(form(child, { onSubmit }));
    await up(words(), { by });
    expect(onSubmit).toHaveBeenCalledTimes(sent);
    expect(bubble()).toBe(shown);
  });

  it('opens the hint and sends nothing more, held while the form is sent by another way', async () => {
    const waiting: (() => void)[] = [];
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => void waiting.push(resolve)));
    render(form(child, { onSubmit, other: <Button type="submit">Enviar</Button> }));
    await down(words(), 100);
    await act(async () => void fireEvent.click(screen.getByText('Enviar')));
    await act(() => vi.advanceTimersByTimeAsync(600));
    await act(async () => waiting.forEach((finish) => finish()));
    await up(words());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(bubble()).toBe(HINT);
  });

  it.each<[Pointer, string, number, number]>([
    ['a mouse', 'begun before the hint', 100, 600],
    ['a mouse', 'begun after it (closed before FUT-8967)', 700, 60],
    ['a finger', 'begun before the hint', 100, 600],
    ['a finger', 'begun after it (closed before FUT-8967)', 700, 60],
  ])('keeps the hint open, let go by %s in a busy spell %s, and closes it on the next tap', async (by, _case, before, after) => {
    const onSubmit = vi.fn();
    const { rerender } = render(form(child, { onSubmit }));
    const pressed = words();
    await down(pressed, before, by);
    rerender(form(child, { onSubmit, held: true }));
    await act(() => vi.advanceTimersByTimeAsync(after));
    // The cover came under the pointer. A mouse went down on the button, so a browser clicks what holds both; a finger's mouse events are all the cover's.
    const cover = screen.getByTestId('tip-cover');
    await up(cover, { by, pressed, clicks: by === 'a finger' ? cover : screen.getByTestId('tip-trigger') });
    expect(bubble()).toBe(HINT);
    await press(cover, 50, by);
    expect(bubble()).toBeUndefined();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes the hint on the next tap when no click followed the hold, as on a phone', async () => {
    const { rerender } = render(form(child));
    await down(words(), 100, 'a finger');
    rerender(form(child, { held: true }));
    await act(() => vi.advanceTimersByTimeAsync(600));
    lifts(words());
    expect(bubble()).toBe(HINT);
    await press(screen.getByTestId('tip-cover'), 50, 'a finger');
    expect(bubble()).toBeUndefined();
  });

  it.each([0, 1])('opens the hint for a click with no press before it that counts %i clicks, after an earlier hold, and closes it for the next', async (detail) => {
    const { rerender } = render(form(child));
    await press(words(), 600);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(bubble()).toBeUndefined();
    rerender(form(child, { held: true }));
    fireEvent.click(screen.getByTestId('tip-trigger'), { detail });
    expect(bubble()).toBe(HINT);
    fireEvent.click(screen.getByTestId('tip-trigger'), { detail });
    expect(bubble()).toBeUndefined();
  });

  it.each<[string, Pointer, () => Promise<void> | void, () => void]>([
    ['let go before the spell, with its click', 'a mouse', () => up(words()), () => undefined],
    ['let go in the spell, with no click', 'a finger', () => undefined, () => lifts(words())],
  ])('closes the hint of a hold %s, by %s, for a click with no press before it, and hears the taps after', async (_case, by, before, during) => {
    const { rerender } = render(form(child));
    await down(words(), 600, by);
    await before();
    rerender(form(child, { held: true }));
    during();
    expect(bubble()).toBe(HINT);
    fireEvent.click(screen.getByTestId('tip-trigger'));
    expect(bubble()).toBeUndefined();
    await press(screen.getByTestId('tip-cover'), 0);
    expect(bubble()).toBe(HINT);
    await press(screen.getByTestId('tip-cover'), 0);
    expect(bubble()).toBeUndefined();
  });

  it.each([
    ['after the hold', false],
    ['before it and let go after', true],
  ])('closes the hint of a hold for Enter on the wrapper, pressed %s', async (_case, early) => {
    const { rerender } = render(form(child, { held: true }));
    const wrapper = screen.getByTestId('tip-trigger');
    if (early) fireEvent.keyDown(wrapper, { key: 'Enter' });
    rerender(form(child));
    await press(words(), 600);
    rerender(form(child, { held: true }));
    expect(bubble()).toBe(HINT);
    if (!early) fireEvent.keyDown(wrapper, { key: 'Enter' });
    fireEvent.keyUp(wrapper, { key: 'Enter' });
    expect(bubble()).toBeUndefined();
  });

  it('takes no hold for its own `disabled`, given under the finger', async () => {
    const { rerender } = render(form(child));
    await down(words(), 100);
    rerender(form(make({ disabled: true })));
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(bubble()).toBeUndefined();
  });

  it('closes the hint on the second tap while the form holds it', async () => {
    render(form(child, { held: true }));
    await press(screen.getByTestId('tip-cover'), 50);
    expect(bubble()).toBe(HINT);
    await press(screen.getByTestId('tip-cover'), 50);
    expect(bubble()).toBeUndefined();
  });
});

const settle = async (send: () => void): Promise<void> => {
  await act(async () => {
    send();
    await vi.advanceTimersByTimeAsync(0);
  });
};
/** A mouse button down and up, with the click a browser gives for the first one alone. */
const clicked = (node: HTMLElement, init: MouseEventInit): Promise<void> =>
  settle(() => {
    goesDown(node, 'a mouse', init);
    fireEvent.pointerUp(node, init);
    fireEvent.mouseUp(node, init);
    if (init.button === 0) fireEvent.click(node, { ...init, detail: 1 });
    else fireEvent.contextMenu(node, init);
  });
/** A key where a person's lands: the button stays the Tab stop while it is off. */
const keyed =
  (name: 'Enter' | ' ') =>
  (node: HTMLElement, wrapper: HTMLElement | null): Promise<void> =>
    key((wrapper ?? node).querySelector('button') ?? node.closest('button') ?? node, name);
/** A key on the wrapper, a plain element that takes no focus in a browser and that a key gives no click. */
const keyedOnWrapper =
  (name: 'Enter' | ' ') =>
  (node: HTMLElement, wrapper: HTMLElement | null): Promise<void> =>
    settle(() => {
      fireEvent.keyDown(wrapper ?? node, { key: name });
      fireEvent.keyUp(wrapper ?? node, { key: name });
    });

const INPUTS = {
  'a mouse': (node) => clicked(node, { button: 0 }),
  'a Ctrl+click': (node) => clicked(node, { button: 0, ctrlKey: true }),
  'the right button': (node) => clicked(node, { button: 2 }),
  'a finger': (node) => press(node, 0, 'a finger'),
  Enter: keyed('Enter'),
  Space: keyed(' '),
  'Enter on the wrapper': keyedOnWrapper('Enter'),
  'Space on the wrapper': keyedOnWrapper(' '),
  'a click with no press': (node, wrapper) => settle(() => void fireEvent.click(wrapper ?? node)),
} satisfies Record<string, (node: HTMLElement, wrapper: HTMLElement | null) => Promise<void>>;

type Hint = 'open' | 'closed';
/** [input, hint before it, form, hint after it, sends]: what the Tooltip answered before a hold outlived a busy spell, so that
 * no row is the exception that spell asked for (those are the cases above). */
const ANSWERS: ReadonlyArray<readonly [keyof typeof INPUTS, Hint, 'busy' | 'idle', Hint, number]> = [
  ['a mouse', 'open', 'busy', 'closed', 0],
  ['a mouse', 'open', 'idle', 'closed', 1],
  ['a mouse', 'closed', 'busy', 'open', 0],
  ['a mouse', 'closed', 'idle', 'closed', 1],
  ['a Ctrl+click', 'open', 'busy', 'closed', 0],
  ['a Ctrl+click', 'open', 'idle', 'open', 0],
  ['a Ctrl+click', 'closed', 'busy', 'open', 0],
  ['a Ctrl+click', 'closed', 'idle', 'closed', 0],
  ['the right button', 'open', 'busy', 'open', 0],
  ['the right button', 'open', 'idle', 'open', 0],
  ['the right button', 'closed', 'busy', 'closed', 0],
  ['the right button', 'closed', 'idle', 'closed', 0],
  ['a finger', 'open', 'busy', 'closed', 0],
  ['a finger', 'open', 'idle', 'closed', 1],
  ['a finger', 'closed', 'busy', 'open', 0],
  ['a finger', 'closed', 'idle', 'closed', 1],
  ['Enter', 'open', 'busy', 'open', 0],
  ['Enter', 'open', 'idle', 'closed', 1],
  ['Enter', 'closed', 'busy', 'closed', 0],
  ['Enter', 'closed', 'idle', 'closed', 1],
  ['Space', 'open', 'busy', 'open', 0],
  ['Space', 'open', 'idle', 'closed', 1],
  ['Space', 'closed', 'busy', 'closed', 0],
  ['Space', 'closed', 'idle', 'closed', 1],
  ['Enter on the wrapper', 'open', 'busy', 'closed', 0],
  ['Enter on the wrapper', 'closed', 'busy', 'open', 0],
  ['Space on the wrapper', 'open', 'busy', 'open', 0],
  ['Space on the wrapper', 'closed', 'busy', 'closed', 0],
  ['a click with no press', 'open', 'busy', 'closed', 0],
  ['a click with no press', 'open', 'idle', 'open', 0],
  ['a click with no press', 'closed', 'busy', 'open', 0],
  ['a click with no press', 'closed', 'idle', 'closed', 0],
];

describe.each(SUBMITS)('a %s after a hold on it', (_name, make) => {
  it.each(ANSWERS)('%s, the hint %s and the form %s: leaves the hint %s and sends %i', async (input, before, state, after, sends) => {
    const child = make();
    const onSubmit = vi.fn();
    const { rerender } = render(form(child, { onSubmit }));
    await press(words(), 600);
    if (before === 'closed') await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(bubble() === undefined).toBe(before === 'closed');
    rerender(form(child, { onSubmit, held: state === 'busy' }));
    expect(screen.queryAllByTestId('tip-cover')).toHaveLength(state === 'idle' ? 0 : 1);
    await INPUTS[input](screen.queryByTestId('tip-cover') ?? words(), state === 'busy' ? screen.getByTestId('tip-trigger') : null);
    expect(bubble() === undefined).toBe(after === 'closed');
    expect(onSubmit).toHaveBeenCalledTimes(sends);
  });
});

describe('a form that is being sent', () => {
  it.each([50, 600])('has its SubmitButton open the hint and send nothing more, pressed for %i ms', async (ms) => {
    const onSubmit = vi.fn(neverDone);
    render(form(<SubmitButton>Salvar</SubmitButton>, { onSubmit }));
    await press(words(), 50);
    expect(bubble()).toBeUndefined();
    await press(screen.getByTestId('tip-cover'), ms);
    expect(bubble()).toBe(HINT);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('has the wrapper of its SubmitButton read as off and busy on a device, with both texts', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(form(<SubmitButton describedBy="note">Salvar</SubmitButton>, { onSubmit: neverDone }));
    await press(words(), 50);
    expect(handed.get('tip-trigger')).toMatchObject({
      'aria-disabled': true,
      'aria-busy': true,
      accessibilityHint: `${NOTE} ${HINT}`,
    });
  });

  it('leaves a Button type="submit" on, as it is without a Tooltip', async () => {
    render(form(<Button type="submit">Salvar</Button>, { onSubmit: neverDone }));
    await press(words(), 50);
    expect(screen.queryAllByTestId('tip-cover')).toHaveLength(0);
  });
});

describe('what a SubmitButton with a `describedBy` is read with', () => {
  it('is its own text and then the hint, on the button that is on', () => {
    render(form(<SubmitButton describedBy="note">Salvar</SubmitButton>));
    expect(hintOf('total-form-submit')).toBe(`${NOTE} ${HINT}`);
    expect(screen.getByRole('button', { name: 'Salvar' }).getAttribute('aria-describedby')).toBe('note');
  });

  it.each([
    ['disabled', true, false],
    ['held by its busy form', false, true],
  ])('is both on the wrapper that stands for it, %s', (_case, disabled, held) => {
    render(
      form(
        <SubmitButton describedBy="note" disabled={disabled}>
          Salvar
        </SubmitButton>,
        { held },
      ),
    );
    expect(hintOf('tip-trigger')).toBe(`${NOTE} ${HINT}`);
  });

  it('is its own text alone under an empty title, and a tap still sends once', async () => {
    const onSubmit = vi.fn();
    render(form(<SubmitButton describedBy="note">Salvar</SubmitButton>, { onSubmit, title: '' }));
    expect(hintOf('total-form-submit')).toBe(NOTE);
    await press(words(), 600);
    expect(bubble()).toBeUndefined();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('a SubmitButton that is off, on Android', () => {
  const hidden = (): Element | null => screen.getByTestId('tip-trigger').querySelector(':scope > [data-hides="no-hide-descendants"]');
  beforeEach(() => void vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android'));

  const isOneStop = (name: string): void => {
    expect(handed.get('tip-trigger')).toMatchObject({ 'aria-disabled': true, 'aria-label': name, accessibilityHint: HINT });
    expect(hidden()?.contains(screen.getByTestId('total-form-submit'))).toBe(true);
  };

  it.each([
    ['disabled', { disabled: true }, false, 'Salvar'],
    ['held by its busy form', {}, true, 'Salvar'],
    ['showing its progress', { progress: { label: 'Enviando foto', fraction: 0.4 } }, false, 'Enviando foto'],
  ])('is one stop named by the words it shows, with the hint, %s', (_case, props, held, name) => {
    render(form(<SubmitButton {...props}>Salvar</SubmitButton>, { held }));
    isOneStop(name);
  });

  it('is one stop named by its label, with the hint, while its form is being sent', async () => {
    render(form(<SubmitButton>Salvar</SubmitButton>, { onSubmit: neverDone }));
    await press(words(), 50);
    isOneStop('Salvar');
  });
});

describe('a Button type="submit" with an `aria-describedby`', () => {
  it('is read with its own text and then the hint', () => {
    render(
      form(
        <Button type="submit" aria-describedby="note">
          Salvar
        </Button>,
      ),
    );
    expect(hintOf('tip-trigger')).toBe(`${NOTE} ${HINT}`);
  });
});

it('opens the hint of a Button type="submit" in no form on a hold, and none on a tap', async () => {
  render(
    <UiProvider>
      <PortalHost>
        <Tooltip title={HINT} dataTestId="tip">
          <Button type="submit">Salvar</Button>
        </Tooltip>
      </PortalHost>
    </UiProvider>,
  );
  await press(words(), 50);
  expect(bubble()).toBeUndefined();
  await press(words(), 600);
  expect(bubble()).toBe(HINT);
});

it("takes a `describedBy` that is no id on a component of the caller's", () => {
  const Own = ({ describedBy }: { describedBy: React.ReactNode }): React.JSX.Element => <SubmitButton>{describedBy}</SubmitButton>;
  render(form(<Own describedBy={<Text>Salvar</Text>} />));
  expect(hintOf('tip-trigger')).toBe(HINT);
});

it('gives a hold of its own to no child that takes no press', () => {
  const seen = vi.fn();
  const Plain = (props: { children: string }): React.JSX.Element => {
    seen(Object.keys(props));
    return <Text>{props.children}</Text>;
  };
  render(form(<Plain>Prato do dia</Plain>));
  expect(seen).toHaveBeenCalled();
  expect(seen).not.toHaveBeenCalledWith(expect.arrayContaining(['onLongPress']));
});
