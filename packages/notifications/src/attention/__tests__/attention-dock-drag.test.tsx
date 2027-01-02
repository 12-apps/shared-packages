// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AttentionCollapseButton, AttentionDock } from '../react';

/** The dock's drag as its host hears it: a screen of 400x800, the dock's box 64x64 at 320, 700. */
const LEFT = 320;
const TOP = 700;
const MIDDLE = [LEFT + 32, TOP + 32] as const;

beforeEach(() => {
  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 800);
  const box = { left: LEFT, top: TOP, x: LEFT, y: TOP, width: 64, height: 64, right: LEFT + 64, bottom: TOP + 64 };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...box, toJSON: () => box });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** jsdom has no PointerEvent: a mouse event under its name carries the same place. */
function point(element: Element, type: string, [clientX, clientY]: readonly [number, number]): void {
  fireEvent(element, new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }));
}

function setup() {
  const onMove = vi.fn();
  const onCollapse = vi.fn();
  render(
    <AttentionDock position={null} onMove={onMove}>
      <AttentionCollapseButton label="Fold" onCollapse={onCollapse} />
      <a href="#waiting" data-testid="link">
        <img alt="" data-testid="image" src="data:," />
      </a>
    </AttentionDock>,
  );
  const dock = screen.getByTestId('attention-dock');
  return { onMove, onCollapse, dock, link: screen.getByTestId('link'), fold: screen.getByTestId('attention-collapse') };
}

describe('the dock under a hand', () => {
  it('stays 8px inside the screen, and is remembered by its side and its share of the height', () => {
    const { onMove, dock, link } = setup();
    point(link, 'pointerdown', MIDDLE);
    point(link, 'pointermove', [-500, -500]);
    expect(getComputedStyle(dock)).toMatchObject({ left: '8px', top: '8px' });
    point(dock, 'pointerup', [-500, -500]);
    expect(onMove.mock.calls[0]?.[0]).toEqual({ side: 'left', y: 0 });

    point(link, 'pointerdown', MIDDLE);
    point(link, 'pointermove', [900, MIDDLE[1] - 332]);
    expect(getComputedStyle(dock)).toMatchObject({ left: '328px', top: '368px' });
    point(dock, 'pointerup', [900, MIDDLE[1] - 332]);
    expect(onMove.mock.calls[1]?.[0]).toEqual({ side: 'right', y: 0.5 });
  });

  it('hears the tap on the "−" right after a flick that sent no click', () => {
    const { onMove, onCollapse, dock, link, fold } = setup();
    point(link, 'pointerdown', MIDDLE);
    point(link, 'pointermove', [60, 330]);
    point(dock, 'pointerup', [60, 330]);
    expect(onMove).toHaveBeenCalledTimes(1);
    point(fold, 'pointerdown', MIDDLE);
    point(fold, 'pointerup', MIDDLE);
    fireEvent.click(fold, { detail: 1 });
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });

  it('is not dragged by the "−": a press there that travels moves nothing', () => {
    const { onMove, dock, fold } = setup();
    point(fold, 'pointerdown', MIDDLE);
    point(fold, 'pointermove', [60, 330]);
    point(dock, 'pointerup', [60, 330]);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('keeps a drag that starts on a link or an image from the browser, which would end it', () => {
    const { link } = setup();
    const image = screen.getByTestId('image');
    point(image, 'pointerdown', MIDDLE);
    const own = createEvent.dragStart(image);
    fireEvent(image, own);
    expect(own.defaultPrevented).toBe(true);
    point(image, 'pointerup', MIDDLE);

    // With no press on the dock the browser's own drag is left alone.
    const other = createEvent.dragStart(link);
    fireEvent(link, other);
    expect(other.defaultPrevented).toBe(false);
  });
});
