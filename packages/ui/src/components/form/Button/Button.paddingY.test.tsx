import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import type { ButtonProps } from './Button.types';

/** `paddingY` (FUT-7355), web half. */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Button paddingY="px(6)" />
      <Button paddingY={6} />
      {/* @ts-expect-error a length is a number or `px(N)`, never CSS */}
      <Button paddingY="6px" />
    </>
  );
}

/** A type scale twice the design's, so a design length and a literal one cannot read the same. */
const DOUBLE = createTheme({ typography: { fontSize: 28 } });
const draw = (props: Partial<ButtonProps>, theme = createTheme()) =>
  render(
    <ThemeProvider theme={theme}>
      <Button size="sm" dataTestId="act" {...{ children: 'Relatar', ...props }} />
    </ThemeProvider>,
  );
const act = () => screen.getByTestId('act');
const ICON = { icon: <i />, children: undefined, 'aria-label': 'Remover' } as const;

describe('Button paddingY (web)', () => {
  it('writes px(N) as that very px and a plain number through the type scale, the sides left alone', () => {
    const { unmount } = draw({ paddingY: 'px(6)' }, DOUBLE);
    expect(act()).toHaveStyle({ paddingTop: '6px', paddingBottom: '6px', paddingLeft: '1.5rem', paddingRight: '1.5rem' });
    unmount();
    draw({ paddingY: 6 }, DOUBLE);
    expect(act()).toHaveStyle({ paddingTop: '0.75rem', paddingBottom: '0.75rem' });
  });

  it('keeps the size\'s height as the floor', () => {
    draw({ paddingY: 'px(6)' });
    expect(act()).toHaveStyle({ minHeight: '2.5rem' });
  });

  it('stands beside paddingX, beside dense and on an icon-only button', () => {
    const { unmount } = draw({ paddingY: 'px(6)', paddingX: 'px(8)' });
    expect(act()).toHaveStyle({ paddingTop: '6px', paddingLeft: '8px' });
    unmount();
    const dense = draw({ paddingY: 'px(6)', dense: true });
    expect(act()).toHaveStyle({ paddingTop: '6px', paddingBottom: '6px', paddingLeft: '0.5rem', paddingRight: '0.5rem' });
    dense.unmount();
    draw({ ...ICON, paddingY: 'px(5)' });
    expect(act()).toHaveStyle({ paddingTop: '5px', paddingBottom: '5px', paddingLeft: '0px' });
  });

  it('is nothing on a tapSize square or an inline button', () => {
    const { unmount } = draw({ paddingY: 'px(6)', tapSize: 44 });
    expect(act()).toHaveStyle({ paddingTop: '0px', paddingBottom: '0px' });
    unmount();
    draw({ paddingY: 'px(6)', inline: true });
    expect(act()).toHaveStyle({ paddingTop: '0px', paddingBottom: '0px' });
  });

  it('never reaches the element', () => {
    draw({ paddingY: 'px(6)' });
    expect(act().getAttributeNames().filter((name) => /padding/iu.test(name))).toEqual([]);
  });
});
