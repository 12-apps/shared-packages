import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link.native';

describe('Link appearance="button" wrapLabel (native)', () => {
  it('breaks a long label onto more lines, and only when asked', () => {
    render(
      <>
        <Link to="https://mail.example.com" external appearance="button" fullWidth wrapLabel>Open the inbox</Link>
        <Link to="https://mail.example.com" external appearance="button" fullWidth>Open the website</Link>
      </>,
    );
    const whole = screen.getByText('Open the inbox');
    expect(whole).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(whole).not.toHaveStyle({ textOverflow: 'ellipsis' });
    expect(screen.getByText('Open the website')).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
  });
});
