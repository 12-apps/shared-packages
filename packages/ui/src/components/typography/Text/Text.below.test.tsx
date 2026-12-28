import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';

/**
 * The web half of `below` (FUT-9156): one container query that writes the
 * smaller size. The native half is `Text.below.native.test.tsx`.
 */
/** Every CSS rule emotion wrote: jsdom computes no container query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules written for this element's own classes, each with the at-rule around it. */
const rulesOf = (element: HTMLElement): string =>
  [...element.classList]
    .flatMap((name) => allCss().match(new RegExp(`(@(?:media|container)[^{]+\\{)?\\.${name}(?::[\\w-]+)?\\{[^}]*\\}\\}?`, 'gu')) ?? [])
    .join('\n');
const text = () => screen.getByTestId('label');

describe('Text (web): below', () => {
  it('writes the size under the named container\'s width', () => {
    render(<Text below={{ width: 148, container: 'mesa-card', size: 12 }} dataTestId="label">Fechar conta</Text>);
    expect(rulesOf(text())).toMatch(/@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+\{font-size:0\.75rem;line-height:1\.2;\}\}/u);
    // Outside the query the text keeps its own size.
    expect(text()).toHaveStyle({ fontSize: '1rem' });
  });

  it('nearest container when unnamed', () => {
    render(<Text size="lg" below={{ width: 200, size: 'xs' }} dataTestId="label">Fechar conta</Text>);
    expect(rulesOf(text())).toMatch(/@container \(width < 12\.5rem\)\{\.[\w-]+\{font-size:0\.75rem;line-height:1\.2;\}\}/u);
    expect(text()).toHaveStyle({ fontSize: '1.125rem' });
  });

  it('keeps a line height the caller wrote, under the width too', () => {
    render(<Text lineHeight={1} below={{ width: 148, size: 12 }} dataTestId="label">Fechar conta</Text>);
    expect(rulesOf(text())).toMatch(/@container \(width < 9\.25rem\)\{\.[\w-]+\{font-size:0\.75rem;line-height:1;\}\}/u);
  });

  it('no rule when unset', () => {
    render(<Text dataTestId="label">Fechar conta</Text>);
    expect(rulesOf(text())).not.toContain('@container');
    expect(text()).not.toHaveAttribute('below');
  });
});
