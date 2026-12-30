import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Link } from './Link';

describe('Link appearance="button" wrapLabel (web)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is exactly the link it was, since the web label already wraps, and never reaches the DOM', () => {
    // React drops an unknown boolean from the markup, but it warns about it.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(<Link to="/settings" appearance="button" fullWidth>Open the settings</Link>);
    const before = screen.getByTestId('link').outerHTML;
    rerender(<Link to="/settings" appearance="button" fullWidth wrapLabel>Open the settings</Link>);
    expect(screen.getByTestId('link').outerHTML).toBe(before);
    expect(screen.getByTestId('link')).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(consoleError).not.toHaveBeenCalled();
  });
});
