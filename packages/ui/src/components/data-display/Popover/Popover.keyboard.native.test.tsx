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
import { Dialog } from '../../feedback/Dialog/index.native';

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

/** A popover of nine fields under a View, open once the View is there and `open` holds; `notice` keeps it mounted, non-modal. */
function Anchored({ open = true, notice = false }: { open?: boolean; notice?: boolean }): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  return (
    <>
      <View ref={setAnchor} testID="anchor" />
      {notice ? (
        <Popover nonModal keepMounted open={open && anchor !== null} anchorEl={anchor}>
          <NineFields />
        </Popover>
      ) : (
        <Popover open={open && anchor !== null} anchorEl={anchor} onClose={() => undefined} aria-label="Cadastro">
          <NineFields />
        </Popover>
      )}
    </>
  );
}

/** Where a panel waits, laid out but not seen, until its place is known. */
const OFF_WINDOW = -100000;

/**
 * A kept-mounted notice under an anchor at 40, laid out `height` high on one open
 * and closed, the keyboard changed between: 'down then up' opened with none and
 * raised while closed, 'up then down' opened under it and dropped while open.
 * `reopen` opens it again with no new layout, as a paper whose size is unchanged gets none.
 */
async function closedAfterAnOpen(
  device: Phone,
  order: 'down then up' | 'up then down',
  height: number,
): Promise<{ paper: HTMLElement; reopen: () => void }> {
  const { rerender } = render(<Anchored notice open={false} />);
  Object.assign(screen.getByTestId('anchor'), { getBoundingClientRect: () => new DOMRect(16, 40, 100, 24) });
  if (order === 'up then down') device.keyboardAlreadyUp();
  rerender(<Anchored notice />);
  const paper = await screen.findByTestId(`${POPOVER_TEST_ID}-paper`);
  await layOutPaper(device, paper, null, height);
  await waitFor(() => expect(translatedTop(paper)).toBeGreaterThan(0));
  if (order === 'up then down') {
    device.hideKeyboard();
    device.keyboardAlreadyDown();
  }
  rerender(<Anchored notice open={false} />);
  await waitFor(() => expect(device.listening()).toBe(0));
  if (order === 'down then up') device.keyboardAlreadyUp();
  return { paper, reopen: () => rerender(<Anchored notice />) };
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

  it('moves a notice hosted by a modal to end above the keyboard', async () => {
    const device = phoneForTest();
    render(<Dialog open title="Item" onClose={() => undefined}><Anchored notice /></Dialog>);
    Object.assign(screen.getByTestId('anchor'), { getBoundingClientRect: () => new DOMRect(16, 400, 100, 24) });
    const paper = await screen.findByTestId(`${POPOVER_TEST_ID}-paper`);
    expect(screen.getByTestId('portal-host-layer').contains(paper)).toBe(true);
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

  it('kept mounted while closed, reopened under the keyboard with its size unchanged, comes back in sight', async () => {
    const device = phoneForTest();
    const { paper, reopen } = await closedAfterAnOpen(device, 'down then up', 200);

    // The same paper, the same size: no layout comes, so the place must not wait for one.
    reopen();

    await waitFor(() => expect(translatedTop(paper)).toBe(40));
    expect(translatedBottom(paper, 200)).toBeLessThanOrEqual(KEYBOARD_TOP - POPOVER_EDGE_GAP);
  });

  it('kept mounted while closed, the keyboard fallen while it was open, reopened with its size unchanged, is in sight', async () => {
    const device = phoneForTest();
    const { paper, reopen } = await closedAfterAnOpen(device, 'up then down', 200);

    // Laid out last under the keyboard, reopened with none: the same size, so no layout comes.
    reopen();

    await waitFor(() => expect(translatedTop(paper)).toBe(40));
  });

  // The room above the keyboard is 504 - 2 * 16 = 472: a paper that tall may be capped, or only that tall.
  for (const order of ['down then up', 'up then down'] as const) {
    for (const height of [471.5, 472]) {
      it(`kept mounted, ${height} high where the room under the keyboard is 472, reopened (${order}) is in sight`, async () => {
        const device = phoneForTest();
        const { paper, reopen } = await closedAfterAnOpen(device, order, height);

        reopen();

        await waitFor(() => expect(translatedTop(paper)).toBeGreaterThan(0));
        const line = order === 'down then up' ? KEYBOARD_TOP : PHONE.height;
        // A transform is snapped to whole pixels, so a half-pixel paper may end half a pixel into the edge gap.
        expect(translatedBottom(paper, height)).toBeLessThanOrEqual(line - POPOVER_EDGE_GAP + 0.5);
      });
    }
  }

  it('kept mounted, taller than the room the keyboard leaves, reopened under it never paints past the keyboard', async () => {
    const device = phoneForTest();
    const { paper, reopen } = await closedAfterAnOpen(device, 'down then up', 600);

    reopen();

    // Frames go by with no layout yet: the paper is out of sight or above the keyboard, never by its old 600.
    await waitFor(() => {
      const top = translatedTop(paper);
      expect(top === OFF_WINDOW || translatedBottom(paper, 600) <= KEYBOARD_TOP - POPOVER_EDGE_GAP, `top ${top}`).toBe(true);
    });
    const capped = await layOutPaper(device, paper, null, 600);
    await waitFor(() => expect(translatedBottom(paper, capped)).toBeLessThanOrEqual(KEYBOARD_TOP - POPOVER_EDGE_GAP));
    expect(translatedTop(paper)).toBeGreaterThan(0);
  });
});
