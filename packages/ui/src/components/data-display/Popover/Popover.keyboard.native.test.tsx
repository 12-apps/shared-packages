import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it, onTestFinished } from 'vitest';

import { Popover } from './Popover.native';
import { POPOVER_TEST_ID } from './Popover.metrics';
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

describe('Popover (native): the focused field under the keyboard', () => {
  it('is in sight once the keyboard is up, the ninth of nine fields focused', async () => {
    const device = phoneForTest();
    function Anchored(): React.JSX.Element {
      const [anchor, setAnchor] = React.useState<View | null>(null);
      return (
        <>
          <View ref={setAnchor} testID="anchor" />
          <Popover open={anchor !== null} anchorEl={anchor} onClose={() => undefined} aria-label="Cadastro">
            <NineFields />
          </Popover>
        </>
      );
    }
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
});
