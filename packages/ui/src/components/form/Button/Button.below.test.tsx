import SvgIcon from '@mui/material/SvgIcon/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { oneLine } from '../../../button-extras';
import { Button } from './Button';
import type { ButtonProps } from './Button.types';

/**
 * The web half of `below` (FUT-9156): one container query holding the dense
 * padding, the label size and the icon slot's svg size. The native half is
 * `Button.below.native.test.tsx`.
 */
/** Every CSS rule emotion wrote: jsdom computes no container query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** What emotion wrote inside the container queries of this element's own classes. */
const containerRulesOf = (element: HTMLElement): string =>
  [...new Set([...element.classList].flatMap((name) => allCss().match(new RegExp(`@container[^{]+\\{(?:\\.${name}[^{}]*\\{[^}]*\\})+\\}`, 'gu')) ?? []))].join('\n');
const button = () => screen.getByTestId('pay');
const MESA = { width: 148, container: 'mesa-card' } as const;
const draw = (props: Partial<ButtonProps> = {}) =>
  render(
    <Button size="sm" icon={<SvgIcon><path d="M0 0h24v24H0z" /></SvgIcon>} dataTestId="pay" {...{ children: 'Fechar', ...props }} />,
  );

describe('Button (web): below', () => {
  it('dense padding under the width only', () => {
    draw({ below: { ...MESA, dense: true } });
    expect(containerRulesOf(button())).toMatch(/^@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+\{padding-left:0\.5rem;padding-right:0\.5rem;\}\}$/u);
    expect(button()).toHaveStyle({ paddingLeft: '0.75rem', paddingRight: '0.75rem' });
  });

  it('tells a oneLine label the dense padding too, under the width only', () => {
    draw({ noWrap: oneLine, below: { ...MESA, dense: true } });
    expect(containerRulesOf(button())).toContain('--button-label-room:0.34375rem;');
    expect(getComputedStyle(button()).getPropertyValue('--button-label-room')).toBe('0.59375rem');
  });

  it('asks the nearest container when it names none', () => {
    draw({ below: { width: 200, dense: true } });
    expect(containerRulesOf(button())).toMatch(/^@container \(width < 12\.5rem\)\{/u);
  });

  it('the container rule sizes the slot\'s svg to iconSize', () => {
    draw({ below: { ...MESA, iconSize: 'xs' } });
    expect(containerRulesOf(button())).toMatch(
      /^@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+ \.MuiButton-startIcon svg,\.[\w-]+ \.MuiButton-endIcon svg\{font-size:1rem;\}\}$/u,
    );
  });

  it('the inline 20px pin stays', () => {
    draw({ below: { ...MESA, iconSize: 'xs' } });
    expect(screen.getByTestId('pay-icon').style.fontSize).toBe('1.25rem');
  });

  it('writes the label size on the root, which the label inherits', () => {
    draw({ below: { ...MESA, labelSize: 12 } });
    expect(containerRulesOf(button())).toMatch(/^@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+\{font-size:0\.75rem;\}\}$/u);
    expect(button()).toHaveStyle({ fontSize: '0.875rem' });
  });

  it('height stays the size\'s', () => {
    draw({ below: { ...MESA, dense: true, iconSize: 'xs', labelSize: 12 } });
    const plain = render(<Button size="sm" dataTestId="plain">Fechar</Button>);
    expect(containerRulesOf(button())).not.toMatch(/height|padding-top|padding-bottom|line-height/u);
    expect(getComputedStyle(button()).minHeight).toBe(getComputedStyle(plain.getByTestId('plain')).minHeight);
    expect(getComputedStyle(button()).lineHeight).toBe(getComputedStyle(plain.getByTestId('plain')).lineHeight);
  });

  it('writes all three in the one rule', () => {
    draw({ below: { ...MESA, dense: true, iconSize: 'xs', labelSize: 12 } });
    expect(containerRulesOf(button()).match(/@container/gu)).toHaveLength(1);
    expect(containerRulesOf(button())).toContain('{padding-left:0.5rem;padding-right:0.5rem;font-size:0.75rem;}');
  });

  it.each([
    ['an inline', { inline: true, variant: 'text' }],
    ['a tapSize', { tapSize: 44 }],
    ['an icon-only', { children: undefined, 'aria-label': 'Fechar' }],
  ] as const)('dense under the width does nothing on %s button, as dense does nothing there', (_, props) => {
    draw({ ...props, below: { ...MESA, dense: true, labelSize: 12 } });
    expect(containerRulesOf(button())).not.toContain('padding');
    expect(containerRulesOf(button())).toContain('font-size:0.75rem;');
  });

  it('unset writes no container rule', () => {
    draw();
    expect(containerRulesOf(button())).toBe('');
    expect(button()).not.toHaveAttribute('below');
  });
});
