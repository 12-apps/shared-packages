import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { I18nManager, Platform, Pressable, Text, type View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { docExample } from '../../../__tests__/doc-example';
import { Finger, Hand } from '../../../__tests__/finger';
import { createUiTheme } from '../../../tokens/theme';
import * as boxButton from '../../layout/BoxButton/index.native';
import { BoxForm } from '../../layout/BoxForm/BoxForm.native';
import { DRAGGABLE_SHADOW_FILTER } from './Draggable.metrics';
import * as draggable from './index.native';
import { Draggable, type DraggableProps } from './index.native';

/** The window is 390 by 844, and the safe area inside it 370 by 764. */
const INSETS = { top: 46, right: 12, bottom: 34, left: 8 };
const SAFE = { width: 370, height: 764 };

const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const setWindow = (width: number, height: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => {
    fireEvent(window, new Event('resize'));
  });
};

const box = (): HTMLElement => screen.getByTestId('box');
const button = (): HTMLElement => screen.getByRole('button', { name: 'Open' });
const styleOf = (): CSSStyleDeclaration => window.getComputedStyle(box());

/** A device's layout answers a tick later; here it has answered when this returns. */
function layOut(width: number, height: number): void {
  Object.defineProperty(box(), 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(box(), 'offsetHeight', { configurable: true, value: height });
  vi.useFakeTimers();
  act(() => {
    layout.notify?.([{ target: box() } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    vi.runAllTimers();
  });
  vi.useRealTimers();
}

type Given = Partial<DraggableProps> & React.RefAttributes<View>;

function setup(props: Given = {}) {
  const onDrop = vi.fn();
  const onPress = vi.fn();
  const children = (
    <Pressable role="button" aria-label="Open" onPress={onPress}>
      <Text>Open</Text>
    </Pressable>
  );
  const rest = { spot: { x: 1, y: 0.5 }, size: { width: 64, height: 64 }, onDrop, dataTestId: 'box', children };
  const element = (more: Given = {}) => (
    <SafeAreaInsetsContext.Provider value={INSETS}>
      <Draggable {...rest} {...props} {...more} />
    </SafeAreaInsetsContext.Provider>
  );
  const { rerender, unmount } = render(element());
  const [finger, hand] = [new Finger(), new Hand()];
  // No test leaves a finger on the screen for the next one.
  onTestFinished(() => [finger, hand].forEach((each) => each.lift()));
  return { onDrop, onPress, finger, hand, unmount, again: (more: Given) => rerender(element(more)) };
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', LayoutObserver);
  setWindow(390, 844);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** At rest on the right edge, halfway down: counted from inside the safe area. */
const REST = { left: 306, top: 350 };

describe('Draggable (native), a press', () => {
  it('that stays is a tap of what was pressed, and reports nothing', () => {
    const { onDrop, onPress, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 342, 421);
    finger.up(button(), 342, 421);
    fireEvent.click(button());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('that travels is a drag: the box follows, the release says where, and nothing is pressed', () => {
    const { onDrop, onPress, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 320);
    expect(styleOf().left).toBe(`${INSETS.left + REST.left - 100}px`);
    expect(styleOf().top).toBe(`${INSETS.top + REST.top - 100}px`);
    finger.move(button(), 230, 320);
    expect(styleOf().left).toBe(`${INSETS.left + REST.left - 110}px`);
    finger.up(button(), 230, 320);
    fireEvent.click(button());
    expect(onPress).not.toHaveBeenCalled();
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledWith({ left: 196, top: 250, width: 64, height: 64, screen: SAFE });
    expect(styleOf().right).toBe('12px');
  });

  it('that leaves the box in one flick is still a drag', () => {
    const { onDrop, hand } = setup();
    hand.down(1, button(), 340, 420);
    hand.move(1, 40, 420);
    hand.up(1);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 6, top: 350 }));
  });

  it('dragged and let go past the edge rests inside the safe area and its margin', () => {
    const { onDrop, finger } = setup({ margin: 8 });
    finger.down(button(), 340, 420);
    finger.move(button(), 900, 1900);
    finger.up(button(), 900, 1900);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 370 - 64 - 8, top: 764 - 64 - 8 }));
  });

  it('is drawn inside the safe area and its margin while the finger is past the edge', () => {
    const { finger } = setup({ margin: 8 });
    finger.down(button(), 340, 420);
    finger.move(button(), -500, -500);
    expect(styleOf()).toMatchObject({ left: `${INSETS.left + 8}px`, top: `${INSETS.top + 8}px` });
    finger.move(button(), 900, 1900);
    expect(styleOf()).toMatchObject({ left: `${INSETS.left + 370 - 64 - 8}px`, top: `${INSETS.top + 764 - 64 - 8}px` });
  });

  it('with a second finger follows the first alone', () => {
    const { onDrop, hand } = setup();
    hand.down(1, button(), 340, 420);
    hand.move(1, 300, 420);
    hand.down(2, button(), 350, 430);
    hand.move(2, 100, 100);
    expect(styleOf().left).toBe(`${INSETS.left + REST.left - 40}px`);
    hand.up(1);
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: REST.left - 40, top: REST.top }));
  });

  it('the system takes away goes back to rest and reports nothing', () => {
    const { onDrop, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    finger.taken(button());
    expect(onDrop).not.toHaveBeenCalled();
    expect(styleOf().right).toBe('12px');
  });

  it('under a screen that turned is let go inside the new one', () => {
    const { onDrop, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 330, 500);
    setWindow(844, 390);
    finger.move(button(), 330, 501);
    finger.up(button(), 330, 501);
    expect(onDrop).toHaveBeenCalledWith(
      expect.objectContaining({ top: 390 - 80 - 64, screen: { width: 844 - 20, height: 390 - 80 } }),
    );
  });

  it('on a box larger than the screen keeps its top left in sight', () => {
    const { onDrop, finger } = setup({ spot: { x: 0, y: 0 }, size: { width: 500, height: 900 } });
    layOut(500, 900);
    finger.down(button(), 100, 100);
    finger.move(button(), 60, 60);
    finger.up(button(), 60, 60);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 0, top: 0, width: 500, height: 900 }));
  });

  it('starts from the size the box was laid out at, not the one it was given', () => {
    const { onDrop, finger } = setup();
    layOut(200, 64);
    finger.down(button(), 340, 420);
    finger.move(button(), 290, 420);
    finger.up(button(), 290, 420);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 370 - 200 - 50, width: 200 }));
  });

  it('is measured again once a drag is over', () => {
    const { onDrop, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 290, 420);
    finger.up(button(), 290, 420);
    layOut(200, 64);
    finger.down(button(), 340, 420);
    finger.move(button(), 290, 420);
    finger.up(button(), 290, 420);
    expect(onDrop).toHaveBeenLastCalledWith(expect.objectContaining({ left: 370 - 200 - 50, width: 200 }));
  });

  it('that grows in the middle of a drag is its new size in the next one', () => {
    const { onDrop, finger, again } = setup();
    layOut(64, 64);
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    again({ size: { width: 120, height: 64 } });
    layOut(120, 64);
    finger.up(button(), 240, 420);
    // The drag that was running keeps the box it pressed.
    expect(onDrop).toHaveBeenLastCalledWith(expect.objectContaining({ left: REST.left - 100, width: 64 }));
    // No layout follows the drop: the box is already that size.
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    finger.up(button(), 240, 420);
    expect(onDrop).toHaveBeenLastCalledWith(expect.objectContaining({ left: 370 - 120 - 100, width: 120 }));
  });

  it('held by the left edge starts from its gap, with no jump', () => {
    const { onDrop, finger } = setup({ spot: { x: 0, y: 0.5 }, sideGap: 16 });
    finger.down(button(), 40, 420);
    finger.move(button(), 80, 420);
    finger.up(button(), 80, 420);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 16 + 40 }));
  });

  it('a centred box starts from its own left, with no jump', () => {
    const { onDrop, finger } = setup({ spot: { x: 'center' }, foot: 16 });
    finger.down(button(), 200, 740);
    finger.move(button(), 200, 700);
    finger.up(button(), 200, 700);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: (370 - 64) / 2, top: 764 - 16 - 64 - 40 }));
  });
});

describe('Draggable (native), after a drag', () => {
  it('a click is no tap, though the host drew again with a new ref in the middle of it', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { onDrop, onPress, finger, again } = setup({ ref: () => {} });
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    const given = vi.fn();
    again({ ref: given });
    expect(given).toHaveBeenLastCalledWith(box());
    now.mockReturnValue(2000);
    finger.up(button(), 240, 420);
    fireEvent.click(button());
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a new tap is heard at once', () => {
    const { onPress, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    finger.up(button(), 240, 420);
    finger.down(button(), 240, 420);
    finger.up(button(), 240, 420);
    fireEvent.click(button());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a later key press of the child is heard', () => {
    const { onPress, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    finger.up(button(), 240, 420);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    fireEvent.keyDown(button(), { key: 'Enter' });
    fireEvent.keyUp(button(), { key: 'Enter' });
    fireEvent.click(button());
    expect(onPress).toHaveBeenCalled();
  });

  it('removed halfway reports nothing and leaves no error', () => {
    const errors = vi.spyOn(console, 'error');
    const { onDrop, finger, unmount } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    unmount();
    finger.up(document.body, 240, 420);
    expect(onDrop).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('told halfway that it cannot be dragged goes back to rest', () => {
    const { onDrop, again, finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    again({ onDrop: undefined });
    expect(styleOf().right).toBe('12px');
    finger.up(button(), 240, 420);
    expect(onDrop).not.toHaveBeenCalled();
  });
});

describe('Draggable (native), drawn', () => {
  it('adds no role, name or tab stop, and passes its id, attributes and ref on', () => {
    const ref = React.createRef<never>();
    render(
      <Draggable ref={ref} spot={{ x: 0 }} size={{ width: 64, height: 64 }} onDrop={vi.fn()} testID="box" data-place="left">
        <Text>Open</Text>
      </Draggable>,
    );
    expect(ref.current).toBe(box());
    expect(box().getAttribute('data-place')).toBe('left');
    const data = box().getAttributeNames().filter((name) => name.startsWith('data-'));
    expect(data.sort()).toEqual(['data-place', 'data-testid']);
    for (const name of ['role', 'aria-label', 'tabindex']) expect(box().hasAttribute(name)).toBe(false);
  });

  it('hands its view to a ref that is a function, and takes it back when it goes', () => {
    const ref = vi.fn();
    const { unmount } = setup({ ref });
    expect(ref.mock.calls).toEqual([[box()]]);
    unmount();
    expect(ref).toHaveBeenCalledTimes(2);
    expect(ref).toHaveBeenLastCalledWith(null);
  });

  it('is absolute at the theme drawer height, held by the edge its share names', () => {
    const { again } = setup({ spot: { x: 0, y: 0.5 }, sideGap: { xs: 4, sm: 24 } });
    expect(styleOf().position).toBe('absolute');
    expect(Number(styleOf().zIndex)).toBe(createUiTheme().zIndex.drawer);
    expect(styleOf().left).toBe('12px');
    again({ spot: { x: 1, y: 0.5 } });
    expect(styleOf().right).toBe('16px');
    setWindow(900, 844);
    expect(styleOf().right).toBe('36px');
  });

  it('stands its foot and the inset off the bottom, and no share goes under it', () => {
    const { again } = setup({ spot: { x: 'center' }, foot: 16 });
    expect(styleOf().bottom).toBe('50px');
    expect(styleOf().left).toBe(`${8 + 370 / 2}px`);
    expect(styleOf().transform).toBe('translateX(-50%)');
    again({ spot: { x: 1, y: 1 }, foot: 16 });
    expect(styleOf().top).toBe(`${46 + 764 - 16 - 64}px`);
    again({ spot: { x: 1, y: 1 }, foot: 'calc(1rem + 2px)' });
    expect(styleOf().top).toBe(`${46 + 764 - 64}px`);
  });

  it('rests a share of the way across', () => {
    setup({ spot: { x: 0.25, y: 0 } });
    expect(styleOf().left).toBe(`${8 + 306 / 4}px`);
    expect(styleOf().top).toBe('46px');
  });

  it('a spot that is no number rests on the left edge and the top margin', () => {
    setup({ spot: { x: NaN, y: NaN }, margin: 8, sideGap: 12 });
    expect(styleOf()).toMatchObject({ left: '20px', top: '54px' });
  });

  it('a box as wide and as high as the screen rests on its corner, its share 0 / 0', () => {
    setup({ spot: { x: 0 / 0, y: 0 / 0 }, size: SAFE });
    expect(styleOf()).toMatchObject({ left: '8px', top: '46px' });
  });

  // A device says it swaps the sides in every language, and does it in one read right to left.
  it.each([
    { isRTL: true, swaps: true },
    { isRTL: true, swaps: false },
    { isRTL: false, swaps: true },
  ])('keeps a spot physical: %o', ({ isRTL, swaps }) => {
    const manager = I18nManager as unknown as Record<string, unknown>;
    Object.assign(manager, { isRTL, doLeftAndRightSwapInRTL: swaps });
    try {
      setup({ spot: { x: 1, y: 0.5 } });
      // Held 12 px from the right: by `left` where React Native swaps the two.
      expect(styleOf()).toMatchObject(isRTL && swaps ? { left: '12px', right: '' } : { left: '', right: '12px' });
    } finally {
      delete manager.isRTL;
      delete manager.doLeftAndRightSwapInRTL;
    }
  });

  it('draws another size while dragged, centred on the pressed box, and still reports that box', () => {
    const { onDrop, finger } = setup({
      draggedSize: { width: 40, height: 40 },
      children: ({ dragging }) => <Pressable role="button" aria-label="Open">{dragging ? <Text>moving</Text> : null}</Pressable>,
    });
    expect(button()).toBeEmptyDOMElement();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    expect(screen.getByText('moving')).toBeTruthy();
    expect(styleOf().left).toBe(`${INSETS.left + REST.left - 100 + 12}px`);
    finger.up(button(), 240, 420);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: REST.left - 100, width: 64 }));
  });

  it('lays its children out as asked', () => {
    setup({ direction: 'row-reverse', gap: 12 });
    expect(styleOf()).toMatchObject({ flexDirection: 'row-reverse', gap: '12px' });
  });

  it('shows a hand in a browser only while it can be dragged', () => {
    const { again, finger } = setup();
    expect(styleOf().cursor).toBe('grab');
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    expect(styleOf().cursor).toBe('grabbing');
    again({ onDrop: undefined });
    expect(styleOf().cursor).not.toMatch(/grab/);
  });

  it.each([
    ['android', { filter: DRAGGABLE_SHADOW_FILTER }],
    ['ios', { boxShadow: '0px 12px 9px rgba(0,0,0,0.30)' }],
  ] as const)('lifts with a shadow while dragged, as %s draws one', (os, shadow) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os as never);
    const { finger } = setup({ lifted: true });
    const [name, drawn] = Object.entries(shadow)[0] as ['filter' | 'boxShadow', string];
    const plain = (value: string): string => value.replace(/\s+/g, '');
    expect(plain(styleOf()[name])).not.toContain('rgba');
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    expect(plain(styleOf()[name])).toContain(plain(drawn));
  });

  it('casts no shadow while dragged unless asked', () => {
    const { finger } = setup();
    finger.down(button(), 340, 420);
    finger.move(button(), 240, 420);
    expect(styleOf().cursor).toBe('grabbing');
    expect(styleOf().filter).toBe('');
  });

  it('lets a press through between its controls only when asked', () => {
    const { again } = setup();
    expect(styleOf().pointerEvents).not.toBe('none');
    again({ pressThrough: true });
    expect(styleOf().pointerEvents).toBe('none');
  });
});

const PAGE = import.meta.glob<string>('./Draggable.md', { query: '?raw', import: 'default', eager: true });

describe('Draggable (native) that is itself a control', () => {
  const own = (): HTMLElement => screen.getByRole('button', { name: 'Show' });
  const place = (): CSSStyleDeclaration => window.getComputedStyle(own().parentElement as HTMLElement);
  const setupControl = (props: Given = {}) => {
    const onPress = vi.fn();
    return { ...setup({ onPress, 'aria-label': 'Show', children: <Text>3</Text>, ...props }), onPress };
  };

  it('is one button with its name, its ids and its ref, in the view that is placed', () => {
    const ref = React.createRef<View>();
    setupControl({ ref, 'aria-expanded': false, 'data-place': 'left', look: { 'data-round': '' } });
    expect(own()).toBe(box());
    expect(ref.current).toBe(own());
    expect(own()).toHaveAttribute('aria-expanded', 'false');
    expect(own()).toHaveAttribute('data-place', 'left');
    expect(own()).toHaveAttribute('data-round', '');
    expect(own()).toHaveTextContent('3');
    const { flexDirection, gap } = window.getComputedStyle(own());
    expect([flexDirection, gap]).toEqual(['row', '0px']);
    expect(place()).toMatchObject({ position: 'absolute', right: '12px' });
  });

  it('a press that stays presses it, a drag does not, and the tap right after one does', () => {
    const { onPress, onDrop, finger } = setupControl();
    const tap = (): void => {
      finger.down(own(), 340, 420);
      finger.up(own(), 340, 420);
      fireEvent.click(own());
    };
    tap();
    expect(onPress).toHaveBeenCalledExactlyOnceWith();
    finger.down(own(), 340, 420);
    finger.move(own(), 240, 420);
    expect(place().left).toBe(`${INSETS.left + REST.left - 100}px`);
    finger.up(own(), 240, 420);
    fireEvent.click(own());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledTimes(1);
    tap();
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('is drawn by its look, and by another while dragged', () => {
    const { finger } = setupControl({ look: ({ dragging }) => ({ width: dragging ? 'px(44)' : 'px(40)', height: 'px(80)' }) });
    expect(window.getComputedStyle(own())).toMatchObject({ width: '40px', height: '80px', justifyContent: 'center', cursor: 'grab' });
    finger.down(own(), 340, 420);
    finger.move(own(), 240, 420);
    expect(window.getComputedStyle(own())).toMatchObject({ width: '44px', cursor: 'grabbing' });
  });

  it('submits no form it stands in', () => {
    const [onSubmit, onPress] = [vi.fn(), vi.fn()];
    render(
      <BoxForm onSubmit={onSubmit}>
        <Draggable spot={{ x: 0 }} size={{ width: 64, height: 64 }} onPress={onPress} aria-label="Show" />
      </BoxForm>,
    );
    fireEvent.click(own());
    expect(onPress).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes the press under pressThrough', () => {
    setupControl({ pressThrough: true });
    expect(place().pointerEvents).not.toBe('none');
  });
});

describe('Draggable (native), the example of its page', () => {
  const { HelpButton } = docExample(PAGE, {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    '@12-apps/ui/layout/BoxButton': boxButton,
    '@12-apps/ui/utility/Draggable': draggable,
  }) as { HelpButton: React.ComponentType<{ label: string; onOpen: () => void }> };

  it.each([
    ['in the middle', SAFE, [-120, -200], { left: 178, top: 492 }],
    ['in the lowest right corner', SAFE, [900, 900], { left: 298, top: 692 }],
    ['in the top left corner', SAFE, [-900, -900], { left: 8, top: 8 }],
    ['on a screen of its own size', { width: 64, height: 64 }, [-100, -100], { left: 8, top: 8 }],
    ['on a screen the margins fill', { width: 80, height: 80 }, [-100, -100], { left: 8, top: 8 }],
    ['on a screen a little wider than itself', { width: 68, height: 200 }, [-100, -900], { left: 8, top: 8 }],
  ] as const)('let go %s rests right there', (_where, safe, [dx, dy], place) => {
    setWindow(safe.width + INSETS.left + INSETS.right, safe.height + INSETS.top + INSETS.bottom);
    render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <HelpButton label="Open" onOpen={vi.fn()} />
      </SafeAreaInsetsContext.Provider>,
    );
    const finger = new Finger();
    finger.down(button(), 1000, 1000);
    finger.move(button(), 1000 + dx, 1000 + dy);
    finger.up(button(), 1000 + dx, 1000 + dy);
    const { left, right, top } = window.getComputedStyle(screen.getByTestId('help'));
    const fromLeft = right === 'auto' || right === '' ? parseFloat(left) - INSETS.left : safe.width + INSETS.right - parseFloat(right) - 64;
    expect(fromLeft).toBeCloseTo(place.left, 3);
    expect(parseFloat(top) - INSETS.top).toBeCloseTo(place.top, 3);
  });
});
