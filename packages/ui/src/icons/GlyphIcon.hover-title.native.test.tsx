import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it, vi } from 'vitest';

import { GlyphIcon } from './GlyphIcon.native';
import CheckCircle from './glyphs/CheckCircle';

it.each([undefined, true, false])('a device names the glyph and draws no <title>, hoverTitle %s', (hoverTitle) => {
  const warned = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { container } = render(<GlyphIcon glyph={CheckCircle} label="Pago" hoverTitle={hoverTitle} />);
  expect(screen.getByRole('img', { name: 'Pago' })).toBeInTheDocument();
  expect(container.querySelectorAll('title')).toHaveLength(0);
  expect(container.innerHTML.toLowerCase()).not.toContain('hovertitle');
  expect(warned).not.toHaveBeenCalled();
  warned.mockRestore();
});
