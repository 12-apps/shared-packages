import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { Stack } from '../Stack/Stack';

/** `hover.lift`, `transition="lift"` and `corners`, web half. The native half is `Box.lift.native.test.tsx`. */

const styleOf = (id = 'box'): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
/** jsdom has no `PointerEvent`: without one, `pointerType` never reaches the handler. */
const point = (type: 'pointerover' | 'pointerout', pointerType = 'mouse'): void => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }), { pointerType });
  fireEvent(screen.getByTestId('box'), event);
};
/** Every rule on the page, as written. */
const pageCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** What the box writes for a person who did not ask for less motion: jsdom answers no media query, so it is read as written. */
const inMotion = (): string => {
  const name = [...screen.getByTestId('box').classList].at(-1) ?? '';
  return pageCss()
    .split('@media (prefers-reduced-motion: no-preference)')
    .slice(1)
    .filter((rule) => rule.startsWith(`{.${name}`))
    .join('');
};

describe('Box (web): hover.lift', () => {
  const themes = [['light', createTheme()], ['dark', createTheme({ palette: { mode: 'dark' } })]] as const;

  it.each(themes)('is the theme\'s shadow 3 and 3px up, while the pointer is over: %s', (_mode, theme) => {
    render(<ThemeProvider theme={theme}><Box bg="paper" shadow="sm" hover={{ lift: true }} dataTestId="box" /></ThemeProvider>);
    const own = styleOf().boxShadow;
    expect(inMotion()).toBe('');
    point('pointerover');
    expect(styleOf().boxShadow).toBe(theme.shadows[3]);
    expect(inMotion()).toContain('transform:translateY(-3px);');
    point('pointerout');
    expect(styleOf().boxShadow).toBe(own);
    expect(inMotion()).toBe('');
  });

  it('writes the rise only for a person who did not ask for less motion', () => {
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    point('pointerover');
    expect(styleOf().transform).toBe('');
  });

  it('a touch never lifts it', () => {
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    point('pointerover', 'touch');
    expect(styleOf().boxShadow).toBe('');
    expect(inMotion()).toBe('');
  });

  it('keeps the box\'s own scale', () => {
    render(<Box scale={0.5} hover={{ lift: true }} dataTestId="box" />);
    point('pointerover');
    expect(inMotion()).toContain('transform:translateY(-3px) scale(0.5);');
  });

  it.each([
    ['no border', {}, '3px'],
    ['a border', { bordered: true, borderWidth: 2 }, '5px'],
    ['a bottom border', { bordered: 'bottom' }, '4px'],
  ] as const)('stays under a pointer on its last px: %s', (_name, props, height) => {
    render(<Box {...props} hover={{ lift: true }} dataTestId="box" />);
    point('pointerover');
    expect(inMotion()).toContain('::after');
    expect(inMotion()).toContain(`height:${height};`);
  });

  it('gives a box that scrolls no room under its content', () => {
    render(<Box scroll hover={{ lift: true }} dataTestId="box" />);
    point('pointerover');
    expect(inMotion()).toContain('translateY(-3px)');
    expect(inMotion()).not.toContain('::after');
  });

  it('is not drawn by a hover that does not ask for it', () => {
    render(<Box hover={{ borderColor: 'primary' }} dataTestId="box" />);
    point('pointerover');
    expect(styleOf().boxShadow).toBe('');
    expect(inMotion()).toBe('');
  });

  it('is under the ring of a box that is done', () => {
    render(<Box doneRing hover={{ lift: true }} dataTestId="box" />);
    point('pointerover');
    const [, ...rings] = pageCss().split('@keyframes').map((rule) => rule.split('}}')[0]);
    expect(rings.join('')).toContain(createTheme().shadows[3].split('),')[0]);
  });

  it('eases with transition="lift"', () => {
    render(<Box transition="lift" hover={{ lift: true }} dataTestId="box" />);
    const eased = ['border-color', 'background-color', 'box-shadow', 'transform'].map((name) => `${name} 200ms ease`);
    expect(inMotion().replaceAll(', ', ',')).toContain(`transition:${eased.join(',')};`);
  });
});

describe.each([['Box', Box], ['Stack', Stack]] as const)('%s (web): corners', (_name, Tag) => {
  /** The corners in the order they are written, where the last wins: jsdom does not split a `border-radius` into its four. */
  const written = (id = 'box'): string[] => {
    const name = [...screen.getByTestId(id).classList].at(-1) ?? '';
    const rule = pageCss().split(`.${name}{`)[1]?.split('}')[0];
    return rule?.match(/border(?:-\w+)*-radius:[^;]+/gu) ?? [];
  };

  it.each([['md', '4px'], [8, '8px'], ['50%', '50%'], ['1.5x', '6px']] as const)('one corner differs from radius %s', (radius, rest) => {
    render(<Tag radius={radius} corners={{ bottomLeft: 3 }} dataTestId="box" />);
    expect(written().slice(-2)).toEqual([`border-radius:${rest}`, 'border-bottom-left-radius:3px']);
  });

  it('each corner is its own, in px or a step of the scale', () => {
    render(<Tag corners={{ topLeft: 1, topRight: 'lg', bottomRight: 0, bottomLeft: 'full' }} dataTestId="box" />);
    const style = styleOf();
    expect([style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius]).toEqual(['1px', '8px', '0px', '9999px']);
  });

  it('is a prop of the box, never an attribute, and unset writes nothing', () => {
    render(<><Tag radius={8} corners={{ topLeft: 2 }} dataTestId="box" /><Tag radius={8} corners={{}} dataTestId="none" /><Tag radius={8} dataTestId="plain" /></>);
    expect(BOX_BASE_KEYS).toContain('corners');
    expect(screen.getByTestId('box').hasAttribute('corners')).toBe(false);
    expect(written('none')).toEqual(written('plain'));
  });
});
