// @vitest-environment jsdom
/** A `style` padding that is a number below zero, or no number, is as if unset, as a browser discards it (FUT-8639). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { scrollInsets, splitStylePadding } from './box-padding.native';

const P = { paddingTop: 16, paddingRight: 16, paddingBottom: 16, paddingLeft: 16 };
const BAD: Array<[string, number]> = [['-4', -4], ['NaN', Number.NaN], ['Infinity', Infinity], ['-Infinity', -Infinity]];
const KEYS = ['padding', 'paddingHorizontal', 'paddingLeft', 'paddingStart', 'paddingInline', 'paddingInlineStart', 'paddingTop'] as const;
const cases = BAD.flatMap(([name, value]) => KEYS.map((key) => [`${key} ${name}`, { [key]: value }] as const));
const content = () => getComputedStyle(screen.getByTestId('k-viewport').firstElementChild as HTMLElement);
const sides = () => [content().paddingTop, content().paddingRight, content().paddingBottom, content().paddingLeft];
const drawn = (style: React.ComponentProps<typeof Box>['style']) => render(<Box dataTestId="k" scroll p={2} style={style}><i /></Box>);

describe('splitStylePadding', () => {
  it.each(cases)('leaves out %s', (_name, style) => {
    expect(splitStylePadding(style)).toEqual({ around: {}, padding: {}, atBorder: true });
  });

  it('keeps -0, a zero the web draws', () => {
    expect(splitStylePadding({ paddingLeft: -0 }).padding).toEqual({ paddingLeft: -0 });
  });
});

describe('scrollInsets', () => {
  it.each(cases)('counts the p padding under %s', (_name, style) => {
    expect(scrollInsets({ box: {}, content: P }, style)).toEqual(P);
  });
});

describe('Box (native): a scroller with p and a style padding the web discards', () => {
  it.each([...cases, ["paddingLeft '-4px'", { paddingLeft: '-4px' as `${number}%` }] as const])('draws p under %s', (_name, style) => {
    drawn(style);
    expect(sides()).toEqual(['16px', '16px', '16px', '16px']);
  });

  it('lets -0 take p away, as the web does', () => {
    drawn({ paddingLeft: -0 });
    expect(sides()).toEqual(['16px', '16px', '16px', '0px']);
  });
});
