/** `revealKey` on the web: the scroller moves for a new key, by what `revealBlock` says. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';

let at = { top: 900, bottom: 940 };
const scrollBy = vi.fn();

beforeEach(() => {
  at = { top: 900, bottom: 940 };
  scrollBy.mockReset();
  vi.stubGlobal('scrollBy', scrollBy);
  vi.stubGlobal('innerHeight', 600);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, at.top, 300, at.bottom - at.top));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Box revealKey', () => {
  it('shows a box first drawn with a key, and moves nothing without one', () => {
    const { rerender } = render(<Box>Recusado</Box>);
    expect(scrollBy).not.toHaveBeenCalled();
    rerender(<Box revealKey={1}>Recusado</Box>);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    // 940 - (600 - 12)
    expect(scrollBy).toHaveBeenCalledWith({ top: 352, behavior: 'smooth' });
  });

  it('shows it at mount, once in StrictMode', () => {
    render(<React.StrictMode><Box revealKey="a">Recusado</Box></React.StrictMode>);
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it('moves again for a new key over the same words, not for the same key', () => {
    const { rerender } = render(<Box revealKey={1}>Recusado</Box>);
    rerender(<Box revealKey={1} mb={2}>Recusado</Box>);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    rerender(<Box revealKey={2}>Recusado</Box>);
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });

  it('moves nothing for a box fully in view', () => {
    at = { top: 4, bottom: 40 };
    render(<Box revealKey={1} scrollMarginTop={2}>Recusado</Box>);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('jumps for who asked for less motion, and keeps scrollMarginTop over a box taller than the view', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    at = { top: -300, bottom: 700 };
    render(<Box revealKey={1} scrollMarginTop={2}>Recusado</Box>);
    expect(scrollBy).toHaveBeenCalledWith({ top: -316, behavior: 'auto' });
  });

  it('hands the element to the ref, writes no attribute, and goes with scroll="end"', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { rerender } = render(<Box ref={ref} revealKey={1} dataTestId="box" />);
    expect(ref.current).toBe(screen.getByTestId('box'));
    expect(screen.getByTestId('box').getAttributeNames().map((name) => name.toLowerCase())).not.toContain('revealkey');
    rerender(<Box ref={ref} revealKey={2} scroll="end" dataTestId="box" />);
    expect(ref.current).toBe(screen.getByTestId('box'));
    expect(scrollBy).toHaveBeenCalledTimes(2);
  });
});
