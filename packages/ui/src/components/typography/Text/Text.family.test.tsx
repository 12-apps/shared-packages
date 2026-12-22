import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';

const VARIANTS = ['body', 'heading', 'caption', 'overline', 'figure', 'code'] as const;

/** Every CSS rule emotion wrote for this element's own classes. */
const rulesOf = (element: HTMLElement): string => {
  const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return Array.from(element.classList, (name) => css.match(new RegExp(`\\.${name}\\{[^}]*\\}`, 'u'))?.[0] ?? '').join('');
};

/** The declarations an element ends with, the last of each property winning. */
const drawn = (id: string): Record<string, string> => {
  const body = rulesOf(screen.getByTestId(id)).replace(/\.[\w-]+\{/gu, '').replace(/\}/gu, '');
  return Object.fromEntries(body.split(';').filter(Boolean).map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]));
};

/** The web half of `family="mono"` (FUT-7069); the native half is `Text.family.native.test.tsx`. */
describe('Text (web): family', () => {
  it.each(VARIANTS)('replaces only the font family of `%s`', (variant) => {
    render(
      <>
        <Text variant={variant} dataTestId="plain">7K4P9Q</Text>
        <Text variant={variant} family="mono" dataTestId="mono">7K4P9Q</Text>
      </>,
    );
    const plain = drawn('plain');
    expect(plain['font-size']).toBeDefined();
    expect(plain['font-family']).not.toBe('monospace');
    expect(drawn('mono')).toEqual({ ...plain, 'font-family': 'monospace' });
  });

  it('keeps the figure and the tracking it is combined with', () => {
    render(<Text variant="figure" family="mono" tracking={0.12} tabularNums dataTestId="code">7K4P9Q</Text>);
    expect(screen.getByTestId('code')).toHaveStyle({ fontFamily: 'monospace', fontSize: '1.75rem', fontWeight: '700', lineHeight: '1.1', letterSpacing: '0.12em' });
    expect(drawn('code')['font-variant-numeric']).toBe('tabular-nums');
  });

  it('never reaches the DOM as an attribute', () => {
    render(<Text family="mono" dataTestId="code">7K4P9Q</Text>);
    expect(screen.getByTestId('code').getAttributeNames().sort()).toEqual(['class', 'data-page-ink', 'data-testid']);
  });
});
