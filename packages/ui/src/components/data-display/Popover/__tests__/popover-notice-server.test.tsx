// @vitest-environment node
/** The non-modal notice on a server, where there is no `document` to read. */
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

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
});
