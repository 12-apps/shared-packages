/**
 * `weight="bold"` on the native Chip sets the label `Text` in 700, the weight the web
 * label reads; an unset flag leaves the label's own weight.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from '../Chip.native';

describe('Chip weight (native)', () => {
  it('sets the label in 700 when asked', () => {
    render(<Chip label="Escolha a loja" weight="bold" testID="step" />);
    expect(screen.getByTestId('step-label').style.fontWeight).toBe('700');
  });

  it('leaves the label at its own weight when not asked', () => {
    render(<Chip label="Rótulo" testID="plain" />);
    expect(screen.getByTestId('plain-label').style.fontWeight).not.toBe('700');
  });
});
