/** `revealKey` on the web: each new key asks the browser to bring the box into view. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockReset();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
});
afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

describe('Box revealKey', () => {
  it('shows a box that gets a key, by only as much as it needs, and moves nothing without one', () => {
    const { rerender } = render(<Box dataTestId="box">Recusado</Box>);
    expect(scrollIntoView).not.toHaveBeenCalled();
    rerender(<Box dataTestId="box" revealKey={1}>Recusado</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByTestId('box'));
  });

  it('shows it at mount', () => {
    render(<Box revealKey="a">Recusado</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('moves again for a new key over the same words, not for the same key', () => {
    const { rerender } = render(<Box revealKey={1}>Recusado</Box>);
    rerender(<Box revealKey={1} mb={2}>Recusado</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    rerender(<Box revealKey={2}>Recusado</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    rerender(<Box>Recusado</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('draws where the DOM has no such method', () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    render(<Box revealKey={1} dataTestId="box">Recusado</Box>);
    expect(screen.getByTestId('box').textContent).toBe('Recusado');
  });

  it('hands the element to the ref, writes no attribute, and goes with scroll="end"', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { rerender } = render(<Box ref={ref} revealKey={1} dataTestId="box" />);
    expect(ref.current).toBe(screen.getByTestId('box'));
    expect(screen.getByTestId('box').getAttributeNames().map((name) => name.toLowerCase())).not.toContain('revealkey');
    rerender(<Box ref={ref} revealKey={2} scroll="end" dataTestId="box" />);
    expect(ref.current).toBe(screen.getByTestId('box'));
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });
});
