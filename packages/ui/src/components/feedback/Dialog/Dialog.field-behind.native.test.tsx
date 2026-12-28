import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, ScrollView, TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from './index.native';
import { Sheet } from '../../data-display/Sheet/index.native';
import { Drawer, DrawerContent } from '../../layout/Drawer/index.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * A device goes on naming the field behind an overlay as a button inside takes
 * the focus. That field is not the overlay's: the keyboard's room is not to
 * move the body for it. jsdom lays nothing out, so the boxes are stood here.
 */
interface ScrollerProps {
  testID?: string;
  onLayout?: (event: { nativeEvent: { layout: { height: number } } }) => void;
}

const at = (top: number, height: number) => ({ getBoundingClientRect: () => new DOMRect(0, top, 320, height) });

/** What each scroller was last drawn with. */
function drawn(): ScrollerProps[] {
  const calls = vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mock.calls.map(([props]) => props as ScrollerProps);
  return [...new Map(calls.map((props) => [props.testID, props])).values()];
}

/** Stands every scroller round `node`: 150 in view of a thousand. `scrolls` is told by any of them. */
function standBodies(node: HTMLElement): ReturnType<typeof vi.fn> {
  const scrolls = vi.fn();
  for (let box = node.parentElement; box; box = box.parentElement) {
    if (!['auto', 'scroll'].includes(getComputedStyle(box).overflowY)) continue;
    Object.assign(box, at(64, 150), { scrollTo: scrolls });
    Object.assign(box.firstElementChild as Element, at(64, 1000));
  }
  return scrolls;
}

/** The room every scroller is laid out in, and the frame a scroll waits for. */
async function roomIs(height: number): Promise<void> {
  const frames: FrameRequestCallback[] = [];
  const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
  await act(async () => drawn().forEach(({ onLayout }) => onLayout?.({ nativeEvent: { layout: { height } } })));
  await act(async () => frames.forEach((run) => run(0)));
  held.mockRestore();
}

const inside = (
  <>
    <Pressable role="button" aria-label="Salvar" />
    <TextInput aria-label="Motivo" />
  </>
);

beforeEach(() => {
  vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const OVERLAYS: Array<[string, React.ReactElement]> = [
  ['Dialog', <Dialog key="d" open><DialogContent>{inside}</DialogContent></Dialog>],
  ['Dialog with no DialogContent', <Dialog key="b" open>{inside}</Dialog>],
  ['Drawer', <Drawer key="w" open onClose={vi.fn()}><DrawerContent>{inside}</DrawerContent></Drawer>],
  ['Sheet', <Sheet key="s" open>{inside}</Sheet>],
];

describe.each(OVERLAYS)('%s (native) as the keyboard takes its room', (_name, overlay) => {
  /** Opens it over a page with a field, and focuses `control` inside. */
  const openOn = async (control: () => HTMLElement): Promise<ReturnType<typeof vi.fn>> => {
    render(
      <>
        <TextInput aria-label="Busca" />
        {overlay}
      </>,
    );
    await waitFor(() => {
      act(() => HTMLElement.prototype.focus.call(control()));
      expect(control()).toHaveFocus();
    });
    return standBodies(control());
  };

  it('stays where it is for a field behind it', async () => {
    const save = (): HTMLElement => screen.getByRole('button', { name: 'Salvar' });
    const scrolls = await openOn(save);
    await roomIs(640);
    const behind = Object.assign(screen.getByLabelText('Busca'), at(700, 40));
    vi.spyOn(TextInput.State, 'currentlyFocusedField').mockReturnValue(behind as never);
    act(() => HTMLElement.prototype.focus.call(screen.getByLabelText('Motivo')));
    act(() => HTMLElement.prototype.focus.call(save()));
    await waitFor(() => expect(save()).toHaveFocus());
    await roomIs(150);
    expect(scrolls).not.toHaveBeenCalled();
  });

  it('still shows a field of its own', async () => {
    const own = (): HTMLElement => screen.getByLabelText('Motivo');
    const scrolls = await openOn(own);
    await roomIs(640);
    Object.assign(own(), at(700, 40));
    await roomIs(150);
    expect(scrolls).toHaveBeenCalled();
  });
});
