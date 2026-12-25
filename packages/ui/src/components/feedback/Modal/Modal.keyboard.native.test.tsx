import { render, screen } from '@testing-library/react';
import { describe, expect, it, onTestFinished } from 'vitest';

import { Modal } from './Modal.native';
import {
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
  type Phone,
} from '../../../__tests__/soft-keyboard';

/**
 * THE FOCUSED FIELD OF A NATIVE `Modal` WHEN THE KEYBOARD COMES UP (FUT-8660).
 *
 * The overlay gives up the room the keyboard covers as padding at its foot;
 * the body is laid out in what is left, and the scroller brings the focused
 * field into it.
 */
/** A 390x844 phone for this test alone, put back when it ends. */
function phoneForTest(): Phone {
  const made = phone();
  onTestFinished(() => made.undo());
  return made;
}

describe('Modal (native): the focused field under the keyboard', () => {
  it('is in sight once the keyboard is up, the ninth of nine fields focused', async () => {
    const device = phoneForTest();
    render(
      <Modal open dataTestId="m">
        <NineFields />
      </Modal>,
    );
    const overlay = screen.getByTestId('m').parentElement as HTMLElement;
    await device.layOut(overlay, { height: PHONE.height });
    const body = standBody(scrollerOf(screen.getByRole('textbox', { name: fieldLabel(9) })), { top: 64, height: 720, length: 1000 });
    await device.layOut(body.node, { height: body.height });
    const ninth = await focusField(9, body, 640);

    device.showKeyboard();
    const foot = PHONE.height - styleLength(overlay, 'paddingBottom', 0);
    await roomBecomes(device, body, Math.min(body.height, foot - body.top));

    expect(inSight(ninth, body)).toBe(true);
  });
});
