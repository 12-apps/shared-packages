import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { textStyle, Text } from './Text.native';
import { TEXT_SIZES } from './Text.metrics';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const base = {
  variant: 'body',
  color: 'neutral',
  size: 'md',
  weight: 'normal',
  italic: false,
  underline: false,
  strikethrough: false,
} as const;

/** FUT-6991: the same three props on native, where em and nowrap have no unit or style. */
describe('Text noWrap, tabularNums and tracking (native)', () => {
  it('multiplies tracking out against the size the variant drew', () => {
    expect(textStyle(theme, { ...base, size: 'xl', tracking: 0.08 }).letterSpacing).toBeCloseTo(0.08 * TEXT_SIZES.xl.fontSize);
    // A caption shrinks at the default size; tracking follows the drawn size, not the step.
    const caption = textStyle(theme, { ...base, variant: 'caption', tracking: 0.1 });
    expect(caption.letterSpacing).toBeCloseTo(0.1 * (caption.fontSize ?? 0));
  });

  it("leaves the variant's own tracking when unset", () => {
    expect(textStyle(theme, { ...base, variant: 'heading' }).letterSpacing).toBe(
      textStyle(theme, { ...base, variant: 'heading', tabularNums: false }).letterSpacing,
    );
    expect(textStyle(theme, base).letterSpacing).toBeUndefined();
  });

  it('asks for tabular digits through fontVariant', () => {
    expect(textStyle(theme, { ...base, tabularNums: true }).fontVariant).toEqual(['tabular-nums']);
    expect(textStyle(theme, base).fontVariant).toBeUndefined();
  });

  it('draws a noWrap text on one line', () => {
    render(
      <>
        <Text noWrap tabularNums tracking={0.06} dataTestId="code">
          483 920
        </Text>
        <Text dataTestId="plain">plain</Text>
      </>,
    );
    // react-native-web draws `numberOfLines={1}` as a single clipped line.
    expect(screen.getByTestId('code')).toHaveStyle({ whiteSpace: 'nowrap', fontVariant: 'tabular-nums', letterSpacing: '0.96px' });
    expect(screen.getByTestId('plain')).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });
});
