import { act, fireEvent, render as renderBare, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HoverCard, type HoverCardProps } from './index.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { goBack, standAt, tapAt } from '../../../platform/__tests__/pressed-layer';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';

const motion = vi.hoisted(() => vi.fn(() => false));
vi.mock('../../../platform/reduced-motion.native', () => ({
  useReducedMotion: () => motion(),
  isReducedMotion: () => motion(),
}));

const Card = React.forwardRef<View, Partial<HoverCardProps>>((props, ref) => (
  <HoverCard ref={ref} loadingText="Carregando" {...props} />
));
Card.displayName = 'Card';

const Clicked = React.forwardRef<View, { onClick?: () => void; testID?: string }>(({ onClick, testID }, ref) => (
  <Pressable ref={ref} testID={testID} onPress={onClick}><Text>Mesa 4</Text></Pressable>
));
Clicked.displayName = 'Clicked';

const WINDOW = { width: 320, height: 568 };
const CARD = { width: 200, height: 100 };

/** Until the next test, whose `beforeEach` takes it back. */
const askForLessMotion = (): void => void motion.mockReturnValue(true);

let layout: LaidOut;
beforeEach(() => {
  motion.mockReturnValue(false);
  layout = layOut(WINDOW, CARD);
});
afterEach(() => layout.undo());

const render = (ui: React.ReactElement, mode: 'light' | 'dark' = 'light') =>
  renderBare(<UiProvider theme={createUiTheme({ mode })}>{ui}</UiProvider>);

const trigger = (): HTMLElement => screen.getByTestId('hover-card-trigger');
const card = (): HTMLElement => screen.getByTestId('hover-card-content');
const closed = (): Promise<void> => waitFor(() => expect(screen.queryByTestId('hover-card-content')).toBeNull());
const tap = (x: number, y: number): void => tapAt('hover-card-layer-backdrop', x, y);

function open(props: Partial<HoverCardProps> = {}, mode?: 'light' | 'dark') {
  const view = render(
    <Card trigger={<Button>Mesa 4</Button>} title="Mesa 4" {...props}>
      {props.children ?? 'Dois pedidos'}
    </Card>,
    mode,
  );
  standAt('hover-card-trigger', 100, 200);
  fireEvent.click(trigger());
  return view;
}

describe('HoverCard (native): opening and closing', () => {
  it('opens on a press, beside the press of the trigger itself, each told once', async () => {
    const onPress = vi.fn();
    const onOpen = vi.fn();
    const onClose = vi.fn();
    open({ trigger: <Button onClick={onPress}>Mesa 4</Button>, onOpen, onClose });
    expect(card()).toBeTruthy();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    // The second press lands on the layer, over the trigger, once the card has been placed.
    await waitFor(() => expect(drawnAt(screen.getByTestId('hover-card-layer-panel')).top).toBe(228));
    tap(110, 210);
    await closed();
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a press outside, which is not a press of the trigger', async () => {
    const onPress = vi.fn();
    const onClose = vi.fn();
    open({ trigger: <Button onClick={onPress}>Mesa 4</Button>, onClose });
    tap(5, 500);
    await closed();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Back, and opens again', async () => {
    const onClose = vi.fn();
    open({ onClose });
    goBack();
    await closed();
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger());
    expect(card()).toBeTruthy();
  });

  it('gives the focus back to its trigger', async () => {
    open();
    goBack();
    await closed();
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it('says on the trigger whether it is open', async () => {
    open();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    goBack();
    await closed();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens nothing while it is disabled, and leaves the trigger its own press', () => {
    const onPress = vi.fn();
    const onOpen = vi.fn();
    render(<Card disabled trigger={<Button onClick={onPress}>Mesa 4</Button>} onOpen={onOpen}>Dois pedidos</Card>);
    fireEvent.click(trigger());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('hover-card-content')).toHaveLength(0);
    // The box round the trigger is no control: marked disabled, it would cover the button for a screen reader.
    expect(trigger().parentElement!.hasAttribute('aria-disabled')).toBe(false);
  });

  it('hides when it is disabled while open, and says nothing of it', async () => {
    const onClose = vi.fn();
    const at = (disabled: boolean) => (
      <Card disabled={disabled} trigger={<Button>Mesa 4</Button>} onClose={onClose}>Dois pedidos</Card>
    );
    const { rerender } = renderBare(at(false));
    fireEvent.click(trigger());
    expect(card()).toBeTruthy();
    rerender(at(true));
    await closed();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opens nothing from a disabled button', () => {
    render(<Card trigger={<Button disabled>Mesa 4</Button>}>Dois pedidos</Card>);
    fireEvent.click(trigger());
    expect(screen.queryAllByTestId('hover-card-content')).toHaveLength(0);
  });

  it('leaves nothing running when it is unmounted open', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      const { unmount } = open({ pulse: true });
      unmount();
      act(() => vi.advanceTimersByTime(5000));
      expect(error).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      error.mockRestore();
    }
  });
});

describe('HoverCard (native): the trigger', () => {
  it('makes a button of a text, which takes no press of its own', () => {
    render(<Card trigger={<Text>Mesa 4</Text>}>Dois pedidos</Card>);
    const button = screen.getByRole('button');
    expect(button).toBe(trigger());
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(card()).toBeTruthy();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it.each([
    ['onPress', (press: () => void) => <Pressable onPress={press}><Text>Mesa 4</Text></Pressable>],
    // A control of the host that knows `onClick` alone, and keeps the press from the box round it.
    ['onClick', (press: () => void) => <Clicked onClick={press} />],
  ])('opens from a control that is told of a press by %s, and tells it of the closing one', async (_name, draw) => {
    const press = vi.fn();
    render(<Card trigger={draw(press)}>Dois pedidos</Card>);
    standAt('hover-card-trigger', 100, 200);
    fireEvent.click(trigger());
    expect(card()).toBeTruthy();
    expect(press).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(drawnAt(screen.getByTestId('hover-card-layer-panel')).top).toBe(228));
    tap(110, 210);
    await closed();
    expect(press).toHaveBeenCalledTimes(2);
  });

  it('is the content itself when there is no trigger, as on the web', () => {
    render(<Card title="Título">Dois pedidos</Card>);
    expect(trigger().textContent).toBe('Dois pedidos');
    // As wide as its content, which is an inline block on the web.
    expect(getComputedStyle(trigger()).alignSelf).toBe('flex-start');
    fireEvent.click(trigger());
    expect(within(card()).getByText('Dois pedidos')).toBeTruthy();
    expect(screen.getAllByText('Dois pedidos')).toHaveLength(2);
  });

  it('keeps the ref the host gave its trigger, and gives its own to the card', () => {
    const own = React.createRef<never>();
    const ref = React.createRef<never>();
    render(<Card ref={ref} trigger={<Button ref={own}>Mesa 4</Button>}>Dois pedidos</Card>);
    expect(own.current).toBe(trigger());
    expect(ref.current).toBeNull();
    fireEvent.click(trigger());
    expect(ref.current).toBe(card());
  });
});

describe('HoverCard (native): what it says', () => {
  it('titles the card with a heading, and leaves the minimal one a line of text', () => {
    open({ description: 'Salão' });
    const title = screen.getByTestId('hover-card-title');
    expect(title.getAttribute('role')).toBe('heading');
    expect(title.getAttribute('aria-level')).toBe('6');
    expect(screen.getByTestId('hover-card-description').textContent).toBe('Salão');
    expect(within(card()).getByText('Dois pedidos')).toBeTruthy();
  });

  it('has no heading on the minimal variant', () => {
    open({ variant: 'minimal' });
    expect(screen.getByTestId('hover-card-title').getAttribute('role')).toBeNull();
  });

  it.each([
    [{ 'aria-label': 'Resumo' }, 'Resumo'],
    [{}, 'Mesa 4'],
    [{ title: undefined, description: 'Salão' }, 'Salão'],
    [{ title: undefined }, 'Dois pedidos'],
    [{ loading: true, loadingText: 'Buscando' }, 'Buscando'],
  ])('is called %o as %s', (props, name) => {
    open(props);
    expect(screen.getByRole('dialog', { name })).toBeTruthy();
  });

  it('shows the avatar on the detailed variant only', () => {
    const avatar = <Text testID="retrato">A</Text>;
    const { unmount } = open({ variant: 'detailed', avatar });
    expect(screen.getByTestId('retrato').style.width).toBe('48px');
    unmount();
    open({ avatar });
    expect(screen.queryAllByTestId('retrato')).toHaveLength(0);
  });

  it('waits with a spinner and its words, and shows nothing else', () => {
    open({ loading: true, loadingText: 'Carregando', description: 'Salão' });
    expect(within(card()).getByRole('progressbar')).toBeTruthy();
    expect(within(card()).getByText('Carregando')).toBeTruthy();
    expect(screen.queryAllByTestId('hover-card-title')).toHaveLength(0);
    expect(within(card()).queryAllByText('Dois pedidos')).toHaveLength(0);
  });

  it('waits with the host own component', () => {
    open({ loading: true, loadingComponent: 'Buscando' });
    expect(within(card()).getByText('Buscando')).toBeTruthy();
    expect(within(card()).queryAllByRole('progressbar')).toHaveLength(0);
  });

  it('gives a button inside its first press, and stays open', () => {
    const onPress = vi.fn();
    open({ children: <Pressable onPress={onPress}><Text>Abrir conta</Text></Pressable> });
    fireEvent.click(screen.getByText('Abrir conta'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(card()).toBeTruthy();
  });

  it('names every part after the id it is given', () => {
    render(<Card testID="mesa" title="T" description="D" trigger={<Button>Mesa 4</Button>} />);
    fireEvent.click(screen.getByTestId('mesa-trigger'));
    ['mesa', 'mesa-title', 'mesa-description'].forEach((id) => expect(screen.getByTestId(id)).toBeTruthy());
  });
});

describe('HoverCard (native): its place', () => {
  const panel = (): HTMLElement => screen.getByTestId('hover-card-layer-panel');
  const landsAt = (left: number, top: number): Promise<void> =>
    waitFor(() => expect(drawnAt(panel())).toMatchObject({ left, top }));

  it('stands under its trigger, centred, 8 away', async () => {
    open();
    await landsAt(20, 228);
  });

  it('takes the offset and the side it is given', async () => {
    open({ placement: 'top', offset: 20 });
    await landsAt(20, 80);
  });

  it('goes over a trigger at the foot of the window', async () => {
    render(<Card trigger={<Button>Mesa 4</Button>}>Dois pedidos</Card>);
    standAt('hover-card-trigger', 100, 530);
    fireEvent.click(trigger());
    await landsAt(20, 422);
  });

  it.each([[0, 16], [280, 104]])('keeps 16 from the edge beside a trigger at %i', async (x, left) => {
    render(<Card trigger={<Button>Mesa 4</Button>}>Dois pedidos</Card>);
    standAt('hover-card-trigger', x, 200);
    fireEvent.click(trigger());
    await landsAt(left, 228);
  });

  it.each([0.8, 1.2])('scales its least width and its offset by a density of %d', async (density) => {
    renderBare(
      <UiProvider theme={createUiTheme({ density })}>
        <Card trigger={<Button>Mesa 4</Button>} offset={20}>Dois pedidos</Card>
      </UiProvider>,
    );
    standAt('hover-card-trigger', 100, 200);
    fireEvent.click(trigger());
    expect(card().style.minWidth).toBe(`${200 * density}px`);
    await landsAt(20, 220 + 20 * density);
  });

  it('gives up its least width where the window has less room than that', () => {
    // eslint-disable-next-line test-flakiness/no-test-isolation -- `beforeEach` lays the window out anew for each test.
    layout.resizeWindow({ width: 200, height: 568 });
    open();
    expect(card().style.minWidth).toBe('168px');
  });

  it('is never wider than the window less its edges', () => {
    open({ maxWidth: 900 });
    expect(card().style.maxWidth).toBe('288px');
  });

  it('takes a share of the window for a width of 1 or less', () => {
    open({ maxWidth: 0.5 });
    expect(card().style.maxWidth).toBe('160px');
  });

  it('points an arrow at the trigger from the side it went to', async () => {
    open({ showArrow: true });
    const arrow = await screen.findByTestId('hover-card-arrow');
    expect(arrow.style.top).toBe('-8px');
    // The middle of the trigger is 120 across; the card starts at 20.
    expect(arrow.style.left).toBe('92px');
  });

  // The arrow's point is 8 into its box, and the middle of the trigger 20 from either end of it.
  it.each([
    ['bottom-start', 260, 248, 'left', 12],
    ['bottom-end', 100, 248, 'left', 172],
    ['top-end', 100, 92, 'left', 172],
    ['right-start', 308, 200, 'top', 12],
    ['left-end', 52, 140, 'top', 72],
  ] as const)('lines up for %s, with the arrow on the trigger', async (placement, left, top, edge, along) => {
    // eslint-disable-next-line test-flakiness/no-test-isolation -- `beforeEach` lays the window out anew for each test.
    layout.resizeWindow({ width: 640, height: 568 });
    render(<Card placement={placement} showArrow trigger={<Button>Mesa 4</Button>}>Dois pedidos</Card>);
    standAt('hover-card-trigger', 260, 200, { width: 40, height: 40 });
    fireEvent.click(trigger());
    await landsAt(left, top);
    expect((await screen.findByTestId('hover-card-arrow')).style[edge]).toBe(`${along}px`);
  });

  it('draws the arrow only while it is asked for', async () => {
    const at = (showArrow: boolean) => (
      <Card showArrow={showArrow} trigger={<Button>Mesa 4</Button>}>Dois pedidos</Card>
    );
    const { rerender } = renderBare(at(true));
    standAt('hover-card-trigger', 100, 200);
    fireEvent.click(trigger());
    expect(await screen.findByTestId('hover-card-arrow')).toBeTruthy();
    rerender(at(false));
    expect(screen.queryAllByTestId('hover-card-arrow')).toHaveLength(0);
  });
});

describe('HoverCard (native): its look', () => {
  it.each(['light', 'dark'] as const)('is opaque in %s, glass too', (mode) => {
    const { unmount } = open({}, mode);
    const ground = getComputedStyle(card()).backgroundColor;
    expect(ground).toMatch(/^rgb\(/);
    unmount();
    open({ variant: 'glass' }, mode);
    expect(getComputedStyle(card()).backgroundColor).toBe(ground);
  });

  it('throws a wider shadow on the detailed variant, and the primary colour with glow', () => {
    const shadowOf = (props: Partial<HoverCardProps>): string => {
      const { unmount } = open(props);
      const { boxShadow } = card().style;
      unmount();
      return boxShadow;
    };
    const shadows = [{}, { variant: 'detailed' as const }, { variant: 'minimal' as const }, { variant: 'glass' as const }, { glow: true }].map(shadowOf);
    expect(new Set(shadows).size).toBe(5);
    expect(shadows[4]).toContain('20px 5px');
  });

  it('pulses, unless the device asks for less motion', () => {
    const { unmount } = open({ pulse: true });
    expect(screen.getByTestId('hover-card-pulse')).toBeTruthy();
    unmount();
    askForLessMotion();
    open({ pulse: true });
    expect(screen.queryAllByTestId('hover-card-pulse')).toHaveLength(0);
  });
});
