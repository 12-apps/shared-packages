import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link.native';

describe('Link appearance="button" fullWidth (native)', () => {
  it('fills the room across its container, and only when asked', () => {
    render(
      <>
        <Link to="https://mail.example.com" external appearance="button" fullWidth dataTestId="wide">Open</Link>
        <Link to="https://mail.example.com" external appearance="button" dataTestId="own">Open</Link>
      </>,
    );
    const wide = screen.getByTestId('wide');
    expect(wide).toHaveStyle({ alignSelf: 'stretch' });
    expect(screen.getByTestId('own')).not.toHaveStyle({ alignSelf: 'stretch' });
  });
});
