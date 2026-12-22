import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, Platform, UIManager } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Select } from './Select.native';
import type { SelectProps } from './Select.types.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';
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
    act(() => listen.mock.calls.forEach(([, hidden]) => (hidden as () => void)()));
    await laid.settle();
    expect(drawnAt(paper()).top).toBe(340);
    unmount();
    expect(remove).toHaveBeenCalled();
  });
});

/** The document is scrolled this far, and says so. */
async function scrollDocument(y: number): Promise<void> {
  vi.stubGlobal('scrollY', y);
  fireEvent.scroll(window);
  await layout.settle();
}

describe('the open list (native): when the document scrolls', () => {
  it('goes with the field', async () => {
    await open();
    putField(20, 60, 300);
    await scrollDocument(40);
    expect(drawnAt(paper()).top).toBe(100);
  });

  it('goes with the field off the window, and back', async () => {
    await open();
    putField(20, -640, 300);
    await scrollDocument(740);
    expect(drawnAt(paper()).top).toBe(-600);
    putField(20, 100, 300);
    await scrollDocument(0);
    expect(drawnAt(paper()).top).toBe(140);
  });

  it('stays where it is over a field the scroll does not move, as in a dialog', async () => {
    putField(20, 740, 300);
    const { laid } = await open();
    await scrollDocument(150);
    expect(drawnAt(paper()).bottom).toBe(WINDOW.height - POPOVER_EDGE_GAP);
    // Nor is that scroll taken for the reason of a later move.
    putField(20, 700, 300);
    laid.resizeWindow({ width: 380, height: 800 });
    await laid.settle();
    expect(drawnAt(paper()).bottom).toBe(WINDOW.height - POPOVER_EDGE_GAP);
  });

  it('comes back inside the window when the field then moves for another reason', async () => {
    const { laid } = await open();
    putField(20, -640, 300);
    await scrollDocument(740);
    putField(20, 740, 300);
    laid.resizeWindow({ width: 380, height: 800 });
    await laid.settle();
    expect(drawnAt(paper()).bottom).toBe(WINDOW.height - POPOVER_EDGE_GAP);
  });

  it('listens while it is open and no longer, and not at all on a device', async () => {
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const scrolls = (spy: typeof added | typeof removed): number =>
      spy.mock.calls.filter(([type]) => type === 'scroll').length;
    const { unmount } = await open();
    expect(scrolls(added)).toBeGreaterThan(0);
    fireEvent.click(trigger());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(scrolls(removed)).toBe(scrolls(added));
    unmount();
    added.mockClear();
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios' as typeof Platform.OS);
    await open();
    expect(scrolls(added)).toBe(0);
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
