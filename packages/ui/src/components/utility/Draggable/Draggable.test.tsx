import { runInNewContext } from 'node:vm';

import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docExample } from '../../../__tests__/doc-example';
import * as boxButton from '../../layout/BoxButton';
import * as draggable from './index';
import { Draggable, type DraggableProps } from './index';

const PRESSED = { left: 300, top: 500, width: 64, height: 64 };
const SCREEN = { width: 390, height: 844 };

const setScreen = (width: number, height: number): void => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
};

interface Pointer {
  pointerId?: number;
  isPrimary?: boolean;
  button?: number;
  buttons?: number;
  pointerType?: string;
  timeStamp?: number;
}

/** jsdom has no PointerEvent: a mouse event with a pointer's own fields. */
function point(target: Element, type: string, [clientX, clientY]: readonly [number, number], pointer: Pointer = {}): void {
  const { button = 0, buttons = 1, pointerId = 1, isPrimary = true, pointerType = 'mouse' } = pointer;
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button, buttons });
  if (pointer.timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: pointer.timeStamp });
  fireEvent(target, Object.assign(event, { pointerId, isPrimary, pointerType }));
}

/** Who has the pointer, as the engine would send its next event. */
const capture = vi.fn();
const holder = (): Element | null => (capture.mock.contexts.at(-1) as Element | undefined) ?? null;
const box = (): HTMLElement => screen.getByTestId('box');
const button = (): HTMLElement => screen.getByRole('button', { name: 'Open' });

function setup(props: Partial<DraggableProps> = {}) {
  const onDrop = vi.fn();
  const onClick = vi.fn();
  const children = (
    <button type="button" onClick={onClick}>
      Open
    </button>
  );
  const rest = { spot: { x: 1, y: 0.5 }, size: { width: 64, height: 64 }, onDrop, dataTestId: 'box', children };
  const element = (more: Partial<DraggableProps> = {}) => <Draggable {...rest} {...props} {...more} />;
  const { rerender, unmount } = render(element());
  return { onDrop, onClick, unmount, again: (more: Partial<DraggableProps>) => rerender(element(more)) };
}

/** Every CSS rule written for the box. */
const cssOf = (element: Element): string => {
  const classes = [...element.classList];
  return [...document.querySelectorAll('style')]
    .flatMap((style) => [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText).concat(style.textContent ?? ''))
    .filter((css) => classes.some((name) => css.includes(name)))
    .join('\n')
    .replace(/\s+/g, ' ');
};

beforeEach(() => {
  capture.mockClear();
  setScreen(SCREEN.width, SCREEN.height);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ ...PRESSED, x: PRESSED.left, y: PRESSED.top, right: 364, bottom: 564, toJSON: () => ({}) }),
  );
  Element.prototype.setPointerCapture = capture;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).setPointerCapture;
});

const keepToItself = (press: React.PointerEvent): void => press.stopPropagation();

describe('Draggable, a press', () => {
  it('that stays is a tap of what was pressed, and reports nothing', () => {
    const { onDrop, onClick } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [313, 514]);
    point(button(), 'pointerup', [313, 514]);
    fireEvent.click(button());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onDrop).not.toHaveBeenCalled();
    expect(holder()).toBe(button());
  });

  it('that travels is a drag: the box follows, and the release says where', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [210, 410]);
    expect(getComputedStyle(box())).toMatchObject({ left: '200px', top: '400px', cursor: 'grabbing' });
    expect(holder()).toBe(box());
    point(box(), 'pointermove', [110, 310]);
    point(box(), 'pointerup', [110, 310]);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith({ left: 100, top: 300, width: 64, height: 64, screen: SCREEN });
    expect(getComputedStyle(box()).cursor).toBe('grab');
  });

  it('becomes a drag at six pixels of straight travel, not under', () => {
    setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [314, 514]);
    expect(getComputedStyle(box()).cursor).toBe('grab');
    point(button(), 'pointermove', [310, 516]);
    expect(getComputedStyle(box()).cursor).toBe('grabbing');
  });

  it('that travels and comes back under the slop is still a drag', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [210, 410]);
    point(box(), 'pointermove', [312, 511]);
    expect(getComputedStyle(box())).toMatchObject({ left: '302px', top: '501px', cursor: 'grabbing' });
    point(box(), 'pointerup', [312, 511]);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ left: 302, top: 501 }));
  });

  it('that leaves the box in one flick is still a drag', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    // Nothing was seen moving over the box. The next move goes to whoever has
    // the pointer, and to the page when nobody does.
    point(box(), 'pointerout', [180, 200]);
    point(holder() ?? document.body, 'pointermove', [110, 210]);
    point(holder() ?? document.body, 'pointerup', [110, 210]);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith({ left: 100, top: 200, width: 64, height: 64, screen: SCREEN });
  });

  it('dragged and let go past the edge rests inside the screen and its margin', () => {
    const { onDrop } = setup({ margin: 8 });
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [900, 2000]);
    point(box(), 'pointerup', [900, 2000]);
    expect(onDrop.mock.calls[0]?.[0]).toMatchObject({ left: 390 - 64 - 8, top: 844 - 64 - 8 });
  });

  it('is drawn inside the screen and its margin while the finger is past the edge', () => {
    setup({ margin: 8 });
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [-500, -500]);
    expect(getComputedStyle(box())).toMatchObject({ left: '8px', top: '8px' });
    point(button(), 'pointermove', [900, 2000]);
    expect(getComputedStyle(box())).toMatchObject({ left: `${390 - 64 - 8}px`, top: `${844 - 64 - 8}px` });
  });

  it('with a second finger follows the first alone', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510], { pointerType: 'touch' });
    point(button(), 'pointerdown', [320, 520], { pointerType: 'touch', pointerId: 2, isPrimary: false });
    point(button(), 'pointermove', [20, 20], { pointerType: 'touch', pointerId: 2, isPrimary: false });
    point(button(), 'pointerup', [20, 20], { pointerType: 'touch', pointerId: 2, isPrimary: false });
    expect(getComputedStyle(box()).cursor).toBe('grab');
    point(button(), 'pointermove', [210, 410], { pointerType: 'touch' });
    point(box(), 'pointerup', [210, 410], { pointerType: 'touch' });
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ left: 200, top: 400 }));
  });

  it('of the secondary button drags nothing', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510], { button: 2, buttons: 2 });
    point(button(), 'pointermove', [110, 110], { buttons: 2 });
    point(button(), 'pointerup', [110, 110], { button: 2 });
    expect(onDrop).not.toHaveBeenCalled();
    expect(holder()).toBeNull();
  });

  it('the system cancels goes back to rest and reports nothing', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [110, 110]);
    point(box(), 'pointercancel', [110, 110]);
    point(box(), 'pointerup', [110, 110]);
    expect(getComputedStyle(box()).cursor).toBe('grab');
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('whose release was never heard does not follow a mouse that only passes', () => {
    Element.prototype.setPointerCapture = () => {
      throw new DOMException('no capture', 'NotFoundError');
    };
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [200, 200], { buttons: 0 });
    point(button(), 'pointermove', [100, 100], { buttons: 0 });
    expect(getComputedStyle(box()).cursor).toBe('grab');
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('a child keeps for itself starts no drag', () => {
    const { onDrop } = setup({
      children: <button type="button" onPointerDown={keepToItself}>Open</button>,
    });
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [110, 110]);
    point(button(), 'pointerup', [110, 110]);
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('on a link inside is the box\'s to drag, not the browser\'s', () => {
    setup({ children: <a href="/help">Help</a> });
    const link = screen.getByRole('link', { name: 'Help' });
    expect(fireEvent.dragStart(link)).toBe(true);
    point(link, 'pointerdown', [310, 510]);
    expect(fireEvent.dragStart(link)).toBe(false);
  });

  it('under a screen that turned is let go inside the new one', () => {
    const { onDrop } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [310, 760]);
    setScreen(844, 390);
    point(box(), 'pointerup', [310, 760]);
    expect(onDrop).toHaveBeenCalledWith({ left: 300, top: 390 - 64, width: 64, height: 64, screen: { width: 844, height: 390 } });
  });

  it('on a box larger than the screen keeps its top left in sight', () => {
    setScreen(50, 40);
    const { onDrop } = setup({ margin: 4 });
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [10, 10]);
    point(box(), 'pointerup', [10, 10]);
    expect(onDrop.mock.calls[0]?.[0]).toMatchObject({ left: 4, top: 4 });
  });
});

/** A finger's move as the browser sends it, after the pointer's own: whether the box kept it from the browser. */
function keeps(target: Element, fingers = 1): boolean {
  const move = new Event('touchmove', { bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(Object.assign(move, { touches: Array.from({ length: fingers }, () => ({})) }));
  });
  return move.defaultPrevented;
}

describe('Draggable, under a finger', () => {
  const finger: Pointer = { pointerType: 'touch' };
  /** Down, and past the slop. */
  const drag = (pressed: Element): void => {
    point(pressed, 'pointerdown', [310, 510], finger);
    point(pressed, 'pointermove', [210, 410], finger);
  };

  it('keeps the moves of a drag from the browser, and not those of a press that stays', () => {
    setup();
    point(button(), 'pointerdown', [310, 510], finger);
    point(button(), 'pointermove', [313, 514], finger);
    expect(keeps(button())).toBe(false);
    point(button(), 'pointermove', [210, 410], finger);
    expect(keeps(button())).toBe(true);
  });

  it('leaves two fingers, and one beside the box, to the browser', () => {
    setup();
    drag(button());
    expect(keeps(button(), 2)).toBe(false);
    expect(keeps(document.body)).toBe(false);
  });

  it('keeps them when the pressed element has left the page', () => {
    setup({ children: ({ dragging }) => (dragging ? <i>moving</i> : <button type="button">Open</button>) });
    const pressed = button();
    drag(pressed);
    expect(pressed.isConnected).toBe(false);
    expect(keeps(pressed)).toBe(true);
  });

  it.each([
    ['let go', () => point(box(), 'pointerup', [210, 410], finger)],
    ['cancelled', () => point(box(), 'pointercancel', [210, 410], finger)],
    ['pressed again', () => point(box(), 'pointerdown', [310, 510], finger)],
  ])('listens to nothing once %s', (_how, end) => {
    setup();
    const pressed = button();
    drag(pressed);
    end();
    expect(keeps(pressed)).toBe(false);
  });

  it('listens to nothing once removed', () => {
    const { unmount } = setup();
    const pressed = button();
    drag(pressed);
    unmount();
    expect(keeps(pressed)).toBe(false);
  });
});

describe('Draggable, after a drag', () => {
  const RELEASED = 5000;
  /** When the browser says the input happened, which is not when the page hears it. */
  const at = <T extends Event>(event: T, stamp: number): T => Object.defineProperty(event, 'timeStamp', { value: stamp });
  const drag = (): void => {
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [110, 110]);
    point(box(), 'pointerup', [110, 110], { timeStamp: RELEASED });
  };
  /** A click with no press before it that the box could hear. */
  const heardAfter = (ms: number, detail = 1): Event => {
    const click = at(createEvent.click(button(), { detail }), RELEASED + ms);
    fireEvent(button(), click);
    return click;
  };

  it('swallows the click the drag ends with, and no other', () => {
    const { onClick } = setup();
    drag();
    expect(heardAfter(0).defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    heardAfter(0);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('swallows the late click of a short finger drag, however long a busy page takes to hear it', () => {
    vi.useFakeTimers();
    const { onClick } = setup();
    drag();
    act(() => void vi.advanceTimersByTime(1000));
    heardAfter(20);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('hears a key at once, which counts no presses', () => {
    const { onClick } = setup();
    drag();
    heardAfter(0, 0);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('hears a later click that no press came before, as a screen reader or a label may send', () => {
    const { onClick } = setup();
    drag();
    heardAfter(301);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('hears the next press, though the drag sent no click', () => {
    const { onClick } = setup();
    drag();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointerup', [310, 510]);
    heardAfter(0);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('hears the next press of a child that keeps its presses to itself', () => {
    const onClick = vi.fn();
    const own = (
      <button type="button" aria-label="Less" onPointerDown={keepToItself} onClick={onClick}>
        -
      </button>
    );
    const { again } = setup();
    drag();
    again({ children: own });
    const less = screen.getByRole('button', { name: 'Less' });
    point(less, 'pointerdown', [310, 510]);
    point(less, 'pointerup', [310, 510]);
    fireEvent(less, at(createEvent.click(less, { detail: 1 }), RELEASED + 50));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('removed halfway reports nothing and leaves no error', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { onDrop, unmount } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [110, 110]);
    unmount();
    point(document.body, 'pointermove', [50, 50]);
    point(document.body, 'pointerup', [50, 50]);
    expect(onDrop).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('told halfway that it cannot be dragged goes back to rest', () => {
    const { onDrop, again } = setup();
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [110, 110]);
    again({ onDrop: undefined });
    expect(cssOf(box())).not.toContain('grabbing;');
    again({ onDrop });
    expect(getComputedStyle(box()).cursor).toBe('grab');
    point(box(), 'pointerup', [110, 110]);
    expect(onDrop).not.toHaveBeenCalled();
  });
});

describe('Draggable, drawn', () => {
  it('adds no role, name or tab stop, and passes its id, attributes and ref on', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Draggable ref={ref} spot={{ x: 0 }} size={{ width: 64, height: 64 }} testID="box" data-place="left">
        <button type="button">Open</button>
      </Draggable>,
    );
    expect(ref.current).toBe(box());
    expect(box().getAttributeNames().sort()).toEqual(['class', 'data-place', 'data-testid']);
  });

  it('is fixed at the theme drawer height, and a finger on it scrolls and selects nothing', () => {
    setup();
    const { drawer } = createTheme().zIndex;
    expect(getComputedStyle(box())).toMatchObject({ position: 'fixed', zIndex: String(drawer), display: 'flex', alignItems: 'center' });
    expect(cssOf(box())).toMatch(/touch-action: ?none/);
    expect(cssOf(box())).toMatch(/[ {;]user-select: ?none/);
  });

  it('with no onDrop is a place only: no hand, and a press is not followed', () => {
    setup({ onDrop: undefined });
    expect(getComputedStyle(box()).cursor).not.toBe('grab');
    expect(cssOf(box())).not.toMatch(/touch-action|user-select/);
    point(button(), 'pointerdown', [310, 510]);
    expect(holder()).toBeNull();
  });

  it.each([
    [0, 'left'],
    [1, 'right'],
  ] as const)('at a share of %s is held by the %s edge, at both widths', (x, edge) => {
    setup({ spot: { x, y: 0.5 }, sideGap: { xs: 12, sm: 24 } });
    const css = cssOf(box());
    expect(css).toMatch(new RegExp(`[ {;]${edge}: ?12px`));
    expect(css).toMatch(new RegExp(`min-width: ?600px.*[ {;]${edge}: ?24px`));
    expect(css).not.toMatch(new RegExp(`[ {;]${edge === 'left' ? 'right' : 'left'}:`));
  });

  it('follows the theme no length of: a dense theme moves nothing', () => {
    render(
      <ThemeProvider theme={createTheme({ typography: { fontSize: 10 }, spacing: 4 })}>
        <Draggable spot={{ x: 0 }} size={{ width: 64, height: 64 }} sideGap={12} gap={12} foot={16} dataTestId="box" />
      </ThemeProvider>,
    );
    const css = cssOf(box());
    for (const rule of ['left:12px', 'bottom:16px', 'gap:12px']) expect(css).toContain(rule);
  });

  it('centres on the foot, at any width', () => {
    setup({ spot: { x: 'center' }, foot: 'calc(1rem + 2px)' });
    expect(getComputedStyle(box())).toMatchObject({ left: '50%', transform: 'translateX(-50%)' });
    expect(cssOf(box())).toContain('bottom:calc(1rem + 2px)');
  });

  it('rests down the dynamic screen, never under its foot', () => {
    setup({ spot: { x: 1, y: 0.25 }, margin: 8, foot: '16px' });
    const top = (screenHeight: string): string =>
      `top:max(8px, min(calc((${screenHeight} - 80px) * 0.25 + 8px), calc(${screenHeight} - 16px - 64px)))`;
    expect(cssOf(box())).toContain(top('100vh'));
    expect(cssOf(box())).toMatch(/@supports \(height: 100dvh\)/);
    expect(cssOf(box())).toContain(top('100dvh'));
  });

  it('rests a share of the way across, and keeps a share past the edge on it', () => {
    const { again } = setup({ spot: { x: 0.4, y: 0.5 }, size: { width: 44, height: 44 } });
    expect(cssOf(box())).toContain('left:max(0px, calc((100vw - 44px) * 0.4))');
    again({ spot: { x: 3, y: -2 } });
    expect(cssOf(box())).toMatch(/[ {;]right: ?0px/);
    expect(cssOf(box())).toContain('* 0 + 0px');
  });

  it('a spot that is no number rests on the left edge and the top margin', () => {
    setup({ spot: { x: NaN, y: NaN }, margin: 8, sideGap: 12 });
    expect(cssOf(box())).not.toContain('NaN');
    expect(cssOf(box())).toMatch(/[ {;]left: ?12px/);
    expect(cssOf(box())).toContain('* 0 + 8px');
  });

  it('a box as wide and as high as the screen rests on its corner, its share 0 / 0', () => {
    setup({ spot: { x: 0 / 0, y: 0 / 0 }, size: SCREEN });
    expect(cssOf(box())).not.toContain('NaN');
    expect(cssOf(box())).toMatch(/[ {;]left: ?0(px)?[;}]/);
  });

  it('lets a press through between its controls only when asked', () => {
    setup({ pressThrough: true });
    expect(getComputedStyle(box()).pointerEvents).toBe('none');
    expect(getComputedStyle(button()).pointerEvents).toBe('auto');
  });

  it('lifts with a shadow while dragged, and animates nothing', () => {
    setup({ lifted: true });
    expect(getComputedStyle(box()).filter).toBe('none');
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [210, 410]);
    expect(cssOf(box())).toContain('drop-shadow(0 12px 18px rgba(0, 0, 0, 0.3))');
    expect(cssOf(box())).not.toMatch(/transition|animation/);
  });

  it('draws another size while dragged, centred on the pressed box, and still reports that box', () => {
    const { onDrop } = setup({
      draggedSize: { width: 44, height: 44 },
      children: ({ dragging }) => <button type="button">{dragging ? 'Moving' : 'Open'}</button>,
    });
    const pressed = button();
    point(pressed, 'pointerdown', [310, 510]);
    point(pressed, 'pointermove', [210, 410]);
    expect(getComputedStyle(box())).toMatchObject({ left: '210px', top: '410px' });
    expect(pressed).toHaveTextContent('Moving');
    point(box(), 'pointerup', [210, 410]);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ left: 200, top: 400, width: 64, height: 64 }));
  });
});

describe('Draggable that is itself a control', () => {
  const own = (): HTMLElement => screen.getByRole('button', { name: 'Show' });
  function setupControl(props: Partial<DraggableProps> = {}) {
    const onPress = vi.fn();
    const given = setup({ onPress, 'aria-label': 'Show', 'aria-expanded': false, children: '3', ...props });
    return { ...given, onPress };
  }

  it('is one button, with its name and state, its attributes and its ref', () => {
    const ref = React.createRef<HTMLElement>();
    render(
      <Draggable
        ref={ref}
        spot={{ x: 0 }}
        size={{ width: 64, height: 64 }}
        onPress={() => undefined}
        aria-label="Show"
        aria-expanded={false}
        data-place="left"
        look={{ 'data-round': '' }}
        dataTestId="box"
      />,
    );
    expect(own()).toBe(box());
    expect(ref.current).toBe(own());
    expect(own().tagName).toBe('BUTTON');
    expect(own()).toHaveAttribute('type', 'button');
    expect(own()).toHaveAttribute('aria-expanded', 'false');
    expect(own()).toHaveAttribute('data-place', 'left');
    expect(own()).toHaveAttribute('data-round', '');
  });

  it('a press that stays presses it, and a drag does not', () => {
    const { onPress, onDrop } = setupControl();
    point(own(), 'pointerdown', [310, 510]);
    point(own(), 'pointerup', [310, 510]);
    fireEvent.click(own(), { detail: 1 });
    expect(onPress).toHaveBeenCalledExactlyOnceWith();
    point(own(), 'pointerdown', [310, 510]);
    point(own(), 'pointermove', [110, 110]);
    point(own(), 'pointerup', [110, 110]);
    fireEvent.click(own(), { detail: 1 });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('hears the tap right after a flick that sent no click, and a key', () => {
    const { onPress } = setupControl();
    point(own(), 'pointerdown', [310, 510]);
    point(own(), 'pointermove', [110, 110]);
    point(own(), 'pointerup', [110, 110]);
    point(own(), 'pointerdown', [310, 510]);
    point(own(), 'pointerup', [310, 510]);
    fireEvent.click(own(), { detail: 1 });
    expect(onPress).toHaveBeenCalledTimes(1);
    fireEvent.click(own(), { detail: 0 });
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('is drawn by its look, and by another while dragged', () => {
    setupControl({ look: ({ dragging }) => ({ width: dragging ? 'px(44)' : 'px(40)', bg: 'primary', 'data-free': dragging ? '' : undefined }) });
    expect(getComputedStyle(own())).toMatchObject({ position: 'fixed', width: '40px', cursor: 'grab', justifyContent: 'center' });
    expect(own()).toHaveTextContent('3');
    expect(own()).not.toHaveAttribute('data-free');
    point(own(), 'pointerdown', [310, 510]);
    point(own(), 'pointermove', [210, 410]);
    expect(getComputedStyle(own())).toMatchObject({ left: '200px', width: '44px', cursor: 'grabbing' });
    expect(own()).toHaveAttribute('data-free', '');
  });

  it('that cannot be dragged shows the hand of a button, and takes the press under pressThrough', () => {
    const { onPress } = setupControl({ onDrop: undefined, pressThrough: true });
    expect(getComputedStyle(own())).toMatchObject({ cursor: 'pointer' });
    expect(getComputedStyle(own()).pointerEvents).not.toBe('none');
    fireEvent.click(own());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

const PAGE = import.meta.glob<string>('./Draggable.md', { query: '?raw', import: 'default', eager: true });

describe('Draggable, the example of its page', () => {
  const { HelpButton } = docExample(PAGE, {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    '@12-apps/ui/layout/BoxButton': boxButton,
    '@12-apps/ui/utility/Draggable': draggable,
  }) as { HelpButton: React.ComponentType<{ label: string; onOpen: () => void }> };

  /** The px a browser makes of a length the box is written with, on this screen. */
  const pxOf = (length: string): number => {
    const plain = length.replace(/calc/g, '').replace(/100d?vh/g, String(innerHeight)).replace(/100vw/g, String(innerWidth));
    const sum = plain.replace(/px/g, '').replace(/max|min/g, (name) => `Math.${name}`);
    return Number(runInNewContext(sum));
  };
  const restOf = (element: Element): { left: number; top: number } => {
    const css = cssOf(element);
    const last = (name: string): string | undefined => [...css.matchAll(new RegExp(`[ {;]${name}: ?([^;}]+)`, 'g'))].at(-1)?.[1];
    const [left, right, top] = [last('left'), last('right'), last('top')];
    return { left: left ? pxOf(left) : innerWidth - PRESSED.width - pxOf(right ?? ''), top: pxOf(top ?? '') };
  };

  it.each([
    ['in the middle', SCREEN, [-120, -200], { left: 180, top: 300 }],
    ['in the lowest right corner', SCREEN, [900, 900], { left: 318, top: 772 }],
    ['in the top left corner', SCREEN, [-900, -900], { left: 8, top: 8 }],
    ['on a screen of its own size', { width: 64, height: 64 }, [-100, -100], { left: 8, top: 8 }],
    ['on a screen the margins fill', { width: 80, height: 80 }, [-100, -100], { left: 8, top: 8 }],
    ['on a screen a little wider than itself', { width: 68, height: 200 }, [-100, -900], { left: 8, top: 8 }],
  ] as const)('let go %s rests right there', (_where, { width, height }, [dx, dy], place) => {
    setScreen(width, height);
    render(<HelpButton label="Open" onOpen={vi.fn()} />);
    const help = screen.getByTestId('help');
    point(button(), 'pointerdown', [310, 510]);
    point(button(), 'pointermove', [310 + dx, 510 + dy]);
    expect(getComputedStyle(help)).toMatchObject({ left: `${place.left}px`, top: `${place.top}px` });
    point(help, 'pointerup', [310 + dx, 510 + dy]);
    expect(getComputedStyle(help).cursor).toBe('grab');
    expect(restOf(help).left).toBeCloseTo(place.left, 6);
    expect(restOf(help).top).toBeCloseTo(place.top, 6);
  });
});
