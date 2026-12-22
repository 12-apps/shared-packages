/**
 * What the native Carousel hands to its platform parts, where jsdom shows no
 * result: a press that ends a drag, and the selected state a screen reader reads.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { Carousel } from './index.native';
import { useSwipe } from '../../../platform/use-swipe.native';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';

const pressables: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressables.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

vi.mock('../../../platform/use-swipe.native', () => ({ useSwipe: vi.fn() }));

const endOfDrag = (isDrag: boolean) =>
  vi.mocked(useSwipe).mockReturnValue({ swipeProps: {}, swipeStyle: undefined, isDrag: () => isDrag } as never);

beforeEach(() => {
  pressables.length = 0;
  endOfDrag(false);
});

const items = ['a', 'b'].map((id) => ({ id, content: null, image: `https://x.test/${id}.jpg`, alt: `Foto ${id}` }));

const mount = async (onClick?: () => void) => {
  render(<Carousel items={items} copy={PT_BR_CAROUSEL_COPY} showThumbnails onClick={onClick} />);
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
};

it.each([
  ['reports a press on the slide', false, 1],
  ['ignores the press that ends a drag', true, 0],
])('%s', async (_name, isDrag, taps) => {
  endOfDrag(isDrag);
  const onClick = vi.fn();
  await mount(onClick);
  fireEvent.click(within(screen.getByTestId('carousel-slide-0')).getByRole('img'));
  expect(onClick).toHaveBeenCalledTimes(taps);
});

it.each(['carousel-indicator', 'carousel-thumbnail'])('says which %s is selected, and follows the page', async (id) => {
  const selected = (index: number) =>
    pressables.filter((props) => props.testID === `${id}-${index}`).at(-1)?.accessibilityState;
  await mount();
  expect([selected(0), selected(1)]).toEqual([{ selected: true }, { selected: false }]);
  fireEvent.click(screen.getByTestId('carousel-next-button'));
  expect([selected(0), selected(1)]).toEqual([{ selected: false }, { selected: true }]);
});
