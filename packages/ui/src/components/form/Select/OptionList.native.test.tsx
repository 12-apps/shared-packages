import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, Platform, Text, UIManager } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Select } from './Select.native';
import type { SelectProps } from './Select.types.native';
import { holdFrames, type Frames } from '../../../platform/__tests__/frames';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';
import { Popover } from '../../data-display/Popover/Popover.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';

/** WHERE THE NATIVE `Select`'S OPEN LIST IS, AND WHO HOLDS THE FOCUS: a `Modal` over the page, beside the field. */
const WINDOW = { width: 390, height: 800 };
const LIST = { width: 300, height: 200 };
const OPTIONS = [
  { value: 'a', label: 'Alfa' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gama', disabled: true },
];

/** Puts the field at this box in the window: what the renderer answers from now on. */
function putField(x: number, y: number, width: number): void {
  vi.spyOn(UIManager, 'measureInWindow').mockImplementation((_node, done) => done(x, y, width, 40));
}

let layout: LaidOut;

beforeEach(() => {
  layout = layOut(WINDOW, LIST);
  putField(20, 100, 300);
});

afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

const trigger = (id = 's'): HTMLElement => screen.getByTestId(`${id}-select`);
const paper = (id = 's'): HTMLElement => screen.getByTestId(`${id}-select-list-paper`);

async function open(props: Partial<SelectProps> = {}): Promise<ReturnType<typeof render> & { laid: LaidOut }> {
  const view = render(<Select dataTestId="s" options={OPTIONS} {...props} />);
  fireEvent.click(trigger());
  await layout.settle();
  return { ...view, laid: layout };
}

describe('the open list (native): its place', () => {
  it("hangs from the field's bottom left corner, at the field's width", async () => {
    await open();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 140 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '300px' });
  });

  it('stays whole inside the window near its bottom and its right-hand edge', async () => {
    putField(200, 740, 180);
    await open();
    const at = drawnAt(paper());
    expect(at.bottom).toBe(WINDOW.height - POPOVER_EDGE_GAP);
    expect(at.right).toBe(WINDOW.width - POPOVER_EDGE_GAP);
  });

  it('is never wider than the window leaves room for', async () => {
    putField(0, 100, 390);
    await open();
    expect(screen.getByRole('listbox')).toHaveStyle({ width: `${WINDOW.width - 2 * POPOVER_EDGE_GAP}px` });
  });

  it('is as wide as a field wider than the widest popover, paper and all', async () => {
    const wide = { width: 1280, height: 800 };
    putField(16, 100, 1248);
    const { laid } = await open();
    laid.grow({ width: 1248, height: 200 });
    laid.resizeWindow(wide);
    await laid.settle();
    expect(drawnAt(paper())).toMatchObject({ left: 16, right: 1264 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '1248px' });
  });

  it("stops a long list 96px short of the window's height", async () => {
    const { laid } = await open();
    expect(screen.getByRole('listbox')).toHaveStyle({ maxHeight: '704px' });
    laid.resizeWindow({ width: 1280, height: 500 });
    expect(screen.getByRole('listbox')).toHaveStyle({ maxHeight: '404px' });
  });

  it('follows the field when the window changes size', async () => {
    const { laid } = await open();
    putField(40, 60, 500);
    laid.resizeWindow({ width: 900, height: 600 });
    await laid.settle();
    expect(drawnAt(paper())).toMatchObject({ left: 40, top: 100 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '500px' });
  });

  it('puts the soft keyboard away, and goes with the field when the page moves it back', async () => {
    const remove = vi.fn();
    const listen = vi
      .spyOn(Keyboard, 'addListener')
      .mockReturnValue({ remove } as unknown as ReturnType<typeof Keyboard.addListener>);
    const dismiss = vi.spyOn(Keyboard, 'dismiss');
    const { unmount, laid } = await open();
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledWith('keyboardDidHide', expect.any(Function));
    putField(20, 300, 300);
    act(() => listen.mock.calls.forEach(([name, hidden]) => name === 'keyboardDidHide' && (hidden as () => void)()));
    await laid.settle();
    expect(drawnAt(paper()).top).toBe(340);
    unmount();
    expect(remove).toHaveBeenCalled();
  });
});

describe('the open list (native): the field moves under it, in a browser', () => {
  /** Where the browser draws the field from here on, said by no event. */
  function moveField(x: number, y: number, width = 300, height = 40): void {
    putField(x, y, width);
    vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
  }

  /** A `Select` in a window of 390 x 800, its field at 20, 100, and the list open under it. */
  async function openAt(): Promise<Awaited<ReturnType<typeof open>> & { frames: Frames; nextFrame: () => Promise<void> }> {
    const held = holdFrames();
    const view = render(<Select dataTestId="s" options={OPTIONS} />);
    moveField(20, 100);
    fireEvent.click(trigger());
    await layout.settle();
    const nextFrame = async (): Promise<void> => {
      held.draw();
      await layout.settle();
    };
    return { ...view, laid: layout, frames: held, nextFrame };
  }

  beforeEach(() => {
    vi.stubGlobal('DOMRect', class {
      constructor(readonly x: number, readonly y: number, readonly width: number, readonly height: number) {}
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('goes with a field still scrolled when it opened, on every frame, and rests where that rests', async () => {
    const { nextFrame } = await openAt();
    for (const y of [420, 300, 260, 250]) {
      moveField(20, y);
      await nextFrame();
      expect(drawnAt(paper()).top).toBe(y + 40);
    }
  });

  it('goes with a field pushed down by what grows above it', async () => {
    const { nextFrame } = await openAt();
    moveField(20, 180);
    await nextFrame();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 220 });
  });

  it('goes with a field scrolled sideways', async () => {
    const { nextFrame } = await openAt();
    moveField(60, 100);
    await nextFrame();
    expect(drawnAt(paper())).toMatchObject({ left: 60, top: 140 });
  });

  it('is as wide as a field that changes width', async () => {
    const { nextFrame } = await openAt();
    moveField(20, 100, 200);
    await nextFrame();
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '200px' });
  });

  it('stays inside the window when the field leaves it, then when the window is shorter', async () => {
    const { laid, nextFrame } = await openAt();
    moveField(20, -500);
    await nextFrame();
    expect(drawnAt(paper()).top).toBe(POPOVER_EDGE_GAP);
    moveField(20, 700);
    await nextFrame();
    laid.resizeWindow({ width: 390, height: 420 });
    await laid.settle();
    expect(drawnAt(paper()).bottom).toBe(420 - POPOVER_EDGE_GAP);
  });

  it('stays as it is when the field is hidden', async () => {
    const { nextFrame } = await openAt();
    moveField(0, 0, 0, 0);
    await nextFrame();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 140 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '300px' });
  });

  it('stays where it is over a field the scroll does not move, as in a dialog', async () => {
    const { nextFrame } = await openAt();
    vi.stubGlobal('scrollY', 150);
    fireEvent.scroll(document);
    await nextFrame();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 140 });
    // Nor is that scroll added to a later move of the field.
    moveField(20, 180);
    await nextFrame();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 220 });
  });

  it('measures nothing on a frame where the field stands still', async () => {
    const { nextFrame } = await openAt();
    moveField(20, 180);
    await nextFrame();
    vi.mocked(UIManager.measureInWindow).mockClear();
    await nextFrame();
    expect(UIManager.measureInWindow).not.toHaveBeenCalled();
  });

  it('is watched by no frame on a device, whose field has no box to read', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { frames } = await openAt();
    expect(frames.asked()).toBe(0);
  });

  it.each(['ios', 'android'] as const)('never asks the field for its box on %s, whose view may have no such method', async (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    render(<Select dataTestId="s" options={OPTIONS} />);
    const callers: string[] = [];
    const field = trigger();
    const box = field.getBoundingClientRect();
    // The renderer standing in for the device measures with the same method, so what counts is who calls it.
    vi.spyOn(field, 'getBoundingClientRect').mockImplementation(() => {
      callers.push(new Error('asked').stack ?? '');
      return box;
    });
    fireEvent.click(field);
    await layout.settle();
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(callers.filter((stack) => stack.includes('OptionList.native.tsx'))).toEqual([]);
  });

  it('is watched by no frame before it opens, nor once it is closed or gone', async () => {
    const { unmount, frames } = await openAt();
    expect(frames.asked()).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('s-option-b'));
    expect(frames.asked()).toBe(0);
    fireEvent.click(trigger());
    unmount();
    expect(frames.asked()).toBe(0);
  });
});

/** Whether the browser's window is kept from scrolling. */
const pageHeld = (): boolean =>
  [document.documentElement, document.body].some(({ style }) => style.overflowY === 'hidden');

describe('the open list (native): the page under it, in a browser', () => {
  it.each([
    ['a pick', () => fireEvent.click(screen.getByTestId('s-option-b'))],
    ['Escape', () => fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' })],
    ['the field gone', (unmount: () => void) => unmount()],
  ])('stands still while the list is open, and not after %s', async (_way, close) => {
    const { unmount } = await open();
    expect(pageHeld()).toBe(true);
    close(unmount);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(pageHeld()).toBe(false);
  });

  it('is never scrolled to the field when the focus goes back to it', async () => {
    await open();
    await waitFor(() => expect(trigger()).not.toHaveFocus());
    const focus = vi.spyOn(trigger(), 'focus');
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(focus.mock.calls[0]).toEqual([{ preventScroll: true }]);
  });

  it('is left alone by a closed field and by another popover', () => {
    render(
      <>
        <Select dataTestId="s" options={OPTIONS} />
        <Popover open anchorEl={null} onClose={vi.fn()} aria-label="Ajuda">
          <Text>Ajuda</Text>
        </Popover>
      </>,
    );
    expect(screen.getByRole('dialog', { name: 'Ajuda' })).toBeTruthy();
    expect(pageHeld()).toBe(false);
  });
});

describe('the open list (native): closing it', () => {
  it('closes on a tap outside, once, and gives the focus back', async () => {
    const onClose = vi.fn();
    await open({ onClose });
    const backdrop = screen.getByTestId('s-select-list-backdrop');
    fireEvent.mouseDown(backdrop);
    fireEvent.mouseUp(backdrop);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('reports the closing and then the pick, once each, with the list already gone', async () => {
    const calls: string[] = [];
    const say = (what: string) => (): void => void calls.push(`${what}, ${screen.queryAllByRole('listbox').length} open`);
    await open({ onClose: say('close'), onChange: say('change') });
    fireEvent.click(screen.getByTestId('s-option-b'));
    expect(calls).toEqual(['close, 0 open', 'change, 0 open']);
  });

  it('opens and closes again and again, and reports each', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(<Select dataTestId="s" options={OPTIONS} onOpen={onOpen} onClose={onClose} />);
    for (let time = 0; time < 5; time += 1) {
      fireEvent.click(trigger());
      fireEvent.click(trigger());
    }
    expect(onOpen).toHaveBeenCalledTimes(5);
    expect(onClose).toHaveBeenCalledTimes(5);
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
  });

  it('goes with the field when that is unmounted open, and reports nothing', async () => {
    const onClose = vi.fn();
    const { unmount } = await open({ onClose });
    unmount();
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves the other field on the screen alone', async () => {
    render(
      <>
        <Select dataTestId="s" options={OPTIONS} />
        <Select dataTestId="t" options={OPTIONS} />
      </>,
    );
    fireEvent.click(trigger('s'));
    fireEvent.click(screen.getByTestId('s-option-b'));
    fireEvent.click(trigger('t'));
    fireEvent.click(screen.getByTestId('t-option-a'));
    expect(trigger('s')).toHaveTextContent('Beta');
    expect(trigger('t')).toHaveTextContent('Alfa');
    await waitFor(() => expect(trigger('t')).toHaveFocus());
  });
});

describe('the open list (native): the focus when it opens', () => {
  it('goes to the chosen option', async () => {
    await open({ defaultValue: 'b' });
    await waitFor(() => expect(screen.getByTestId('s-option-b')).toHaveFocus());
  });

  it("goes to the chosen option inside a dialog, whose own focus trap was the page's until then", async () => {
    render(
      <Dialog open title="Nova entrega" onClose={vi.fn()}>
        <Select dataTestId="s" options={OPTIONS} defaultValue="b" />
      </Dialog>,
    );
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.getByTestId('s-option-b')).toHaveFocus());
  });

  it('goes to the first option that can be chosen when none is, past the placeholder and a disabled one', async () => {
    await open({ placeholder: 'Escolha', options: [{ value: 'z', label: 'Zeta', disabled: true }, ...OPTIONS] });
    await waitFor(() => expect(screen.getByTestId('s-option-a')).toHaveFocus());
  });

  it('names the layer after a field that only has an aria-label', async () => {
    await open({ 'aria-label': 'Ordem' });
    expect(screen.getByRole('dialog', { name: 'Ordem' })).toContainElement(screen.getByRole('listbox'));
  });

  it('names the layer after the field', async () => {
    await open({ label: 'Letra' });
    expect(screen.getByRole('dialog', { name: 'Letra' })).toContainElement(screen.getByRole('listbox'));
  });
});
