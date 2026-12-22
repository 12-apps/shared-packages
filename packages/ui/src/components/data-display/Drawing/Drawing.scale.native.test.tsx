import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Drawing } from './Drawing.native';

describe('Drawing (native) with a root sized by width and height alone', () => {
  it('scales it into the box, as the web image does', () => {
    render(<Drawing svg='<svg width="50" height="40"><rect width="50" height="40"/></svg>' width={200} height={120} />);
    const svg = screen.getByTestId('drawing').querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 50 40');
    expect(svg).toHaveAttribute('width', '200');
    expect(svg).toHaveAttribute('height', '120');
  });
});
