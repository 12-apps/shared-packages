import { alpha, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { BOX_DONE_RING } from './Box.metrics';

const theme = createTheme();
const box = () => screen.getByTestId('box');

/** Every CSS rule emotion wrote: jsdom computes no media query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules written for this element's own classes, each with the at-rule around it. */
const rulesOf = (element: HTMLElement): string[] =>
  [...element.classList].flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}(?::[\\w-]+)?\\{[^}]*\\}\\}?`, 'gu')) ?? []);
/** The animation the element's rules write (with the rule it is in), and the keyframes it names. */
const ringOf = (element: HTMLElement) => {
  const rule = rulesOf(element).find((written) => written.includes('animation:'));
  const written = rule?.match(/animation:([\w-]+) ([^;]+);/u);
  if (!rule || !written) return null;
  const [, name, timing] = written;
  const start = allCss().indexOf(`@keyframes ${name}{`);
  return { rule, name, timing, keyframes: allCss().slice(start, allCss().indexOf('}}', start) + 2) };
};

describe('Box (web): doneRing', () => {
  it('is one of the box\'s own props, never an attribute of the element', () => {
    render(<Box doneRing dataTestId="box" />);
    expect(BOX_BASE_KEYS).toContain('doneRing');
    expect(box().getAttributeNames().map((name) => name.toLowerCase())).not.toContain('donering');
  });

  it('plays once: 750ms, eased, drawing nothing before and after', () => {
    render(<Box doneRing dataTestId="box" />);
    expect(ringOf(box())?.timing).toBe('750ms ease both');
    expect(BOX_DONE_RING).toEqual({ width: 4, alpha: 0.35, durationMs: 750, peakAt: 0.3 });
  });

  it('grows 4px out of the edge in the success colour at 35% by 30%, and shrinks to nothing as it fades', () => {
    render(<Box doneRing dataTestId="box" />);
    const ink = theme.palette.success.main;
    const frames = ringOf(box())?.keyframes ?? '';
    expect(frames).toContain('0%{box-shadow:none;}');
    expect(frames).toContain(`30%{box-shadow:0 0 0 0.25rem ${alpha(ink, 0.35)};}`);
    expect(frames).toContain(`100%{box-shadow:0 0 0 0 ${alpha(ink, 0)};}`);
  });

  it('is written only for a person who has not asked for less motion', () => {
    render(<Box doneRing dataTestId="box" />);
    expect(ringOf(box())?.rule.startsWith('@media (prefers-reduced-motion: no-preference){')).toBe(true);
    expect(rulesOf(box()).filter((rule) => rule.includes('animation:'))).toHaveLength(1);
  });

  it('writes no ring without the prop, or with it false', () => {
    const { rerender } = render(<Box dataTestId="box" />);
    expect(ringOf(box())).toBeNull();
    rerender(<Box doneRing={false} dataTestId="box" />);
    expect(ringOf(box())).toBeNull();
  });

  it('is written anew each time the prop goes from false to true, which is what makes the browser play it again', () => {
    const { rerender } = render(<Box doneRing={false} dataTestId="box" />);
    const played: (string | undefined)[] = [];
    for (const on of [true, false, true]) {
      rerender(<Box doneRing={on} dataTestId="box" />);
      played.push(ringOf(box())?.name);
    }
    expect(played[0]).toBeDefined();
    expect(played).toEqual([played[0], undefined, played[0]]);
  });

  it('leaves the outline as it is', () => {
    render(<Box doneRing outline={{ width: 2 }} dataTestId="box" />);
    expect(box()).toHaveStyle({ outlineWidth: '2px', outlineStyle: 'solid' });
    expect(ringOf(box())?.timing).toBe('750ms ease both');
  });
});
