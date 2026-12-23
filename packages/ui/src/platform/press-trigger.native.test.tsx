/**
 * The trigger that `HoverCard` and `InteractiveTooltip` share: what a press on each kind of child does,
 * and what the box round the child is while it does it.
 */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Switch as OwnSwitch, Text, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawnAt, layOut, type LaidOut } from './__tests__/laid-out';
import { goBack, tapAt } from './__tests__/pressed-layer';
import { usePressTrigger } from './press-trigger.native';
import { Avatar } from '../components/data-display/Avatar/Avatar.native';
import { Chip } from '../components/data-display/Chip/Chip.native';
import { HoverCard } from '../components/data-display/HoverCard/index.native';
import { InteractiveTooltip } from '../components/data-display/InteractiveTooltip/index.native';
import { Button } from '../components/form/Button/Button.native';
import { Checkbox } from '../components/form/Checkbox/Checkbox.native';
import { Input } from '../components/form/Input/Input.native';
import { RadioGroup } from '../components/form/RadioGroup/RadioGroup.native';
import { Slider } from '../components/form/Slider/Slider.native';
import { Switch } from '../components/form/Switch/Switch.native';
import { Toggle } from '../components/form/Toggle/Toggle.native';
import { ToggleGroup } from '../components/form/ToggleGroup/ToggleGroup.native';

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

interface Told {
  onOpen: () => void;
  onClose: () => void;
}

/** Each piece round a trigger, by the id its open panel has. */
const PIECES: [name: string, panel: string, layer: string, draw: (child: React.ReactElement, told?: Told) => React.ReactElement][] = [
  [
    'HoverCard',
    'tip',
    'tip-layer',
    (child, told) => (
      <HoverCard testID="tip" loadingText="Carregando" trigger={child} {...told}>Dois pedidos</HoverCard>
    ),
  ],
  [
    'InteractiveTooltip',
    'tip-content',
    'tip-layer',
    (child, told) => (
      <InteractiveTooltip testID="tip" hoverContent="95%" pinnedContent="Dois pedidos" onPin={told?.onOpen} onUnpin={told?.onClose}>
        {child}
      </InteractiveTooltip>
    ),
  ],
];

// eslint-disable-next-line test-flakiness/no-element-removal-check -- it tells open from closed; a press is answered inside act.
const isOpen = (): boolean => screen.queryByTestId('tip-layer') !== null;
const told = () => ({ onOpen: vi.fn(), onClose: vi.fn() });
const box = (container: HTMLElement): HTMLElement => container.firstElementChild as HTMLElement;

/** A finger down, held, and up again, with the click a browser then sends. */
async function hold(on: HTMLElement, ms: number, whileDown: () => void): Promise<void> {
  vi.useFakeTimers();
  try {
    fireEvent.mouseDown(on, { button: 0 });
    await act(async () => vi.advanceTimersByTime(ms));
    whileDown();
    fireEvent.mouseUp(on, { button: 0 });
    fireEvent.click(on);
    // The press lets go of its look a moment after the finger does.
    await act(async () => vi.advanceTimersByTime(200));
  } finally {
    vi.useRealTimers();
  }
}

const OPTIONS = [{ value: 'a', label: 'Dinheiro' }, { value: 'b', label: 'Pix' }];
type Change = (...args: unknown[]) => void;
const CHANGED: [name: string, role: string, draw: (change: Change) => React.ReactElement, marked: boolean][] = [
  ['Switch', 'checkbox', (change) => <Switch label="Aberta" onChange={change} />, true],
  ['Switch a host holds', 'checkbox', (change) => <Switch checked onChange={change} />, true],
  ['Checkbox', 'checkbox', (change) => <Checkbox onChange={change} />, true],
  ['Checkbox a host holds', 'checkbox', (change) => <Checkbox checked label="Pago" onChange={change} />, true],
  ['Toggle', 'button', (change) => <Toggle value="a" onChange={change}>Aberta</Toggle>, true],
  ['RadioGroup', 'radio', (change) => <RadioGroup options={[OPTIONS[0]!]} onChange={change} />, false],
  ['RadioGroup on the option it holds', 'radio', (change) => <RadioGroup options={[OPTIONS[0]!]} value="a" onChange={change} />, false],
  ['ToggleGroup', 'button', (change) => <ToggleGroup variant="single" options={[OPTIONS[0]!]} value={null} onChange={change} />, false],
];

describe.each(PIECES)('%s (native), round a control that a press changes', (_piece, panel, layer, draw) => {
  it.each(CHANGED)('opens as %s changes, once', async (_name, role, control, marked) => {
    const change = vi.fn();
    const said = told();
    render(draw(control(change), said));
    const pressed = screen.getByRole(role);
    if (marked) expect(pressed.getAttribute('aria-expanded')).toBe('false');
    await hold(pressed, 20, () => expect(isOpen()).toBe(false));
    expect(screen.getByTestId(panel)).toBeTruthy();
    expect(change).toHaveBeenCalledTimes(1);
    expect(said.onOpen).toHaveBeenCalledTimes(1);
    expect(said.onClose).not.toHaveBeenCalled();
    // ARIA gives neither a radio nor a group of buttons an open state to say.
    expect(document.querySelectorAll('[aria-expanded="true"]')).toHaveLength(marked ? 1 : 0);
  });

  it.each([
    ['Switch', (change: Change) => <Switch testID="ctl" label="Aberta" onChange={change} />],
    ['Checkbox', (change: Change) => <Checkbox testID="ctl" onChange={change} />],
  ])('opens as a %s is changed by the space bar', (_name, control) => {
    const change = vi.fn();
    render(draw(control(change)));
    fireEvent.keyDown(screen.getByRole('checkbox'), { key: ' ' });
    expect(isOpen()).toBe(true);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Switch', 'checkbox', (change: Change) => <Switch label="Aberta" onChange={change} />],
    ['Checkbox', 'checkbox', (change: Change) => <Checkbox onChange={change} />],
    ['Toggle', 'button', (change: Change) => <Toggle value="a" onChange={change}>Aberta</Toggle>],
  ])('changes a %s by the press that closes, which lands on the layer over it', async (_name, role, control) => {
    const change = vi.fn();
    const said = told();
    render(draw(control(change), said));
    const pressed = screen.getByRole(role);
    const at = { x: 100, y: 200, left: 100, top: 200, width: 40, height: 20, right: 140, bottom: 220 };
    pressed.getBoundingClientRect = () => ({ ...at, toJSON: () => at });
    fireEvent.click(pressed);
    // Under the control itself, not under the wider box a `Switch` draws round it.
    await waitFor(() => expect(drawnAt(screen.getByTestId(`${layer}-panel`)).top).toBeGreaterThanOrEqual(220));
    tapAt(`${layer}-backdrop`, 110, 210);
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(change).toHaveBeenCalledTimes(2);
    expect(said.onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(pressed));
  });

  it('closes over a group of options and leaves its choice alone', async () => {
    const change = vi.fn();
    render(draw(<RadioGroup dataTestId="pay" options={OPTIONS} onChange={change} />));
    fireEvent.click(screen.getAllByRole('radio')[0]!);
    await waitFor(() => expect(drawnAt(screen.getByTestId(`${layer}-panel`)).top).toBeGreaterThan(0));
    tapAt(`${layer}-backdrop`, 0, 0);
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(change).toHaveBeenCalledTimes(1);
  });

  type HostProps = { checked?: boolean; value?: unknown; role?: 'switch'; onChange?: Change; onValueChange?: Change };
  it.each<[string, HostProps]>([
    ['a check', { checked: false, onChange: () => 'saved' }],
    ['a boolean value', { value: false, onValueChange: () => 'saved' }],
    ['a role alone', { role: 'switch', value: 'off', onChange: () => 'saved' }],
  ])('tells a control of the host by %s, opens beside its change and gives it its own answer', (_by, props) => {
    const answers: unknown[] = [];
    // It passes on no press it is given: its change is all it tells.
    const Host = React.forwardRef<View, HostProps>(({ onChange, onValueChange }, ref) => (
      <Pressable ref={ref} testID="host" onPress={() => answers.push((onChange ?? onValueChange)?.())} />
    ));
    Host.displayName = 'Host';
    render(draw(<Host {...props} />));
    fireEvent.click(screen.getByTestId('host'));
    expect(answers).toEqual(['saved']);
    expect(isOpen()).toBe(true);
  });

  it('opens beside the Switch of React Native itself, which has a value and no role to read', () => {
    const change = vi.fn();
    render(draw(<OwnSwitch testID="own" value={false} onValueChange={change} />));
    fireEvent.click(screen.getByRole('switch'));
    expect(change).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);
  });

  it.each([
    ['Checkbox', 'checkbox', (ref: React.Ref<View>) => <Checkbox ref={ref} />],
    ['Toggle', 'button', (ref: React.Ref<View>) => <Toggle ref={ref} value="a">Aberta</Toggle>],
  ])('gives the host the ref it put on a %s', (_name, role, control) => {
    const ref = React.createRef<View>();
    render(draw(control(ref)));
    expect(ref.current).toBe(screen.getByRole(role));
  });

  it('opens nothing from one that is off', () => {
    render(draw(<Switch disabled checked onChange={vi.fn()} />));
    fireEvent.click(screen.getByRole('checkbox'));
    expect(isOpen()).toBe(false);
  });
});

describe.each(PIECES)('%s (native), round a field or a slider', (_piece, _panel, _layer, draw) => {
  it.each([
    ['Input', () => <Input label="Nome" onChange={vi.fn()} />],
    ['Input a host reads by its default', () => <Input label="Nome" defaultValue="Ana" />],
    ['TextInput', () => <TextInput onChangeText={vi.fn()} />],
  ])('leaves %s to its typing, and opens nothing', (_name, field) => {
    const { container } = render(draw(field()));
    const input = screen.getByRole('textbox');
    fireEvent.mouseDown(input, { button: 0 });
    fireEvent.mouseUp(input, { button: 0 });
    fireEvent.click(input);
    for (const key of ['a', ' ', 'Enter']) {
      fireEvent.keyDown(input, { key });
      fireEvent.keyUp(input, { key });
    }
    fireEvent.change(input, { target: { value: 'Bia' } });
    fireEvent.click(box(container));
    expect(isOpen()).toBe(false);
    // It is no stop, and says nothing over the field.
    expect(box(container).hasAttribute('tabindex')).toBe(false);
    expect(box(container).hasAttribute('aria-disabled')).toBe(false);
  });

  it.each([
    ['Input', <Input key="i" label="Nome" />],
    ['TextInput', <TextInput key="t" />],
  ])('is not opened by typing in a bare %s, which has no prop to tell it by', (_name, field) => {
    render(draw(field));
    const input = screen.getByRole('textbox');
    for (const key of ['a', ' ', 'Enter']) {
      fireEvent.keyDown(input, { key });
      fireEvent.keyUp(input, { key });
    }
    fireEvent.change(input, { target: { value: 'Bia' } });
    expect(isOpen()).toBe(false);
  });

  it('leaves a Slider to its finger', () => {
    render(draw(<Slider value={20} onChange={vi.fn()} aria-label="Volume" />));
    fireEvent.click(screen.getByRole('slider'));
    expect(isOpen()).toBe(false);
  });
});

describe.each(PIECES)('%s (native), round a child with no press of its own', (_piece, panel, _layer, draw) => {
  const PLAIN: [string, React.ReactElement][] = [
    ['Avatar', <Avatar key="a" testID="child" alt="Ana" />],
    ['Chip', <Chip key="c" testID="child" label="Salão" />],
    ['Text', <Text key="t" testID="child">Mesa 4</Text>],
  ];

  it.each(PLAIN)('opens once from a tap on %s, and from one held, as the finger is lifted', async (_name, child) => {
    for (const ms of [20, 700]) {
      const said = told();
      const { unmount } = render(draw(child, said));
      await hold(screen.getByTestId('child'), ms, () => expect(isOpen()).toBe(false));
      expect(screen.getByTestId(panel)).toBeTruthy();
      expect(said.onOpen).toHaveBeenCalledTimes(1);
      expect(said.onClose).not.toHaveBeenCalled();
      unmount();
    }
  });

  it.each(PLAIN)('gives the focus back to the button round %s, which a key then opens again', async (_name, child) => {
    const { container } = render(draw(child));
    fireEvent.click(screen.getByTestId('child'));
    goBack();
    const button = box(container);
    await waitFor(() => expect(document.activeElement).toBe(button));
    // A `<button>`: the browser itself turns Enter and the space bar into a click on it.
    expect(button.tagName).toBe('BUTTON');
    fireEvent.click(button);
    expect(isOpen()).toBe(true);
  });

  it('has the focus on that button before its Modal opens, which gives back at its own time what had it', () => {
    const { container } = render(draw(<Avatar testID="child" alt="Ana" />));
    const child = screen.getByTestId('child');
    // As a browser's press leaves it: on the child under the finger, which is no stop.
    child.tabIndex = -1;
    // eslint-disable-next-line test-flakiness/no-focus-check -- this gives the focus, it asserts none.
    child.focus();
    const focused: (EventTarget | null)[] = [];
    const note = (event: Event): void => void focused.push(event.target);
    document.addEventListener('focusin', note);
    fireEvent.click(child);
    document.removeEventListener('focusin', note);
    expect(isOpen()).toBe(true);
    expect(focused[0]).toBe(box(container));
  });

  it('opens from a bare Pressable, which takes the touch though it has no handler, and is the one stop', () => {
    const { container } = render(draw(<Pressable testID="own" aria-label="Mesa 4" />));
    const bare = container.querySelector<HTMLElement>('[aria-label="Mesa 4"]')!;
    expect(bare.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    fireEvent.click(bare);
    expect(isOpen()).toBe(true);
  });

  it('leaves the press to a component whose props show none, and opens nothing by it', () => {
    const own = vi.fn();
    const Own = () => <Pressable accessibilityLabel="Enviar" onPress={own} />;
    render(draw(<Own />));
    fireEvent.click(screen.getByLabelText('Enviar'));
    expect(own).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it('leaves a button the one stop of the trigger', () => {
    const { container } = render(draw(<Button>Mesa 4</Button>));
    expect(box(container).hasAttribute('tabindex')).toBe(false);
    expect(box(container).hasAttribute('role')).toBe(false);
  });

  it('leaves the focus in what is opened again before it was given back', async () => {
    render(draw(<Button>Mesa 4</Button>));
    const pressed = screen.getByRole('button');
    vi.useFakeTimers();
    try {
      fireEvent.click(pressed);
      // The two presses are two turns.
      await act(async () => vi.runAllTimers());
      goBack();
      expect(isOpen()).toBe(false);
      fireEvent.click(pressed);
      const focus = vi.spyOn(pressed, 'focus');
      act(() => vi.runAllTimers());
      expect(isOpen()).toBe(true);
      expect(focus).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the empty space beside a trigger (native)', () => {
  const pointer = (element: Element): string => getComputedStyle(element).pointerEvents;

  it.each([
    ['Button', <Button key="b">Mesa 4</Button>],
    ['Avatar', <Avatar key="a" alt="Ana" />],
    ['Text', <Text key="t">Mesa 4</Text>],
    ['Switch', <Switch key="s" />],
  ])('is no part of a HoverCard round a %s, whose box keeps the width of its column', (_name, child) => {
    const { container } = render(PIECES[0]![3](child));
    // A browser gives a press there to what is behind it; the child keeps its own.
    expect(pointer(box(container))).toBe('none');
    expect(pointer(box(container).firstElementChild!)).not.toBe('none');
    expect(getComputedStyle(box(container)).alignSelf).not.toBe('flex-start');
  });

  it('is not a HoverCard trigger inside a Switch either, whose own box is as wide as its column', () => {
    const { container } = render(PIECES[0]![3](<Switch label="Aberta" />));
    fireEvent.click(box(container).firstElementChild!);
    expect(isOpen()).toBe(false);
  });

  it('pins an InteractiveTooltip, whose wrapper is a block on the web, and runs no press of the child', () => {
    const press = vi.fn();
    const { container } = render(PIECES[1]![3](<Button onClick={press}>Mesa 4</Button>));
    expect(pointer(box(container))).not.toBe('none');
    fireEvent.click(box(container));
    expect(isOpen()).toBe(true);
    expect(press).not.toHaveBeenCalled();
  });
});

/** Neither reaches the page in a browser, so they are read off what the trigger draws. */
describe('what only a device hears of a trigger with no press of its own (native)', () => {
  it('keeps the child a node to be touched, and opens for VoiceOver, which presses the middle of the box', () => {
    const onToggle = vi.fn();
    const options = { open: false, active: true, onToggle, testID: 'tip', namesChild: true, hugs: false, wholeBox: false };
    const { result } = renderHook(() => usePressTrigger({ ...options, child: <View /> }));
    const { onAccessibilityTap, children } = result.current.element.props as {
      onAccessibilityTap: () => void;
      children: React.ReactElement<{ collapsable?: boolean }>;
    };
    expect(children.props.collapsable).toBe(false);
    onAccessibilityTap();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
