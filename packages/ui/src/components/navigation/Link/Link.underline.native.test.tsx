import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link.native';

describe('Link underline (native)', () => {
  it('is underlined only when asked', () => {
    render(
      <>
        <Link to="https://mail.example.com" external underline dataTestId="lined">Open</Link>
        <Link to="https://mail.example.com" external dataTestId="plain">Open</Link>
      </>,
    );
    // react-native-web writes `textDecorationLine` as the `text-decoration` shorthand.
    const line = (id: string) => getComputedStyle(screen.getByTestId(id)).textDecoration;
    expect(line('lined')).toContain('underline');
    expect(line('plain')).toContain('none');
  });
});

describe('Link appearance="button" label (native)', () => {
  it('centres every line', () => {
    render(<Link to="https://mail.example.com" external appearance="button" dataTestId="go">Open</Link>);
    expect(getComputedStyle(screen.getByText('Open')).textAlign).toBe('center');
  });
});
