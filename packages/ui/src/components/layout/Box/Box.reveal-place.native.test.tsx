/** Where `revealKey` brings a box on native: `align`, and the room under it (`scrollMarginBottom`). */
import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { nextFrame } from '../../../platform/focused-field.native';

/** jsdom lays nothing out: a scroller 300 tall over 1000 of content, scrolled to `offset`, with the box 40 tall at `at` in it. */
const place = { at: 100, offset: 500 };
const scrolledTo = (offset: number): void => void Object.assign(place, { offset });
const scrollTo = vi.fn(({ y }: { y: number }) => scrolledTo(y));

beforeEach(() => {
  Object.assign(place, { at: 100, offset: 500 });
  scrollTo.mockClear();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: HTMLElement) {
    if ('getInnerViewRef' in this) {
      Object.assign(this, { scrollTo });
      return new DOMRect(0, 0, 320, 300);
    }
    const scrolls = this.parentElement !== null && 'getInnerViewRef' in this.parentElement;
    return scrolls ? new DOMRect(0, -place.offset, 320, 1000) : new DOMRect(0, place.at - place.offset, 320, 40);
  });
});
afterEach(() => vi.restoreAllMocks());

const inDialog = (box: React.ReactNode): React.JSX.Element => <Box scroll>{box}</Box>;
/** Long enough for a move that would come to have come. */
const wait = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await nextFrame();
};

describe('Box revealKey with a place (native)', () => {
  it.each([
    ['hidden above', 500, undefined, 100],
    ['hidden below', 0, 2, 584],
    ['in view already', 480, 1, 592],
  ])('align start puts the top at the top edge: %s', async (_name, from, margin, y) => {
    Object.assign(place, { at: from === 500 ? 100 : 600, offset: from });
    render(inDialog(<Box revealKey={{ key: 1, align: 'start' }} scrollMarginTop={margin} />));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y, animated: false }));
  });

  it('moves for a new key only: not for a new object, nor another align', async () => {
    const { rerender } = render(inDialog(<Box revealKey={{ key: 1, align: 'start' }} />));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
    scrolledTo(500);
    rerender(inDialog(<Box revealKey={{ key: 1 }} />));
    await wait();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    rerender(inDialog(<Box revealKey={{ key: 2 }} />));
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({ y: 92, animated: false }));
  });
});

describe('Box scrollMarginBottom (native)', () => {
  // The box is 40 tall at 600 in a scroller 300 tall: its foot is at the scroller's foot at 340.
  it.each([
    ['hidden below', 0, 7, 396],
    ['in view, closer to the foot than the margin', 380, 7, 396],
    ['hidden below, with the usual air when unset', 0, undefined, 348],
    ['hidden below, with none at 0', 0, 0, 340],
  ])('%s', async (_name, from, margin, y) => {
    Object.assign(place, { at: 600, offset: from });
    render(inDialog(<Box revealKey={1} scrollMarginBottom={margin} dataTestId="box" />));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y, animated: false }));
    expect(screen.getByTestId('box')).not.toHaveAttribute('scrollmarginbottom');
  });

  it('moves nothing for a box with that much room under it', async () => {
    Object.assign(place, { at: 600, offset: 396 });
    render(inDialog(<Box revealKey={1} scrollMarginBottom={7} />));
    await wait();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
