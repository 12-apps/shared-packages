// @vitest-environment node
/** The non-modal notice on a server, where there is no `document` to read. */
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { Popover, type PopoverProps } from '../index';

const html = (props: Partial<PopoverProps>) => renderToString(<Popover nonModal open {...props}>Aviso</Popover>);

describe('Popover nonModal on a server', () => {
  // A portal has no place on a server: only `disablePortal` writes the notice there.
  it.each([
    ['open', {}, false],
    ['open and kept mounted', { keepMounted: true }, false],
    ['open in its place', { disablePortal: true }, true],
    ['closed and kept mounted', { open: false, keepMounted: true }, false],
  ])('renders at a position: %s', (_name, props, written) => {
    expect(typeof document).toBe('undefined');
    const drawn = html({ anchorReference: 'anchorPosition', anchorPosition: { top: 200, left: 60 }, ...props });
    expect(drawn.includes('Aviso')).toBe(written);
  });

  it('renders with an anchor that is not mounted yet', () => {
    expect(html({ anchorEl: null, disablePortal: true })).toContain('Aviso');
  });

  const point = { nodeType: 1 as const, getBoundingClientRect: () => ({}) as DOMRect };
  it.each([
    ['an object', point],
    ['a function that gives one', () => point],
    ['a function that gives nothing yet', () => null],
    ['a function whose ref was never set', () => undefined as unknown as null],
  ])('renders with an anchor that is not an element: %s', (_name, anchorEl) => {
    expect(typeof document).toBe('undefined');
    expect(html({ anchorEl })).not.toContain('Aviso');
    expect(html({ anchorEl, keepMounted: true })).not.toContain('Aviso');
    expect(html({ anchorEl, disablePortal: true })).toContain('Aviso');
  });

  it('does not call a function that looks for its anchor in the page', () => {
    const anchorEl = vi.fn(() => document.body);
    expect(html({ anchorEl })).not.toContain('Aviso');
    expect(html({ anchorEl, keepMounted: true })).not.toContain('Aviso');
    expect(anchorEl).not.toHaveBeenCalled();
  });

  it.each([true, false])('writes the notice in its place without asking such a function, kept mounted: %s', (keepMounted) => {
    const anchorEl = vi.fn(() => document.body);
    expect(html({ anchorEl, disablePortal: true, keepMounted })).toContain('Aviso');
    expect(html({ anchorEl, disablePortal: true, keepMounted: true, open: false })).toContain('Aviso');
    expect(anchorEl).not.toHaveBeenCalled();
  });
});
