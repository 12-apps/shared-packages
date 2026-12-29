import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link';

describe('Link data-* (web)', () => {
  it.each(['text', 'button'] as const)('marks the anchor of a %s link, and keeps the test id it resolved', (appearance) => {
    render(
      <Link to="https://mail.example.com" external appearance={appearance} dataTestId="mail" data-provider="Titan">Open</Link>,
    );
    const link = screen.getByTestId('mail');
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('data-provider', 'Titan');
    expect(link).not.toHaveAttribute('dataTestId');
  });
});
