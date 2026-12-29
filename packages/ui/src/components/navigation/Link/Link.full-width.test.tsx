import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link';

describe('Link appearance="button" fullWidth (web)', () => {
  it('fills the room across its container, still an anchor, and only when asked', () => {
    render(
      <>
        <Link to="https://mail.example.com" external appearance="button" fullWidth dataTestId="wide">Open</Link>
        <Link to="https://mail.example.com" external appearance="button" dataTestId="own">Open</Link>
      </>,
    );
    const wide = screen.getByTestId('wide');
    expect(wide.tagName).toBe('A');
    expect(wide).toHaveStyle({ width: '100%' });
    expect(screen.getByTestId('own')).not.toHaveStyle({ width: '100%' });
  });
});
