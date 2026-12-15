import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';
import { TEXT_NUMERIC_LINE_HEIGHT, textStepOf } from './Text.metrics';

/**
 * The web half of the display props (FUT-7042): a size in px past the scale's
 * 20px top, the line height as a ratio, the two heavy weights, and `truncate`.
 * The native half is `Text.display.native.test.tsx`.
 */
describe('Text (web): display sizes', () => {
  it('draws a px size through rem, at the display line height', () => {
    render(<Text size={88} dataTestId="count">12</Text>);
    expect(screen.getByTestId('count')).toHaveStyle({ fontSize: '5.5rem', lineHeight: String(TEXT_NUMERIC_LINE_HEIGHT) });
  });

  it('keeps a half px size exact', () => {
    render(<Text size={13.5} dataTestId="split">2 Salão · 1 Delivery</Text>);
    expect(screen.getByTestId('split')).toHaveStyle({ fontSize: '0.84375rem' });
  });

  it('takes a line height that replaces the step\'s own, on a scale step too', () => {
    render(
      <>
        <Text size={42} lineHeight={1.05} dataTestId="big">7</Text>
        <Text size="lg" lineHeight={1.25} dataTestId="step">x</Text>
      </>,
    );
    expect(screen.getByTestId('big')).toHaveStyle({ lineHeight: '1.05' });
    expect(screen.getByTestId('step')).toHaveStyle({ fontSize: '1.125rem', lineHeight: '1.25' });
  });

  it('draws extrabold at 800 and black at 900', () => {
    render(
      <>
        <Text weight="extrabold" dataTestId="800">a</Text>
        <Text weight="black" dataTestId="900">b</Text>
        <Text variant="heading" weight="black" dataTestId="h900">c</Text>
      </>,
    );
    expect(screen.getByTestId('800')).toHaveStyle({ fontWeight: '800' });
    expect(screen.getByTestId('900')).toHaveStyle({ fontWeight: '900' });
    expect(screen.getByTestId('h900')).toHaveStyle({ fontWeight: '900' });
  });

  it('cuts a truncated line with an ellipsis on a block of its own', () => {
    render(<Text truncate dataTestId="sub">Quanto falta de cada prato</Text>);
    expect(screen.getByTestId('sub')).toHaveStyle({ display: 'block', overflow: 'hidden' });
    // jsdom computes neither `white-space` nor `text-overflow` from a stylesheet: the rule is read as emotion wrote it.
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    expect(css).toContain('display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;');
  });

  it('leaves the scale steps as they were', () => {
    expect(textStepOf('xl')).toEqual({ fontSize: 20, lineHeight: 1.3 });
    expect(textStepOf(60)).toEqual({ fontSize: 60, lineHeight: TEXT_NUMERIC_LINE_HEIGHT });
    render(<Text dataTestId="md">md</Text>);
    const md = screen.getByTestId('md');
    expect(md).toHaveStyle({ fontSize: '1rem', lineHeight: '1.5', fontWeight: '400' });
    expect(md.style.textOverflow).toBe('');
  });
});
