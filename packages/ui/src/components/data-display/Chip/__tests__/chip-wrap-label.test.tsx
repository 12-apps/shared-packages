/** `wrapLabel`: a long label takes more lines and the pill grows. The native half is `chip-wrap-label.native.test.tsx`. */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { themeAt } from './chip-outlined-ink.cases';
import { Chip } from '../Chip';
import type { ChipProps } from '../Chip.types';
import { UiProvider } from '../../../../provider/UiProvider';

const LABEL = 'Ativo — DNS ainda não aponta para cá';

// jsdom cascades by source order, not specificity: the pill's label rule is read as emotion wrote it.
const css = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
const WRAPPED = /\.css-[\w-]+-MuiChip-root \.MuiChip-label\{white-space:normal;overflow-wrap:anywhere;/u;

const draw = (props: Partial<ChipProps>) => {
  render(<ThemeProvider theme={createTheme()}><Chip label={LABEL} dataTestId="chip" {...props} /></ThemeProvider>);
  const label = screen.getByTestId('chip-label').parentElement as HTMLElement;
  return { pill: getComputedStyle(screen.getByTestId('chip')), label: getComputedStyle(label) };
};

describe('Chip wrapLabel', () => {
  it.each([['sm', '1.5rem'], ['md', '2rem']] as const)('grows from its own height up: %s', (size, minHeight) => {
    const { pill, label } = draw({ wrapLabel: true, size });
    expect([pill.height, pill.minHeight, pill.maxWidth]).toEqual(['auto', minHeight, '100%']);
    expect(css()).toMatch(WRAPPED);
    expect([label.overflowWrap, label.paddingTop, label.paddingBottom]).toEqual(['anywhere', '0.125rem', '0.125rem']);
  });

  it('keeps an inline pill\'s corners clear of its lines, and round without it', () => {
    expect(draw({ wrapLabel: true, inline: true }).pill.borderRadius).toBe('1rem');
    cleanup();
    expect(draw({ inline: true }).pill.borderRadius).toBe('62.4375rem');
  });

  it('holds an inline pill to its label', () => {
    const { pill } = draw({ wrapLabel: true, inline: true });
    expect([pill.height, pill.minHeight]).toEqual(['auto', '']);
  });

  it('gives way to the tap floor below sm', () => {
    draw({ wrapLabel: true, tapFloor: true, onClick: () => undefined });
    const own = css().lastIndexOf('min-height:2rem');
    expect(own).toBeGreaterThan(-1);
    expect(css().lastIndexOf('min-height:2.5rem')).toBeGreaterThan(own);
  });

  it.each([
    [{ variant: 'filled' }],
    [{ variant: 'soft' }],
    [{ variant: 'outlined' }],
    [{ variant: 'outlined', selected: true }],
    [{ variant: 'outlined', dashed: true }],
  ] as const)('grows in the house theme and keeps the paint of its look: %o', (look) => {
    const paint = ({ color, backgroundColor, borderColor, borderStyle }: CSSStyleDeclaration) => ({ color, backgroundColor, borderColor, borderStyle });
    const house = (props: Partial<ChipProps>) => {
      const { unmount } = render(<UiProvider theme={themeAt('light', [4.5, 3])}><Chip label={LABEL} color="success" dataTestId="chip" {...look} {...props} /></UiProvider>);
      const pill = getComputedStyle(screen.getByTestId('chip'));
      const seen = { paint: paint(pill), box: [pill.height, pill.minHeight, pill.maxWidth] };
      unmount();
      return seen;
    };
    const [plain, wrapped] = [house({}), house({ wrapLabel: true })];
    expect(wrapped.box).toEqual(['auto', '2rem', '100%']);
    expect(css()).toMatch(WRAPPED);
    expect(plain.box).toEqual(['2rem', '', '100%']);
    expect(wrapped.paint).toEqual(plain.paint);
    expect(wrapped.paint.color).not.toBe('');
  });

  it('leaves a chip without it on one line', () => {
    const { pill, label } = draw({});
    expect([pill.height, pill.minHeight, label.whiteSpace, label.textOverflow]).toEqual(['32px', '', 'nowrap', 'ellipsis']);
  });
});
