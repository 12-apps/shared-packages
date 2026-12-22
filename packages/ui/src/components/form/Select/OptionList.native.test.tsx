import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, UIManager } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Select } from './Select.native';
import type { SelectProps } from './Select.types.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';

/** WHERE THE NATIVE `Select`'S OPEN LIST IS, AND WHO HOLDS THE FOCUS: a `Modal` over the page, beside the field. */
const WINDOW = { width: 390, height: 800 };
const LIST = { width: 300, height: 200 };
const OPTIONS = [
  { value: 'a', label: 'Alfa' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gama', disabled: true },
];

let layout: LaidOut;
/** The field's box in the window, as the renderer answers it now. */
let field = { x: 20, y: 100, width: 300, height: 40 };

beforeEach(() => {
  layout = layOut(WINDOW, LIST);
  field = { x: 20, y: 100, width: 300, height: 40 };
  vi.spyOn(UIManager, 'measureInWindow').mockImplementation((_node, done) => {
    done(field.x, field.y, field.width, field.height);
  });
});

afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

const trigger = (id = 's'): HTMLElement => screen.getByTestId(`${id}-select`);
const paper = (id = 's'): HTMLElement => screen.getByTestId(`${id}-select-list-paper`);

async function open(props: Partial<SelectProps> = {}): Promise<ReturnType<typeof render>> {
  const view = render(<Select dataTestId="s" options={OPTIONS} {...props} />);
  fireEvent.click(trigger());
  await layout.settle();
  return view;
}

describe('the open list (native): its place', () => {
  it("hangs from the field's bottom left corner, at the field's width", async () => {
    await open();
    expect(drawnAt(paper())).toMatchObject({ left: 20, top: 140 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '300px' });
  });

  it('stays whole inside the window near its bottom and its right-hand edge', async () => {
    field = { x: 200, y: 740, width: 180, height: 40 };
    await open();
    const at = drawnAt(paper());
    expect(at.bottom).toBe(WINDOW.height - POPOVER_EDGE_GAP);
    expect(at.right).toBe(WINDOW.width - POPOVER_EDGE_GAP);
  });

  it('is never wider than the window leaves room for', async () => {
    field = { x: 0, y: 100, width: 390, height: 40 };
    await open();
    expect(screen.getByRole('listbox')).toHaveStyle({ width: `${WINDOW.width - 2 * POPOVER_EDGE_GAP}px` });
  });

  it('follows the field when the window changes size', async () => {
    await open();
    field = { x: 40, y: 60, width: 500, height: 40 };
    layout.resizeWindow({ width: 900, height: 600 });
    await layout.settle();
    expect(drawnAt(paper())).toMatchObject({ left: 40, top: 100 });
    expect(screen.getByRole('listbox')).toHaveStyle({ width: '500px' });
  });

  it('puts the soft keyboard away, and goes with the field when the page moves it back', async () => {
    let hidden = (): void => undefined;
    const remove = vi.fn();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((_event, listener) => {
      hidden = () => (listener as () => void)();
      return { remove } as unknown as ReturnType<typeof Keyboard.addListener>;
    });
    const dismiss = vi.spyOn(Keyboard, 'dismiss');
    const { unmount } = await open();
    expect(dismiss).toHaveBeenCalledTimes(1);
    field = { ...field, y: 300 };
    act(() => hidden());
    await layout.settle();
    expect(drawnAt(paper()).top).toBe(340);
    unmount();
    expect(remove).toHaveBeenCalled();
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

  it('goes to the first option that can be chosen when none is, past the placeholder and a disabled one', async () => {
    await open({ placeholder: 'Escolha', options: [{ value: 'z', label: 'Zeta', disabled: true }, ...OPTIONS] });
    await waitFor(() => expect(screen.getByTestId('s-option-a')).toHaveFocus());
  });

  it('names the layer after the field', async () => {
    await open({ label: 'Letra' });
    expect(screen.getByRole('dialog', { name: 'Letra' })).toContainElement(screen.getByRole('listbox'));
  });
});
