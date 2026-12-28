import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, onTestFinished } from 'vitest';

import { MENU_EDGE_GAP } from './DropdownMenu.metrics';
import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/index.native';
import {
  KEYBOARD_TOP,
  PHONE,
  fieldLabel,
  focusField,
  inSight,
  phone,
  roomBecomes,
  scrollerOf,
  standBody,
  styleLength,
  translatedBottom,
  translatedTop,
  type Body,
  type Phone,
} from '../../../__tests__/soft-keyboard';

/**
 * THE FOCUSED FIELD OF A NATIVE `DropdownMenu` WHEN THE KEYBOARD COMES UP (FUT-8660).
 *
 * A menu can hold fields (an item's `component`). The paper is placed in the
 * window the keyboard leaves and capped to it, and its list is the shared
 * field scroller, which brings the focused field into what is left.
 */
/** A 390x844 phone for this test alone, put back when it ends. */
function phoneForTest(): Phone {
  const made = phone();
  onTestFinished(() => made.undo());
  return made;
}

const FIELDS: DropdownMenuItem[] = Array.from({ length: 9 }, (_, i) => ({
  id: `f${i + 1}`,
  label: fieldLabel(i + 1),
  component: <Input label={fieldLabel(i + 1)} />,
}));

/** A paper held past the window while its place is not known yet. */
const isOff = (transform: string): boolean => /translateY\(-\d{4,}px\)/.test(transform);
const outOfSight = (node: HTMLElement): boolean => isOff(node.style.transform);

/** The paper and its list as they are laid out now: the paper as tall as its cap lets it be. */
async function layOutPaper(device: Phone, paper: HTMLElement, body: Body | null, content: number): Promise<number> {
  const height = Math.min(content, styleLength(paper, 'maxHeight', Infinity));
  await device.layOut(paper, { width: 300, height });
  if (body) body.top = translatedTop(paper);
  return height;
}

describe('DropdownMenu (native): the focused field under the keyboard', () => {
  it('is in sight once the keyboard is up, the ninth of nine fields focused', async () => {
    const device = phoneForTest();
    render(<DropdownMenu items={FIELDS} maxHeight={760} trigger={<Button aria-label="Mais">⋮</Button>} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const paper = await screen.findByRole('menu');
    await layOutPaper(device, paper, null, 720);
    const body = standBody(scrollerOf(screen.getByRole('textbox', { name: fieldLabel(9) })), {
      top: translatedTop(paper),
      height: 720,
      length: 1000,
    });
    await device.layOut(body.node, { height: body.height });
    const ninth = await focusField(9, body, 640);
    expect(PHONE.height).toBeGreaterThan(body.top + 640);

    device.showKeyboard();
    await roomBecomes(device, body, await layOutPaper(device, paper, body, 720));

    expect(inSight(ninth, body)).toBe(true);
  });

  it('moves a paper anchored low to end above the keyboard', async () => {
    const device = phoneForTest();
    render(<DropdownMenu items={FIELDS} maxHeight={760} trigger={<Button aria-label="Mais">⋮</Button>} />);
    const trigger = screen.getByRole('button', { name: 'Mais' });
    Object.assign(trigger, { getBoundingClientRect: () => new DOMRect(16, 376, 44, 24) });
    fireEvent.click(trigger);
    const paper = await screen.findByRole('menu');
    const height = await layOutPaper(device, paper, null, 300);
    await waitFor(() => expect(translatedTop(paper)).toBeGreaterThanOrEqual(400));
    expect(translatedBottom(paper, height)).toBeGreaterThan(KEYBOARD_TOP);

    device.showKeyboard();
    const lifted = await layOutPaper(device, paper, null, 300);

    await waitFor(() => expect(translatedBottom(paper, lifted)).toBeLessThanOrEqual(KEYBOARD_TOP - MENU_EDGE_GAP));
  });

  it('opened low with the keyboard already up, ends above it, and stops listening once closed', async () => {
    const device = phoneForTest();
    render(<DropdownMenu items={FIELDS} maxHeight={760} trigger={<Button aria-label="Mais">⋮</Button>} />);
    const trigger = screen.getByRole('button', { name: 'Mais' });
    Object.assign(trigger, { getBoundingClientRect: () => new DOMRect(16, 376, 44, 24) });
    device.keyboardAlreadyUp();
    expect(device.listening()).toBe(0);

    fireEvent.click(trigger);
    const paper = await screen.findByRole('menu');
    const height = await layOutPaper(device, paper, null, 300);

    await waitFor(() => expect(translatedBottom(paper, height)).toBeLessThanOrEqual(KEYBOARD_TOP - MENU_EDGE_GAP));
    expect(device.listening()).toBeGreaterThan(0);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyUp(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(device.listening()).toBe(0);
  });

  // The first frame is the one placed before the paper's own size is known (UI review F2 and F3, round 3).
  it('places its first frame above the keyboard already up, or out of sight, before it is laid out', async () => {
    const device = phoneForTest();
    render(<DropdownMenu items={FIELDS} maxHeight={760} trigger={<Button aria-label="Mais">⋮</Button>} />);
    const trigger = screen.getByRole('button', { name: 'Mais' });
    Object.assign(trigger, { getBoundingClientRect: () => new DOMRect(16, 376, 44, 24) });
    device.keyboardAlreadyUp();

    fireEvent.click(trigger);
    const paper = await screen.findByRole('menu');
    const tallest = styleLength(paper, 'maxHeight', Infinity);
    expect(outOfSight(paper) || translatedBottom(paper, tallest) <= KEYBOARD_TOP - MENU_EDGE_GAP, paper.style.transform).toBe(true);
  });

  it('reopened once the keyboard fell while it was closed, its first frame is where it ends, or out of sight', async () => {
    const device = phoneForTest();
    render(<DropdownMenu items={FIELDS} maxHeight={760} trigger={<Button aria-label="Mais">⋮</Button>} />);
    const trigger = screen.getByRole('button', { name: 'Mais' });
    Object.assign(trigger, { getBoundingClientRect: () => new DOMRect(16, 100, 44, 24) });
    const close = async (): Promise<void> => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
      fireEvent.keyUp(document.body, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    };
    device.keyboardAlreadyUp();
    fireEvent.click(trigger);
    const capped = await screen.findByRole('menu');
    await layOutPaper(device, capped, null, 800);
    await close();
    device.keyboardAlreadyDown();

    fireEvent.click(trigger);
    const paper = await screen.findByRole('menu');
    const first = paper.style.transform;
    await layOutPaper(device, paper, null, 800);
    await waitFor(() => expect(outOfSight(paper)).toBe(false));
    const settled = paper.style.transform;
    expect(isOff(first) ? settled : first).toBe(settled);
  });
});
