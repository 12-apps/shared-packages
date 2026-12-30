import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { InlineText } from './index';
import { Text } from '../Text';

/** jsdom hands back the keyword `inherit` as it is written: the browser puts the value around in its place. */
const drawn = (text: React.ReactElement): CSSStyleDeclaration => {
  render(<a href="/signup">{text}</a>);
  return window.getComputedStyle(screen.getByTestId('text'));
};

describe('InlineText (web)', () => {
  it('takes the size, colour, line height and font around it, under the weight it is given', () => {
    const style = drawn(<InlineText weight="semibold" dataTestId="text">Sign up</InlineText>);
    expect([style.color, style.fontSize, style.lineHeight, style.fontFamily]).toEqual(Array(4).fill('inherit'));
    expect(style.fontWeight).toBe('600');
  });

  it('takes the letter spacing around it, which a paragraph of its own would set', () => {
    expect(drawn(<InlineText dataTestId="text">Sign up</InlineText>).letterSpacing).toBe('inherit');
  });

  it('lets a colour that changes around it land with it', () => {
    expect(drawn(<InlineText dataTestId="text">Sign up</InlineText>).transition).toBe('none');
  });

  it('keeps the size, its line height and the colour it is given', () => {
    const style = drawn(<InlineText size="sm" color="danger" dataTestId="text">Sign up</InlineText>);
    render(<Text size="sm" color="danger" dataTestId="plain">Sign up</Text>);
    const own = window.getComputedStyle(screen.getByTestId('plain'));
    expect([style.fontSize, style.color, style.lineHeight]).toEqual([own.fontSize, own.color, own.lineHeight]);
    expect(style.fontWeight).toBe('inherit');
  });
});
