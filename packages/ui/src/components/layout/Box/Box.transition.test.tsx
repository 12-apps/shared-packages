import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { BOX_TRANSITION } from './Box.metrics';

/** Every CSS rule emotion wrote (it keeps them across tests, so a search is by the element's own classes): jsdom computes no media query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules of this element's own classes that write a transition, each with the at-rule around it. */
const transitionsOf = (element: HTMLElement): string[] =>
  [...element.classList]
    .flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}\\{[^}]*\\}\\}?`, 'gu')) ?? [])
    .filter((rule) => rule.includes('transition:'));

const MOTION = '@media (prefers-reduced-motion: no-preference){';
const box = () => screen.getByTestId('box');

describe('Box (web): transition', () => {
  it('colors transitions border-color and background-color for 200ms', () => {
    render(<Box transition="colors" dataTestId="box" />);
    const [rule] = transitionsOf(box());
    expect(rule).toContain('transition:border-color 200ms ease,background-color 200ms ease;');
    expect(BOX_TRANSITION.durationMs).toBe(200);
  });

  it('spacing transitions padding', () => {
    render(<Box transition="spacing" pl={3.25} dataTestId="box" />);
    const [rule] = transitionsOf(box());
    expect(rule).toContain('transition:padding 200ms ease;');
    expect(box()).toHaveStyle({ paddingLeft: '26px' });
  });

  it.each(['colors', 'spacing'] as const)('none under prefers-reduced-motion: %s is written only inside the no-preference query', (transition) => {
    render(<Box transition={transition} dataTestId="box" />);
    const rules = transitionsOf(box());
    expect(rules).toHaveLength(1);
    expect(rules[0]?.startsWith(MOTION)).toBe(true);
    // jsdom applies no media query, which is what a person who asked for less motion gets: no transition.
    expect(getComputedStyle(box()).transition).toBe('');
  });

  it('is one of the box\'s own props, never an attribute of the element', () => {
    render(<Box transition="colors" dataTestId="box" />);
    expect(BOX_BASE_KEYS).toContain('transition');
    expect(box().getAttributeNames()).not.toContain('transition');
  });

  it('unset writes no transition', () => {
    render(<Box bg="paper" bordered p={2} dataTestId="box" />);
    expect(transitionsOf(box())).toEqual([]);
    expect(getComputedStyle(box()).transition).toBe('');
  });
});
