import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import type { ButtonProps } from './Button.types';

/** `shape="pill"` and `borderStyle`, over the variant's own corner and line (FUT-9455). */
describe('Button pill and dashed (web)', () => {
  const theme = createTheme();
  const edgeOf = (props: ButtonProps): [string, string, string] => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Button variant="outline" dataTestId="edge" {...props}>Another</Button>
      </ThemeProvider>,
    );
    const { borderStyle, borderRadius, border } = getComputedStyle(screen.getByTestId('edge'));
    unmount();
    return [borderStyle, borderRadius, border];
  };

  it('draws the theme’s field corner and no dashed line when neither is asked', () => {
    const [style, radius] = edgeOf({});
    expect(radius).not.toBe('62.4375rem');
    expect(style).not.toBe('dashed');
  });

  it.each([
    ['at rest', {}],
    ['disabled', { disabled: true }],
    ['loading', { loading: true }],
    ['in progress', { progress: { fraction: 0.5, label: 'Sending' } }],
    ['on glass', { variant: 'glass' }],
  ] as const)('keeps the ends round and the line dashed %s', (_name, props) => {
    expect(edgeOf({ ...props, shape: 'pill', borderStyle: 'dashed' })).toEqual(['dashed', '62.4375rem', expect.anything()]);
  });

  it.each(
    (['text', 'solid', 'ghost', 'gradient'] as const).flatMap((variant) => (['dashed', 'solid'] as const).map((borderStyle) => [variant, borderStyle] as const)),
  )('draws no line on %s, which has no border, when asked for %s', (variant, borderStyle) => {
    render(<Button variant={variant} borderStyle={borderStyle} dataTestId="edge">Another</Button>);
    expect(getComputedStyle(screen.getByTestId('edge')).borderTopWidth).toBe('0px');
  });

  it('restates the line for hover and the disabled look', () => {
    render(<Button variant="outline" borderStyle="dashed">Another</Button>);
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('').replace(/\s/gu, '');
    expect(css).toMatch(/:hover,\.[\w-]+\.Mui-disabled\{border-style:dashed;\}/u);
  });

  it('keeps both props off the element', () => {
    render(<Button shape="pill" borderStyle="dashed" dataTestId="edge">Another</Button>);
    const names = screen.getByTestId('edge').getAttributeNames().map((name) => name.toLowerCase());
    expect(names).not.toContain('shape');
    expect(names).not.toContain('borderstyle');
  });
});
