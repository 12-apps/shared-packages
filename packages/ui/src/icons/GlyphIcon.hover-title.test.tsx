import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { GlyphIcon } from './GlyphIcon';
import CheckCircle from './glyphs/CheckCircle';
import { Icon } from './Icon';

describe('hoverTitle (web)', () => {
  it('writes the name as aria-label and keeps the <title> by default', () => {
    render(<GlyphIcon glyph={CheckCircle} label="Pago" />);
    const icon = screen.getByRole('img', { name: 'Pago' });
    expect(icon).toHaveAttribute('aria-label', 'Pago');
    expect(icon.querySelector('title')).toHaveTextContent('Pago');
  });

  it.each([
    ['GlyphIcon', <GlyphIcon key="g" glyph={CheckCircle} label="Pago" hoverTitle={false} />],
    ['Icon', <Icon key="i" name="Close" label="Pago" hoverTitle={false} />],
  ])('false leaves the <title> out of %s, which keeps its name', (_component, icon) => {
    const { container } = render(icon);
    expect(screen.getByRole('img', { name: 'Pago' })).toBeInTheDocument();
    expect(container.querySelectorAll('title')).toHaveLength(0);
  });

  it.each([true, false])('a glyph with no label is hidden and unnamed, hoverTitle %s', (hoverTitle) => {
    render(<GlyphIcon glyph={CheckCircle} hoverTitle={hoverTitle} dataTestId="glyph" />);
    const icon = screen.getByTestId('glyph');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).not.toHaveAttribute('aria-label');
    expect(icon).not.toHaveAttribute('role');
    expect(icon.querySelectorAll('title')).toHaveLength(0);
  });
});
