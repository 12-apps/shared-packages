import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS, type BoxBaseProps } from './Box.base';

/** `takesNoRoom`: a sticky box pulled up by its own height (FUT-9455). */
describe('Box takesNoRoom (web)', () => {
  const theme = createTheme();
  const draw = (props: BoxBaseProps) =>
    render(
      <ThemeProvider theme={theme}>
        <Box {...props} dataTestId="bar" />
      </ThemeProvider>,
    );
  const marginOf = (props: BoxBaseProps): string => {
    const { unmount } = draw(props);
    const { marginBottom } = getComputedStyle(screen.getByTestId('bar'));
    unmount();
    return marginBottom;
  };
  const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');

  it('pulls a sticky box up by its height, over mb', () => {
    expect(marginOf({ position: 'sticky', height: 57, takesNoRoom: true, mb: 2 })).toBe(`calc(-${theme.typography.pxToRem(57)})`);
    expect(marginOf({ position: 'sticky', height: 'px(40)', takesNoRoom: true })).toBe('calc(-40px)');
  });

  it.each([
    ['no takesNoRoom', { position: 'sticky', height: 57 }],
    ['not sticky', { position: 'relative', height: 57, takesNoRoom: true }],
    ['no height', { position: 'sticky', takesNoRoom: true }],
    ['a height in percent', { position: 'sticky', height: '50%', takesNoRoom: true }],
  ] as const)('leaves the margin alone with %s', (_name, props) => {
    expect(marginOf({ ...props, mb: 2 })).toBe('16px');
  });

  it('turns on in a below entry, and off again, keeping the box’s own margin', () => {
    draw({ position: 'sticky', height: 41, mb: 1, below: [{ from: 'px(360)', takesNoRoom: true }, { from: 'px(900)', takesNoRoom: false }] });
    const css = allCss().replace(/\s/gu, '');
    expect(css).toMatch(/@container\(width>=360px\)\{\.[\w-]+\{margin-bottom:calc\(-1\*2\.5625rem\);\}\}/u);
    expect(css).toMatch(/@container\(width>=900px\)\{\.[\w-]+\{margin-bottom:8px;\}\}/u);
    expect(getComputedStyle(screen.getByTestId('bar')).marginBottom).toBe('8px');
  });

  it('keeps the prop off the element', () => {
    expect(BOX_BASE_KEYS).toContain('takesNoRoom');
    draw({ position: 'sticky', height: 57, takesNoRoom: true });
    expect(screen.getByTestId('bar').getAttributeNames().map((name) => name.toLowerCase())).not.toContain('takesnoroom');
  });
});
