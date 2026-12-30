/** `revealKey` on native: the library's scrollers move for a new key, by only what the box needs. */
import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { View } from 'react-native';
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

describe('Box revealKey (native)', () => {
  it('shows a box first drawn with a key, with scrollMarginTop over it', async () => {
    render(inDialog(<Box revealKey={1} scrollMarginTop={2} />));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 84, animated: false }));
  });

  it('keeps the usual air over it with no scrollMarginTop', async () => {
    render(inDialog(<Box revealKey={1} />));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 92, animated: false }));
  });

  it('moves again for a new key over the same words, not for the same key', async () => {
    const { rerender } = render(inDialog(<Box revealKey={1}>x</Box>));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
    scrolledTo(500);
    rerender(inDialog(<Box revealKey={1} mb={2}>x</Box>));
    await wait();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    rerender(inDialog(<Box revealKey={2}>x</Box>));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['without a key', 500, undefined],
    ['fully in view, closer to the top than scrollMarginTop', 96, 1],
  ])('moves nothing %s', async (_name, from, key) => {
    scrolledTo(from);
    render(inDialog(<Box revealKey={key} scrollMarginTop={2} />));
    await wait();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('is nothing with no scroller round it, and hands the view to the ref', async () => {
    const ref = React.createRef<View>();
    render(<Box ref={ref} revealKey={1} dataTestId="box" />);
    await wait();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(ref.current).toBe(screen.getByTestId('box'));
  });
});
