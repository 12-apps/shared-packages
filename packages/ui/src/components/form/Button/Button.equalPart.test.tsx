import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import type { ButtonProps } from './Button.types';
import { oneLine } from '../../../button-extras';

/** `equalPart` (FUT-9321), web half. */

const draw = (props: Partial<ButtonProps>) =>
  render(
    <ThemeProvider theme={createTheme()}>
      <Button size="sm" dataTestId="act" {...{ children: 'Seg', ...props }} />
    </ThemeProvider>,
  );
const act = () => screen.getByTestId('act');
const PART = { width: '100%', minWidth: '0', paddingLeft: '0', paddingRight: '0' } as const;

describe('Button equalPart (web)', () => {
  it('fills its track, shrinks below its words and has no side room', () => {
    draw({ equalPart: true });
    expect(act()).toHaveStyle(PART);
  });

  it('changes nothing when absent or false', () => {
    const { unmount } = draw({});
    const plain = act().className;
    expect(act()).toHaveStyle({ paddingLeft: '0.75rem', paddingRight: '0.75rem' });
    unmount();
    draw({ equalPart: false });
    expect(act().className).toBe(plain);
  });

  it('keeps the size\'s height', () => {
    draw({ equalPart: true });
    expect(act()).toHaveStyle({ minHeight: '2.5rem' });
  });

  it('wins over paddingX and dense, and its words get no room of their own on one line', () => {
    const { unmount } = draw({ equalPart: true, paddingX: 'px(9)', noWrap: oneLine });
    expect(act()).toHaveStyle(PART);
    expect(getComputedStyle(act()).getPropertyValue('--button-label-room')).toBe('');
    unmount();
    draw({ equalPart: true, dense: true });
    expect(act()).toHaveStyle(PART);
  });

  it('is nothing on a tapSize square or an inline button', () => {
    const { unmount } = draw({ equalPart: true, tapSize: 44 });
    expect(act()).not.toHaveStyle({ width: '100%' });
    unmount();
    draw({ equalPart: true, inline: true });
    expect(act()).not.toHaveStyle({ width: '100%' });
  });

  it('never reaches the element', () => {
    draw({ equalPart: true });
    expect(act().getAttributeNames().map((name) => name.toLowerCase())).not.toContain('equalpart');
  });
});
