import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, StyleSheet, type AccessibilityActionEvent, type View, type ViewProps } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { focusOn, layStage, SIDE } from './__tests__/native-stage';
import { REGION_MAP_CENTER, REGION_MAP_COPY } from './RegionMap.fixtures';
import { RegionMap } from './RegionMap.native';
import { latLngAt } from './RegionMap.pin';
import type { RegionMapCenter, RegionMapPin, RegionMapRegion } from './RegionMap.types';
import type { RegionMapProps } from './RegionMap.types.native';
import { Finger, Hand } from '../../../__tests__/finger';
import { createUiTheme } from '../../../tokens/theme';

/** What each `View` was last given: react-native-web drops what only a phone hears. */
const views = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Spied = forwardRef<View, ViewProps>(function Spied(props, ref) {
    if (props.testID) views.set(props.testID, props as Record<string, unknown>);
    return createElement(native.View, { ...props, ref });
  });
  return { ...native, View: Spied };
});

/** The view is 6720 m across 336 px: 20 m a px, the centre at its middle. */
const METRES_A_PX = 20;
const MIDDLE = SIDE / 2;

/** The place under a point of the drawing, in px from its corner. */
const placeAt = (x: number, y: number): RegionMapCenter =>
  latLngAt(REGION_MAP_CENTER, { x: (x - MIDDLE) * METRES_A_PX, y: (y - MIDDLE) * METRES_A_PX });

const near = ({ latitude, longitude }: RegionMapCenter): RegionMapCenter => ({
  latitude: expect.closeTo(latitude, 9) as number,
  longitude: expect.closeTo(longitude, 9) as number,
});

/** A square area, by the corner of the drawing it starts at and its side, in px. */
const square = (id: string, x: number, y: number, side: number): RegionMapRegion => ({
  id,
  name: id,
  rings: [
    [placeAt(x, y), placeAt(x + side, y), placeAt(x + side, y + side), placeAt(x, y + side)].map(({ latitude, longitude }) => [latitude, longitude] as const),
  ],
});

const REGIONS = [square('large', 20, 20, 200), square('small', 100, 100, 20)];

const map = (props: Partial<RegionMapProps> = {}): React.JSX.Element => (
  <RegionMap
    regions={REGIONS}
    center={REGION_MAP_CENTER}
    circles={[{ radiusMetres: 3000 }]}
    copy={REGION_MAP_COPY}
    listMode="none"
    dataTestId="map"
    {...props}
  />
);

const drawing = (): HTMLElement => screen.getByTestId('map-drawing');
const pinNode = (): HTMLElement => screen.getByTestId('map-pin');

let finger: Finger;
let hand: Hand;
beforeEach(() => {
  layStage();
  views.clear();
  finger = new Finger();
  hand = new Hand();
});
afterEach(() => {
  finger.lift();
  hand.lift();
  vi.restoreAllMocks();
});

/** The one finger of a test, and its fingers by number. */
const down = (target: Element, x: number, y: number): void => finger.down(target, x, y);
const move = (target: Element, x: number, y: number): void => finger.move(target, x, y);
const up = (target: Element, x: number, y: number): void => finger.up(target, x, y);
const taken = (target: Element): void => finger.taken(target);
const downOf = (id: number, target: Element, x: number, y: number): void => hand.down(id, target, x, y);
const moveOf = (id: number, x: number, y: number): void => hand.move(id, x, y);
const upOf = (id: number): void => hand.up(id);

describe('RegionMap (native): a tap', () => {
  const tap = (x: number, y: number): void => {
    down(drawing(), x, y);
    up(drawing(), x, y);
  };

  it.each([
    ['an area, where it is alone', 40, 40, 'large'],
    ['the smaller of two areas', 110, 110, 'small'],
    ['a small area missed by a few pixels', 97, 110, 'small'],
  ])('answers with %s', (_, x, y, id) => {
    const onToggle = vi.fn();
    render(map({ onToggle }));
    tap(x, y);
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(id);
  });

  it('says nothing where there is no area', () => {
    const onToggle = vi.fn();
    render(map({ onToggle }));
    tap(300, 300);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('is not a swipe, even one that comes back', () => {
    const onToggle = vi.fn();
    render(map({ onToggle }));
    down(drawing(), 40, 40);
    move(drawing(), 40, 60);
    move(drawing(), 40, 40);
    up(drawing(), 40, 40);
    down(drawing(), 40, 40);
    up(drawing(), 40, 60);
    expect(onToggle).not.toHaveBeenCalled();
    down(drawing(), 40, 40);
    move(drawing(), 45, 47);
    up(drawing(), 45, 47);
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('large');
  });

  it('is not two fingers', () => {
    const onToggle = vi.fn();
    render(map({ onToggle }));
    downOf(1, drawing(), 40, 40);
    downOf(2, drawing(), 42, 42);
    upOf(2);
    upOf(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('is dropped when a scroll takes the touch, and the next one is heard', () => {
    const onToggle = vi.fn();
    render(map({ onToggle }));
    down(drawing(), 40, 40);
    taken(drawing());
    up(drawing(), 40, 40);
    expect(onToggle).not.toHaveBeenCalled();
    tap(40, 40);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('leaves a scroll view free to take the touch', () => {
    render(map({ onToggle: vi.fn() }));
    expect(views.get('map-drawing')).not.toHaveProperty('onResponderTerminationRequest');
  });

  it('claims no touch on a map that is read-only', () => {
    render(map());
    expect(views.get('map-drawing')).not.toHaveProperty('onStartShouldSetResponder');
  });
});

describe('RegionMap (native): a tap with a screen reader', () => {
  /** A device of one system: its reader's first answer, its later changes, and whether anyone listens. */
  const device = (system: 'android' | 'ios', first: () => Promise<boolean>): { turn: (on: boolean) => void; remove: ReturnType<typeof vi.fn> } => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(system);
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(first);
    const heard: ((on: boolean) => void)[] = [];
    const remove = vi.fn();
    vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, tell: (on: boolean) => void) => {
      if (name === 'screenReaderChanged') heard.push(tell);
      return { remove };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    return { turn: (on) => heard.forEach((tell) => tell(on)), remove };
  };
  /** The middle of the drawing, inside `large`: where Android is taken to touch for a double tap. */
  const touchMiddle = (): void => {
    down(drawing(), MIDDLE, MIDDLE);
    up(drawing(), MIDDLE, MIDDLE);
  };
  const settled = async (): Promise<void> => {
    await act(async () => undefined);
  };

  it('answers no double tap on Android, and the list still does', async () => {
    device('android', () => Promise.resolve(true));
    const onToggle = vi.fn();
    render(map({ onToggle, listMode: 'shown' }));
    await settled();
    touchMiddle();
    expect(onToggle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('map-row-small'));
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('small');
  });

  it('answers no double tap on iOS, where the drawing takes it before it is a touch', () => {
    device('ios', () => Promise.resolve(true));
    const onToggle = vi.fn();
    render(map({ onToggle }));
    // As `accessibilityActivate` does: a touch follows only where nothing answers.
    const { onAccessibilityTap = touchMiddle } = views.get('map-drawing') as ViewProps;
    act(() => onAccessibilityTap());
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('follows the reader as it is turned on and off', async () => {
    const { turn } = device('android', () => Promise.resolve(false));
    const onToggle = vi.fn();
    render(map({ onToggle }));
    await settled();
    touchMiddle();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('large');
    turn(true);
    touchMiddle();
    expect(onToggle).toHaveBeenCalledOnce();
    turn(false);
    touchMiddle();
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it('believes a change over a first answer that comes after it', async () => {
    const waiting: ((on: boolean) => void)[] = [];
    const { turn } = device('android', () => new Promise((resolve) => void waiting.push(resolve)));
    const onToggle = vi.fn();
    render(map({ onToggle }));
    turn(true);
    waiting.forEach((answer) => answer(false));
    await settled();
    touchMiddle();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('hears a finger where the device does not say, and stops listening when the map goes away', async () => {
    const { remove } = device('android', () => Promise.reject(new Error('no answer')));
    const onToggle = vi.fn();
    const { unmount } = render(map({ onToggle }));
    await settled();
    touchMiddle();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('large');
    expect(remove).not.toHaveBeenCalled();
    unmount();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('is not asked about in a browser, which always says there is one', async () => {
    const asked = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled');
    const onToggle = vi.fn();
    render(map({ onToggle }));
    await settled();
    touchMiddle();
    expect(asked).not.toHaveBeenCalled();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('large');
  });
});

describe('RegionMap (native): the pin', () => {
  type Heard = { pin: RegionMapPin; onMove: ReturnType<typeof vi.fn>; onDrop: ReturnType<typeof vi.fn> };
  const heard = (patch: Partial<RegionMapPin> = {}): Heard => {
    const [onMove, onDrop] = [vi.fn(), vi.fn()];
    return { pin: { at: REGION_MAP_CENTER, label: 'Loja', ariaLabel: 'Mover a loja', onMove, onDrop, ...patch }, onMove, onDrop };
  };
  /** Lands on the pin's tip: it is 44 px wide and 48 high, over the middle. */
  const land = (): void => down(pinNode(), 22, 48);

  it('is a named button with its tip on the point, and takes the place of the centre', () => {
    render(map({ pin: heard({ at: placeAt(100, 200) }).pin }));
    expect(screen.getByRole('button', { name: 'Mover a loja' })).toHaveAttribute('tabindex', '0');
    expect(parseFloat(pinNode().style.left)).toBeCloseTo((100 / SIDE) * 100);
    expect(parseFloat(pinNode().style.top)).toBeCloseTo((200 / SIDE) * 100);
    expect(pinNode()).toHaveStyle({ width: '44px', height: '48px', marginLeft: '-22px', marginTop: '-48px' });
    expect(StyleSheet.flatten((views.get('map-pin') as ViewProps).style)).toMatchObject({ touchAction: 'none' });
    expect(pinNode()).toHaveTextContent('Loja');
    expect(screen.queryAllByTestId('map-center')).toHaveLength(0);
  });

  it('follows the finger with its tip, and rests where the finger lifts', () => {
    const { pin, onMove, onDrop } = heard();
    render(map({ pin }));
    land();
    expect(onMove).not.toHaveBeenCalled();
    move(pinNode(), 52, 38);
    expect(onMove).toHaveBeenLastCalledWith(near(placeAt(MIDDLE + 30, MIDDLE - 10)));
    move(pinNode(), 82, 28);
    expect(onMove).toHaveBeenLastCalledWith(near(placeAt(MIDDLE + 60, MIDDLE - 20)));
    expect(onDrop).not.toHaveBeenCalled();
    up(pinNode(), 82, 28);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 60, MIDDLE - 20)));
  });

  it('puts its tip under a finger that landed on its head', () => {
    const { pin, onDrop } = heard();
    render(map({ pin }));
    down(pinNode(), 10, 8);
    move(pinNode(), 40, 8);
    up(pinNode(), 40, 8);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE - 22 + 40, MIDDLE - 48 + 8)));
  });

  it('does nothing when it is only pressed, and toggles no area beneath', () => {
    const { pin, onMove, onDrop } = heard();
    const onToggle = vi.fn();
    render(map({ pin, onToggle }));
    land();
    up(pinNode(), 22, 48);
    expect(onMove).not.toHaveBeenCalled();
    expect(onDrop).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('stays inside the drawing', () => {
    const { pin, onDrop } = heard();
    render(map({ pin }));
    land();
    move(pinNode(), 900, -900);
    up(pinNode(), 900, -900);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(SIDE * 0.995, SIDE * 0.005)));
  });

  it('keeps to the first finger', () => {
    const { pin, onMove, onDrop } = heard();
    render(map({ pin }));
    downOf(1, pinNode(), 22, 48);
    downOf(2, pinNode(), 30, 20);
    moveOf(1, 42, 48);
    moveOf(2, 200, 200);
    moveOf(1, 62, 48);
    expect(onMove).toHaveBeenLastCalledWith(near(placeAt(MIDDLE + 40, MIDDLE)));
    upOf(1);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 40, MIDDLE)));
    upOf(2);
    expect(onDrop).toHaveBeenCalledOnce();
  });

  it('rests on its last move when the system takes the touch', () => {
    const { pin, onDrop } = heard();
    render(map({ pin }));
    land();
    move(pinNode(), 52, 48);
    taken(pinNode());
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 30, MIDDLE)));
  });

  it('rests nowhere when the map goes away under the finger', () => {
    const { pin, onDrop } = heard();
    const { unmount } = render(map({ pin }));
    land();
    move(pinNode(), 52, 48);
    unmount();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('tells the callbacks of the last render, and finishes a drag its host disables', () => {
    const before = heard();
    const after = heard({ disabled: true });
    const { rerender } = render(map({ pin: before.pin }));
    land();
    move(pinNode(), 52, 48);
    rerender(map({ pin: after.pin }));
    expect(before.onDrop).not.toHaveBeenCalled();
    move(pinNode(), 62, 48);
    up(pinNode(), 62, 48);
    expect(before.onMove).toHaveBeenCalledOnce();
    expect(after.onMove).toHaveBeenLastCalledWith(near(placeAt(MIDDLE + 40, MIDDLE)));
    expect(after.onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 40, MIDDLE)));
    land();
    move(pinNode(), 122, 48);
    up(pinNode(), 122, 48);
    expect(after.onDrop).toHaveBeenCalledOnce();
  });

  /** A host that answers each move its own way. */
  function Host({ answer, onDrop }: { answer: (next: RegionMapCenter) => RegionMapCenter; onDrop: RegionMapPin['onDrop'] }): React.JSX.Element {
    const [at, setAt] = React.useState<RegionMapCenter>(REGION_MAP_CENTER);
    return map({ pin: { ...heard().pin, at, onMove: (next) => setAt(answer(next)), onDrop } });
  }
  const capped = ({ latitude }: RegionMapCenter): RegionMapCenter => ({ latitude, longitude: placeAt(MIDDLE + 20, 0).longitude });
  const shown = (): number => (parseFloat(pinNode().style.left) / 100) * SIDE;

  it.each([
    ['takes it', (next: RegionMapCenter) => next, MIDDLE + 60],
    ['refuses it', () => REGION_MAP_CENTER, MIDDLE],
    ['caps it', capped, MIDDLE + 20],
  ])('stands where its host says, and still follows the finger, when the host %s', (_, answer, left) => {
    const onDrop = vi.fn();
    render(<Host answer={answer} onDrop={onDrop} />);
    land();
    move(pinNode(), 52, 48);
    move(pinNode(), 82, 48);
    expect(shown()).toBeCloseTo(left);
    up(pinNode(), 82, 48);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 60, MIDDLE)));
    expect(shown()).toBeCloseTo(left);
  });

  it.each([
    ['ArrowLeft', -10, 0],
    ['ArrowRight', 10, 0],
    ['ArrowUp', 0, -10],
    ['ArrowDown', 0, 10],
  ])('steps with %s, from a keyboard and from a screen reader', (name, dx, dy) => {
    const { pin, onMove, onDrop } = heard({ stepMetres: 200 });
    render(map({ pin }));
    const next = near(placeAt(MIDDLE + dx, MIDDLE + dy));
    expect(fireEvent.keyDown(pinNode(), { key: name })).toBe(false);
    expect(onMove).toHaveBeenLastCalledWith(next);
    expect(onDrop).toHaveBeenLastCalledWith(next);
    const { accessibilityActions, onAccessibilityAction } = views.get('map-pin') as ViewProps;
    expect(accessibilityActions).toContainEqual({ name, label: expect.stringMatching(/^[←→↑↓]$/) });
    act(() => onAccessibilityAction?.({ nativeEvent: { actionName: name } } as AccessibilityActionEvent));
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(onDrop).toHaveBeenCalledTimes(2);
    expect(onDrop).toHaveBeenLastCalledWith(next);
  });

  it('steps 50 m unless told, and leaves every other key alone', () => {
    const { pin, onDrop } = heard();
    render(map({ pin }));
    expect(fireEvent.keyDown(pinNode(), { key: 'Tab' })).toBe(true);
    expect(onDrop).not.toHaveBeenCalled();
    fireEvent.keyDown(pinNode(), { key: 'ArrowRight' });
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(near(placeAt(MIDDLE + 2.5, MIDDLE)));
  });

  it('holds still for a finger, a key and a screen reader when disabled', () => {
    const { pin, onMove, onDrop } = heard({ disabled: true });
    render(map({ pin }));
    expect(pinNode()).toHaveAttribute('aria-disabled', 'true');
    expect(pinNode()).toHaveAttribute('tabindex', '-1');
    const { accessibilityActions, onAccessibilityAction } = views.get('map-pin') as ViewProps;
    expect(accessibilityActions).toEqual([]);
    land();
    move(pinNode(), 82, 48);
    up(pinNode(), 82, 48);
    fireEvent.keyDown(pinNode(), { key: 'ArrowRight' });
    act(() => onAccessibilityAction?.({ nativeEvent: { actionName: 'ArrowRight' } } as AccessibilityActionEvent));
    expect(onMove).not.toHaveBeenCalled();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('shows where the keyboard is', async () => {
    render(map({ pin: heard().pin }));
    fireEvent.keyDown(document.body, { key: 'Tab' });
    await focusOn(pinNode());
    expect(pinNode()).toHaveStyle({ outlineWidth: '2px', outlineOffset: '2px' });
    act(() => pinNode().blur());
    expect(pinNode().style.outlineWidth).toBe('');
  });

  it('draws the circles round itself, the place it left and the dots', () => {
    const { palette } = createUiTheme();
    const at = placeAt(MIDDLE + 50, MIDDLE);
    const dots = [
      { id: 'a', at: placeAt(100, 100), filled: true },
      { id: 'b', at: placeAt(120, 100), filled: false },
    ];
    render(map({ pin: heard({ at }).pin, ghost: { at: REGION_MAP_CENTER, radiusMetres: 3000 }, dots }));
    const circle = document.querySelector('circle[r="3000"]')!;
    expect(Number(circle.getAttribute('cx'))).toBeCloseTo(1000);
    expect(circle).toHaveAttribute('stroke', palette.primary.main);
    expect(circle).not.toHaveAttribute('stroke-dasharray');
    const ghost = screen.getByTestId('map-ghost');
    expect(Number(ghost.querySelector('line')!.getAttribute('x2'))).toBeCloseTo(1000);
    expect(ghost.querySelector('circle')).toHaveAttribute('stroke-dasharray', '6 5');
    const drawn = [...screen.getByTestId('map-dots').querySelectorAll('circle')];
    expect(drawn.map((dot) => dot.getAttribute('fill'))).toEqual([palette.text.primary, palette.background.paper]);
  });
});

describe('RegionMap (native): the names and the scale', () => {
  const label = (id: string): HTMLElement => screen.getByTestId(`map-label-${id}`);
  const box = (id: string): HTMLElement => label(id).parentElement!;

  it('is each at the middle of its area, out of the way of a finger and a screen reader', () => {
    render(map({ regions: [square('a', 100, 200, 40)], labelMode: 'visible' }));
    expect(label('a')).toHaveAttribute('data-hidden', 'false');
    expect(box('a')).toHaveStyle({ opacity: '1', pointerEvents: 'none' });
    expect(box('a')).toHaveAttribute('aria-hidden', 'true');
    expect(parseFloat(box('a').style.left) + 50).toBeCloseTo((120 / SIDE) * 100);
    expect(parseFloat(box('a').style.top)).toBeCloseTo((220 / SIDE) * 100);
  });

  it('pulls a name at the edge back inside the drawing', () => {
    layStage({ edge: 100 });
    render(map({ regions: [square('edge', 310, 100, 20)], labelMode: 'visible' }));
    const centre = ((parseFloat(box('edge').style.left) + 50) / 100) * SIDE;
    expect(centre + 50).toBeLessThanOrEqual(SIDE);
    expect(centre).toBeGreaterThan(SIDE - 60);
  });

  it('hides a name that would cover another, until the host asks for it', () => {
    const regions = [square('big', 80, 80, 60), square('little', 100, 100, 30)];
    const { rerender } = render(map({ regions, labelMode: 'visible' }));
    expect([label('big'), label('little')].map((node) => node.dataset.hidden)).toEqual(['false', 'true']);
    expect(box('little')).toHaveStyle({ opacity: '0' });
    rerender(map({ regions, labelMode: 'visible', highlightedIds: ['little'] }));
    expect([label('big'), label('little')].map((node) => node.dataset.hidden)).toEqual(['true', 'false']);
    expect(screen.getByTestId('map-highlight-little')).toBeInTheDocument();
  });

  it('shows no name before its size is known', () => {
    vi.restoreAllMocks();
    render(map({ labelMode: 'visible' }));
    expect(box('large')).toHaveStyle({ opacity: '0' });
    const lay = (node: HTMLElement, width: number, height: number): void => {
      const { __reactLayoutHandler: tell } = node as HTMLElement & { __reactLayoutHandler?: (event: object) => void };
      act(() => tell?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
    };
    lay(screen.getByTestId('map-canvas').firstElementChild as HTMLElement, SIDE, SIDE);
    expect(box('large')).toHaveStyle({ opacity: '0' });
    lay(label('large'), 60, 14);
    expect(box('large')).toHaveStyle({ opacity: '1' });
  });

  it('is as long as the metres it names', () => {
    render(map({ copy: { ...REGION_MAP_COPY, scale: (metres) => `${metres} m` } }));
    expect(screen.getByTestId('map-scale')).toHaveTextContent('1000 m');
    expect(parseFloat(screen.getByTestId('map-scale-bar').style.width)).toBeCloseTo((1000 / 6720) * 100);
  });

  it('has no scale when the host gives no words for one', () => {
    render(map({ copy: { ...REGION_MAP_COPY, scale: undefined } }));
    expect(screen.queryAllByTestId('map-scale')).toHaveLength(0);
  });
});
