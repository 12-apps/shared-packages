import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it, onTestFinished } from 'vitest';

import { Popover } from './Popover.native';
import { POPOVER_EDGE_GAP, POPOVER_TEST_ID } from './Popover.metrics';
import {
  KEYBOARD_TOP,
  NineFields,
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
 * THE FOCUSED FIELD OF A NATIVE `Popover` WHEN THE KEYBOARD COMES UP (FUT-8660).
 *
 * The paper is placed in the window the keyboard leaves and capped to it, so
 * its body has less room and brings the focused field into what is left.
 */
/** A 390x844 phone for this test alone, put back when it ends. */
function phoneForTest(): Phone {
  const made = phone();
  onTestFinished(() => made.undo());
  return made;
}

/** The paper and its body as they are laid out now: the paper as tall as its cap lets it be. */
async function layOutPaper(device: Phone, paper: HTMLElement, body: Body | null, content: number): Promise<number> {
  const height = Math.min(content, styleLength(paper, 'maxHeight', Infinity));
  await device.layOut(paper, { width: 300, height });
  if (body) body.top = translatedTop(paper);
  return height;
}

/** A popover of nine fields under a View, open once the View is there and `open` holds. */
function Anchored({ open = true }: { open?: boolean }): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  return (
    <>
      <View ref={setAnchor} testID="anchor" />
      <Popover open={open && anchor !== null} anchorEl={anchor} onClose={() => undefined} aria-label="Cadastro">
        <NineFields />
      </Popover>
    </>
  );
}

describe('Popover (native): the focused field under the keyboard', () => {
  it('is in sight once the keyboard is up, the ninth of nine fields focused', async () => {
    const device = phoneForTest();
    render(<Anchored />);
    Object.assign(screen.getByTestId('anchor'), { getBoundingClientRect: () => new DOMRect(16, 40, 100, 24) });
    const paper = await screen.findByTestId(`${POPOVER_TEST_ID}-paper`);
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
    render(<Anchored />);
    Object.assign(screen.getByTestId('anchor'), { getBoundingClientRect: () => new DOMRect(16, 400, 100, 24) });
    const paper = await screen.findByTestId(`${POPOVER_TEST_ID}-paper`);
    const height = await layOutPaper(device, paper, null, 300);
    await waitFor(() => expect(translatedTop(paper)).toBe(400));
    expect(translatedBottom(paper, height)).toBeGreaterThan(KEYBOARD_TOP);

    device.showKeyboard();
    const lifted = await layOutPaper(device, paper, null, 300);

    await waitFor(() => expect(translatedBottom(paper, lifted)).toBeLessThanOrEqual(KEYBOARD_TOP - POPOVER_EDGE_GAP));
  });

  it('opened low with the keyboard already up, ends above it, and stops listening once closed', async () => {
    const device = phoneForTest();
    const { rerender } = render(<Anchored open={false} />);
    Object.assign(screen.getByTestId('anchor'), { getBoundingClientRect: () => new DOMRect(16, 400, 100, 24) });
    device.keyboardAlreadyUp();
    expect(device.listening()).toBe(0);

    rerender(<Anchored />);
    const paper = await screen.findByTestId(`${POPOVER_TEST_ID}-paper`);
    const height = await layOutPaper(device, paper, null, 300);

    await waitFor(() => expect(translatedBottom(paper, height)).toBeLessThanOrEqual(KEYBOARD_TOP - POPOVER_EDGE_GAP));
    expect(device.listening()).toBeGreaterThan(0);
    rerender(<Anchored open={false} />);
    await waitFor(() => expect(device.listening()).toBe(0));
  });
});
