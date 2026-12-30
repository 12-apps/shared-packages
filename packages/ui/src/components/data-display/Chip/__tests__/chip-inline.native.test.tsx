/**
 * `inline`, `labelSize` and `weight="extrabold"` on the native Chip (FUT-7083):
 * the same numbers the web pill draws, the raise as a shift up.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from '../Chip.native';

describe('Chip inline (native)', () => {
  it('draws an outlined inline pill with a 2px ring in the label ink, its gap, raise and padding', () => {
    render(<Chip label="Cancelado" variant="outlined" color="danger" inline labelSize={22} weight="extrabold" testID="cancelled" />);
    const { style } = screen.getByTestId('cancelled');
    expect([style.borderTopWidth, style.marginLeft, style.transform, style.paddingLeft, style.paddingRight]).toEqual([
      '2px', '10px', 'translateY(-4px)', '12px', '12px',
    ]);
    const label = screen.getByTestId('cancelled-label').style;
    expect([label.fontSize, label.fontWeight, label.paddingLeft]).toEqual(['22px', '800', '0px']);
    expect(style.borderTopColor).toBe(label.color);
  });

  it('leaves a chip in a row as it was', () => {
    render(<Chip label="Rótulo" variant="outlined" testID="plain" />);
    const { style } = screen.getByTestId('plain');
    expect([style.borderTopWidth, style.height, style.transform]).toEqual(['1px', '32px', '']);
  });
});
