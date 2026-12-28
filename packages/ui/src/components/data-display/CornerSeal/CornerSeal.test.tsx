import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { CornerSeal } from './CornerSeal';
import { cornerSealMotion, cornerSealOrigin } from './CornerSeal.metrics';
import type { CornerSealProps } from './CornerSeal.types';

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <CornerSeal top="px(-22)" left="px(-14)" narrow={{ width: 148, left: 'px(-8)' }}>x</CornerSeal>
      {/* @ts-expect-error not a number */}
      <CornerSeal top="px(high)" left={0}>x</CornerSeal>
      {/* @ts-expect-error an offset from the corner is a length, never a share of the parent */}
      <CornerSeal top={0} left="50%">x</CornerSeal>
    </>
  );
}

const theme = createTheme();
const draw = (props: Partial<CornerSealProps> = {}) =>
  render(
    <ThemeProvider theme={theme}>
      <CornerSeal top={-22} left={-14} dataTestId="seal" {...props}>
        <svg width="48" height="48" />
      </CornerSeal>
    </ThemeProvider>,
  );
const seal = () => screen.getByTestId('seal');

/** Every CSS rule emotion wrote: jsdom computes no media or container query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules written for this element's own classes, each with the at-rule around it. */
const rulesOf = (element: HTMLElement): string =>
  [...element.classList]
    .flatMap((name) => allCss().match(new RegExp(`(@(?:media|container)[^{]+\\{)?\\.${name}(?::[\\w-]+)?\\{[^}]*\\}\\}?`, 'gu')) ?? [])
    .join('\n');
/** The one animation the element's rules write, and the keyframes it names. */
const animationOf = (element: HTMLElement) => {
  const written = rulesOf(element).match(/animation:([\w-]+) ([^;]+);/u);
  if (!written) return null;
  const [, name, timing] = written;
  const start = allCss().indexOf(`@keyframes ${name}{`);
  // Without the vendor-prefixed copies emotion writes beside each `transform`.
  return { timing, keyframes: allCss().slice(start, allCss().indexOf('}}', start) + 2).replace(/-(?:webkit|moz|ms)-transform:[^;]+;/gu, '') };
};
const MOTION = '@media (prefers-reduced-motion: no-preference){';

describe('CornerSeal (web)', () => {
  it('is laid over its parent at the offsets given, tilted about its centre, taking no pointer', () => {
    draw();
    const style = getComputedStyle(seal());
    expect(style.position).toBe('absolute');
    expect(style.top).toBe('-1.375rem');
    expect(style.left).toBe('-0.875rem');
    expect(style.pointerEvents).toBe('none');
    expect(style.zIndex).toBe('1');
    expect(style.lineHeight).toBe('0');
    expect(style.transform).toBe('rotate(-12deg)');
    expect(style.transformOrigin).toBe('50% 50%');
    expect(seal().querySelector('svg')).toBeInTheDocument();
  });

  it('casts a drop shadow of the theme black at a quarter, in rem', () => {
    draw();
    expect(rulesOf(seal())).toContain(';filter:drop-shadow(0 0.125rem 0.1875rem rgba(0, 0, 0, 0.25));');
  });

  it('leaves the picture of a drag', () => {
    draw();
    expect(rulesOf(seal())).toMatch(/:-webkit-drag\{display:none;\}/u);
  });

  it('turns about the origin it is given', () => {
    draw({ origin: { x: 30, y: 90 } });
    expect(getComputedStyle(seal()).transformOrigin).toBe('30% 90%');
    expect(cornerSealOrigin(undefined)).toBe('50% 50%');
  });

  it('is decoration unless told its drawing carries a name', () => {
    const { unmount } = draw();
    expect(seal()).toHaveAttribute('aria-hidden', 'true');
    unmount();
    draw({ decorative: false });
    expect(seal()).not.toHaveAttribute('aria-hidden');
  });

  it('says its kind, its phase and whether it arrived live', () => {
    const { unmount } = draw({ kind: 'called', entrance: true });
    expect(seal()).toHaveAttribute('data-seal', 'called');
    expect(seal()).toHaveAttribute('data-seal-phase', 'shown');
    expect(seal()).toHaveAttribute('data-seal-motion', 'auto');
    unmount();
    draw({ phase: 'exiting' });
    expect(seal()).not.toHaveAttribute('data-seal');
    expect(seal()).toHaveAttribute('data-seal-phase', 'exiting');
    expect(seal()).toHaveAttribute('data-seal-motion', 'none');
  });

  it('takes the testID as well', () => {
    render(
      <ThemeProvider theme={theme}>
        <CornerSeal top={0} left={0} testID="by-test-id">x</CornerSeal>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('by-test-id')).toBeInTheDocument();
  });

  it('stands still when it was already there', () => {
    draw();
    expect(animationOf(seal())).toBeNull();
  });

  it('pops in when it arrives live: 800ms, overshooting, from a third and unseen', () => {
    draw({ entrance: true });
    const pop = animationOf(seal());
    expect(pop?.timing).toBe('800ms cubic-bezier(0.3,1.6,0.5,1) both');
    expect(pop?.keyframes).toMatch(/from\{transform:rotate\(-12deg\) scale\(0\.3\);opacity:0;\}/u);
    expect(pop?.keyframes).toMatch(/to\{transform:rotate\(-12deg\) scale\(1\);opacity:1;\}/u);
  });

  it('keeps still on arrival when the drawing brings its own', () => {
    draw({ entrance: true, popIn: false });
    expect(animationOf(seal())).toBeNull();
    expect(seal()).toHaveAttribute('data-seal-motion', 'auto');
  });

  it('fades and shrinks over leaveMs while leaving, and stays gone', () => {
    draw({ phase: 'leaving', leaveMs: 250 });
    const leave = animationOf(seal());
    expect(leave?.timing).toBe('250ms ease-in forwards');
    expect(leave?.keyframes).toMatch(/to\{transform:rotate\(-12deg\) scale\(0\.2\);opacity:0;\}/u);
  });

  it('does not move while leaving without a duration', () => {
    draw({ phase: 'leaving' });
    expect(animationOf(seal())).toBeNull();
    expect(seal()).toHaveAttribute('data-seal-phase', 'leaving');
  });

  it('hops up and off to the right while exiting: 750ms, peak at 30%', () => {
    draw({ phase: 'exiting', entrance: true });
    const hop = animationOf(seal());
    expect(hop?.timing).toBe('750ms ease-in forwards');
    expect(hop?.keyframes).toMatch(/0%\{transform:rotate\(-12deg\);opacity:1;\}/u);
    expect(hop?.keyframes).toMatch(/30%\{transform:translateY\(-0\.75rem\) rotate\(-2deg\) scale\(1\.12\);opacity:1;\}/u);
    expect(hop?.keyframes).toMatch(/100%\{transform:translate\(1\.5rem, -3\.5rem\) rotate\(22deg\) scale\(0\.55\);opacity:0;\}/u);
  });

  it.each([
    ['the pop-in', { entrance: true }],
    ['the leave', { phase: 'leaving', leaveMs: 250 }],
    ['the hop', { phase: 'exiting' }],
  ] as const)('writes %s only for a person who has not asked for less motion', (_, props) => {
    draw(props);
    const moving = rulesOf(seal()).split('\n').filter((rule) => rule.includes('animation:'));
    expect(moving).toHaveLength(1);
    expect(moving[0]?.startsWith(MOTION)).toBe(true);
  });

  it('moves closer under the width of the container it names, in rem', () => {
    draw({ narrow: { width: 148, container: 'mesa-card', left: -8 } });
    expect(rulesOf(seal())).toMatch(/@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+\{left:-0\.5rem;\}\}/u);
    expect(getComputedStyle(seal()).left).toBe('-0.875rem');
  });

  it('asks the nearest container when it names none', () => {
    draw({ narrow: { width: 200, left: -4 } });
    expect(rulesOf(seal())).toMatch(/@container \(width < 12\.5rem\)\{\.[\w-]+\{left:-0\.25rem;\}\}/u);
  });

  it('writes px(N) offsets as those very px under any type scale, while a plain number follows it', () => {
    const large = createTheme({ typography: { fontSize: 28 } });
    render(
      <ThemeProvider theme={large}>
        <CornerSeal top="px(-22)" left="px(-14.5)" dataTestId="seal">x</CornerSeal>
        <CornerSeal top={-22} left={-14} dataTestId="design">x</CornerSeal>
      </ThemeProvider>,
    );
    const { top, left } = getComputedStyle(seal());
    expect([top, left]).toEqual(['-22px', '-14.5px']);
    const design = getComputedStyle(screen.getByTestId('design'));
    expect([design.top, design.left]).toEqual(['-2.75rem', '-1.75rem']);
  });

  it('writes a px(N) narrow offset as that very px, the container line still design px', () => {
    draw({ narrow: { width: 148, container: 'mesa-card', left: 'px(-8)' } });
    expect(rulesOf(seal())).toMatch(/@container box-mesa-card \(width < 9\.25rem\)\{\.[\w-]+\{left:-8px;\}\}/u);
  });
});

describe('cornerSealMotion', () => {
  const still = { phase: 'shown', entrance: false, popIn: true, leaveMs: undefined } as const;

  it('picks one movement from the phase, the entrance and the leave duration', () => {
    expect(cornerSealMotion(still)).toBe('none');
    expect(cornerSealMotion({ ...still, entrance: true })).toBe('in');
    expect(cornerSealMotion({ ...still, entrance: true, popIn: false })).toBe('none');
    expect(cornerSealMotion({ ...still, phase: 'leaving', leaveMs: 250 })).toBe('leave');
    expect(cornerSealMotion({ ...still, phase: 'leaving' })).toBe('none');
    expect(cornerSealMotion({ ...still, phase: 'leaving', leaveMs: 0 })).toBe('none');
    expect(cornerSealMotion({ ...still, phase: 'exiting', entrance: true })).toBe('exit');
  });
});
