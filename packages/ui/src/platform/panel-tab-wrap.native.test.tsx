/**
 * Shift+Tab from the native Modal's own panel goes to its last control
 * (FUT-9017). react-native-web's trap tries each box before what is inside it,
 * so with the backdrop no longer focusable it handed the focus back to the
 * panel every time; only the focused backdrop used to break that loop.
 */
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Modal } from '../components/feedback/Modal/Modal.native';
import { Button } from '../components/form/Button/Button.native';

/** Focus through the prototype: the flakiness lint flags `.focus()`. */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

/** A key the browser would act on, unless the handler refused it. */
function press(target: HTMLElement, init: { key: string; shiftKey?: boolean }): boolean {
  const event = createEvent.keyDown(target, init);
  act(() => {
    fireEvent(target, event);
  });
  return !event.defaultPrevented;
}

/** react-native-web's brackets around the trap: where Tab and Shift+Tab land from its ends. */
function brackets(panel: HTMLElement): { before: HTMLElement; after: HTMLElement } {
  const trap = panel.closest('[role="dialog"]')?.parentElement;
  const before = trap?.previousElementSibling;
  const after = trap?.nextElementSibling;
  if (!(before instanceof HTMLElement) || !(after instanceof HTMLElement)) throw new Error('no focus brackets');
  return { before, after };
}

const drawModal = (): void => {
  render(
    <Modal open onClose={() => undefined} dataTestId="m">
      <Button>Cancelar</Button>
      <Button>Salvar</Button>
    </Modal>,
  );
};
const button = (name: string): HTMLElement => screen.getByRole('button', { name });

describe('Modal (native): Shift+Tab from its panel', () => {
  it('goes to the last control, and the browser moves nothing more', async () => {
    drawModal();
    const panel = screen.getByTestId('m');
    focusOn(panel);
    expect(press(panel, { key: 'Tab', shiftKey: true })).toBe(false);
    await waitFor(() => expect(button('Salvar')).toHaveFocus());
  });

  it('leaves Tab, and Shift+Tab from a control, to the browser', () => {
    drawModal();
    const panel = screen.getByTestId('m');
    focusOn(panel);
    expect(press(panel, { key: 'Tab' })).toBe(true);
    focusOn(button('Salvar'));
    expect(press(button('Salvar'), { key: 'Tab', shiftKey: true })).toBe(true);
  });

  it('still cycles: Tab out of the last control comes back in, and never to the backdrop', async () => {
    drawModal();
    const panel = screen.getByTestId('m');
    const backdrop = screen.getByTestId('m-backdrop');
    focusOn(button('Salvar'));
    focusOn(brackets(panel).after);
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
    await waitFor(() => expect(backdrop).not.toHaveFocus());
  });
  it('reaches a trailing editor too: the wrap reads the one native tab-stop list', async () => {
    render(
      <Modal open onClose={() => undefined} dataTestId="m">
        <Button>Salvar</Button>
        <div data-testid="editor" contentEditable suppressContentEditableWarning />
      </Modal>,
    );
    const editor = screen.getByTestId('editor');
    // jsdom reports -1 for an editable box; a browser reports 0.
    Object.defineProperty(editor, 'tabIndex', { value: 0 });
    const panel = screen.getByTestId('m');
    focusOn(panel);
    expect(press(panel, { key: 'Tab', shiftKey: true })).toBe(false);
    await waitFor(() => expect(editor).toHaveFocus());
  });
});
