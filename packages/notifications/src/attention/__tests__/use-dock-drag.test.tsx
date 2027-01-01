// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { EDGE_GAP_PX } from '../react/dock-geometry';
import { useDockDrag } from '../react/use-dock-drag';

afterEach(cleanup);

it('keeps what is dragged inside the screen, while it moves and where it is let go', () => {
  const onMove = vi.fn();
  function Dragged() {
    const { live, handlers } = useDockDrag(onMove);
    return <div data-testid="dragged" data-left={live?.left} data-top={live?.top} {...handlers} />;
  }
  render(<Dragged />);
  const dragged = screen.getByTestId('dragged');
  // jsdom has no PointerEvent: a mouse event under its name carries the same place.
  const point = (type: string, at: number): void => {
    fireEvent(dragged, new MouseEvent(type, { bubbles: true, clientX: at, clientY: at }));
  };
  point('pointerdown', 10);
  point('pointermove', -500);
  const edge = EDGE_GAP_PX / 2;
  expect(dragged.dataset).toMatchObject({ left: `${edge}`, top: `${edge}` });
  point('pointerup', -500);
  expect(onMove).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ left: edge, top: edge }));
});
