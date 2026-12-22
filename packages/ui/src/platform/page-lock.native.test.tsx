import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageLock } from './page-lock.native';

/** THE PAGE UNDER AN OPEN LAYER: in a browser its document stands still, and gets everything back. */
const { body, documentElement: html } = document;

function Layer({ open = true }: { open?: boolean }): null {
  usePageLock(open);
  return null;
}

/** A window this much wider than the page in it: the room of a scrollbar. */
function scrollbarOf(width: number): void {
  vi.spyOn(html, 'clientWidth', 'get').mockReturnValue(1000 - width);
}

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1000);
  // What a browser computes when nobody sets it; jsdom answers an empty string.
  html.style.overflowY = 'visible';
  scrollbarOf(0);
});

afterEach(() => {
  html.removeAttribute('style');
  body.removeAttribute('style');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('usePageLock (native, in a browser)', () => {
  it('holds the body while open, and gives it back what it had', () => {
    body.style.overflowX = 'clip';
    const { rerender } = render(<Layer open={false} />);
    expect(body.style.overflowY).not.toBe('hidden');
    rerender(<Layer />);
    expect(body.style.overflowY).toBe('hidden');
    expect(html.style.overflowY).toBe('visible');
    rerender(<Layer open={false} />);
    expect(body.style.overflowX).toBe('clip');
    expect(body.style.overflowY).toBe('');
  });

  it('holds the html when that is what scrolls the window', () => {
    html.style.overflowY = 'scroll';
    const { unmount } = render(<Layer />);
    expect(html.style.overflowY).toBe('hidden');
    expect(body.style.overflowY).toBe('');
    unmount();
    expect(html.style.overflowY).toBe('scroll');
  });

  it("keeps the scrollbar's room, on top of the padding the body has", () => {
    body.style.paddingRight = '8px';
    scrollbarOf(15);
    const { unmount } = render(<Layer />);
    expect(body.style.paddingRight).toBe('23px');
    unmount();
    expect(body.style.paddingRight).toBe('8px');
  });

  it('gives the page back with the last of two layers, whichever closes first', () => {
    const first = render(<Layer />);
    const second = render(<Layer />);
    first.unmount();
    expect(body.style.overflowY).toBe('hidden');
    second.unmount();
    expect(body.style.overflowY).toBe('');
  });

  it('does nothing on a device', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<Layer />);
    expect(body.style.overflowY).toBe('');
  });
});
