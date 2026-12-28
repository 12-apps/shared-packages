import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { oneLine } from '../../../button-extras';
import { Button } from './Button';
import type { ButtonProps } from './Button.types';

/** `labelSize`, `paddingX`, and `px(N)` on the two height props (FUT-7261), web half. */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Button labelSize={13} paddingX="px(8)" minTapHeight="px(40)" tapSize="px(40)" />
      <Button labelSize="xs" paddingX={8} minTapHeight={40} tapSize={40} />
      {/* @ts-expect-error a label is type: it follows the reader's text size */}
      <Button labelSize="px(13)" />
      {/* @ts-expect-error a length is a number or `px(N)`, never CSS */}
      <Button paddingX="8px" />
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
const room = () => getComputedStyle(act()).getPropertyValue('--button-label-room');
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** What emotion wrote inside the container queries of the button's own classes. */
const belowCss = (): string =>
  [...act().classList].flatMap((name) => allCss().match(new RegExp(`@container[^{]+\\{(?:\\.${name}[^{}]*\\{[^}]*\\})+\\}`, 'gu')) ?? []).join('\n');
const ICON = { icon: <i />, children: undefined, 'aria-label': 'Remover' } as const;

describe('Button labelSize (web)', () => {
  it('draws the label at a design size or a step, through the type scale', () => {
    const { unmount } = draw({ labelSize: 13 });
    expect(act()).toHaveStyle({ fontSize: '0.8125rem', minHeight: '2.5rem', paddingLeft: '0.75rem' });
    unmount();
    draw({ labelSize: 'xs' }, DOUBLE);
    expect(act()).toHaveStyle({ fontSize: '1.5rem' });
  });

  it('is nothing on an inline button, whose label is the type of its sentence', () => {
    const { unmount } = draw({ inline: true });
    const { fontSize } = getComputedStyle(act());
    unmount();
    draw({ inline: true, labelSize: 24 });
    expect(getComputedStyle(act()).fontSize).toBe(fontSize);
    expect(fontSize).not.toBe('1.5rem');
  });

  it('gives way to the size under below, which is written after it', () => {
    draw({ labelSize: 13, below: { width: 148, labelSize: 12 } });
    expect(act()).toHaveStyle({ fontSize: '0.8125rem' });
    expect(belowCss()).toContain('font-size:0.75rem;');
  });
});

describe('Button paddingX (web)', () => {
  it('writes px(N) as that very px and a plain number through the type scale', () => {
    const { unmount } = draw({ paddingX: 'px(8)' }, DOUBLE);
    expect(act()).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px', paddingTop: '0px' });
    unmount();
    draw({ paddingX: 8 }, DOUBLE);
    expect(act()).toHaveStyle({ paddingLeft: '1rem', paddingRight: '1rem' });
  });

  it('wins over dense, and draws on an icon-only button, zero included', () => {
    const { unmount } = draw({ paddingX: 'px(6)', dense: true });
    expect(act()).toHaveStyle({ paddingLeft: '6px', paddingRight: '6px' });
    unmount();
    const icon = draw({ ...ICON, paddingX: 'px(8)' });
    expect(act()).toHaveStyle({ paddingLeft: '8px', paddingRight: '8px' });
    icon.unmount();
    draw({ paddingX: 0 });
    expect(getComputedStyle(act()).paddingLeft).toMatch(/^0(px|rem)?$/u);
  });

  it('gives way to dense under below, which is written after it, and so does the room of a oneLine label', () => {
    draw({ paddingX: 'px(20)', noWrap: oneLine, below: { width: 148, dense: true } });
    expect(act()).toHaveStyle({ paddingLeft: '20px', paddingRight: '20px' });
    expect(room()).toBe('17.5px');
    expect(belowCss()).toContain('padding-left:0.5rem;padding-right:0.5rem;');
    expect(belowCss()).toContain('--button-label-room:0.34375rem;');
    // The query adds no weight: it wins only by standing after the button's own rule.
    const at = (rule: string): number => allCss().lastIndexOf(rule);
    expect(at('padding-left:20px;')).toBeLessThan(at('padding-left:0.5rem;'));
    expect(at('--button-label-room:17.5px;')).toBeLessThan(at('--button-label-room:0.34375rem;'));
  });

  it('is nothing on a tapSize square or an inline button', () => {
    const { unmount } = draw({ paddingX: 'px(8)', tapSize: 44 });
    expect(act()).toHaveStyle({ paddingLeft: '0px', paddingRight: '0px' });
    unmount();
    draw({ paddingX: 'px(8)', inline: true });
    expect(act()).toHaveStyle({ paddingLeft: '0px', paddingRight: '0px' });
  });

  it('is the room a oneLine label may use', () => {
    const { unmount } = draw({ noWrap: oneLine, paddingX: 'px(8)' });
    expect(room()).toBe('5.5px');
    unmount();
    const design = draw({ noWrap: oneLine, paddingX: 8 });
    expect(room()).toBe('0.34375rem');
    design.unmount();
    draw({ ...ICON, noWrap: oneLine, paddingX: 8 });
    expect(room()).toBe('');
  });
});

describe('Button px(N) heights (web)', () => {
  it('minTapHeight="px(40)" is 40px whatever the type scale or the size, where 40 is a floor under both', () => {
    const { unmount } = draw({ minTapHeight: 'px(40)' }, DOUBLE);
    expect(act()).toHaveStyle({ minHeight: '40px', minWidth: '64px' });
    unmount();
    const small = draw({ minTapHeight: 'px(20)' });
    expect(act()).toHaveStyle({ minHeight: '20px' });
    small.unmount();
    draw({ minTapHeight: 40 });
    expect(allCss()).toMatch(/min-height:max\([^;]*2\.5rem\);/u);
  });

  it('minTapHeight="px(40)" keeps an icon-only button square', () => {
    draw({ ...ICON, minTapHeight: 'px(40)' }, DOUBLE);
    expect(act()).toHaveStyle({ minHeight: '40px', minWidth: '40px' });
  });

  it('a plain minTapHeight leaves an icon-only button the width it had', () => {
    draw({ ...ICON, minTapHeight: 60 });
    expect(act()).toHaveStyle({ minWidth: '2.5rem' });
  });

  it('tapSize="px(40)" is a 40px square whatever the type scale', () => {
    draw({ tapSize: 'px(40)' }, DOUBLE);
    expect(act()).toHaveStyle({ width: '40px', height: '40px', minWidth: '0', minHeight: '0', paddingLeft: '0px' });
  });

  it('none of the props reaches the element', () => {
    draw({ labelSize: 13, paddingX: 'px(8)', minTapHeight: 'px(40)', tapSize: 'px(40)' });
    expect(act().getAttributeNames().filter((name) => /label-?size|padding|tap/iu.test(name))).toEqual([]);
  });
});
