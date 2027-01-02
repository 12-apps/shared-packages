import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { growingHalo, type GrowingHaloOptions } from '../../../box-extras';
import { mix } from '../../../tokens/color';

const theme = createTheme();

const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
const draw = (options?: GrowingHaloOptions) => {
  render(<Box halo={growingHalo('warning', options)} position="absolute" inset={0} radius="50%" dataTestId="halo" />);
  const names = [...screen.getByTestId('halo').classList];
  /** The rules of one of the box's own discs, as written: jsdom draws no pseudo-element. */
  const rules = (disc: 'before' | 'after') =>
    names.flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}::${disc}\\{[^}]*\\}\\}?`, 'gu')) ?? []);
  return { first: rules('before'), second: rules('after') };
};
const moving = (rules: string[]) => rules.filter((rule) => !rule.startsWith('@media')).join('');
/** The keyframes a disc's animation names. */
const frames = (rule: string): string => {
  const name = /animation:([\w-]+) /u.exec(rule)?.[1] ?? 'none';
  const start = allCss().indexOf(`@keyframes ${name}{`);
  // Without the prefixed copies emotion writes beside each line.
  return allCss().slice(start, allCss().indexOf('}}', start) + 2).replace(/-(?:webkit|moz|ms)-[^;]*;/gu, '');
};

describe('growingHalo (web)', () => {
  it('fills the box with the role\'s main, in its corners, and takes no press', () => {
    const disc = moving(draw().first);
    for (const line of ['position:absolute', 'inset:0', 'border-radius:inherit', 'pointer-events:none', `background-color:${theme.palette.warning.main}`]) {
      expect(disc).toContain(line);
    }
  });

  it('draws each disc: a pseudo-element with no content is not on the page', () => {
    const { first, second } = draw({ pace: 'strong' });
    expect([moving(first), moving(second)]).toEqual([expect.stringContaining('content:"";'), expect.stringContaining('content:"";')]);
  });

  it('says the role it is drawn in, as every halo does', () => {
    expect(growingHalo('warning', { step: 'deep' }).color).toBe('warning');
  });

  it('takes the deeper step of the role where one is named', () => {
    expect(moving(draw({ step: 'deep' }).first)).toContain(`background-color:${mix(theme.palette.warning.main, '#000', 0.22)}`);
  });

  it('is one slow faint disc by default', () => {
    const { first, second } = draw();
    expect(moving(first)).toMatch(/animation:[\w-]+ 3000ms ease-out 0ms infinite/u);
    expect(frames(moving(first))).toContain('from{transform:scale(1);opacity:0.3;}');
    expect(frames(moving(first))).toContain('to{transform:scale(1.4);opacity:0;}');
    expect(second).toEqual([]);
  });

  it.each([
    ['strong', 1800, 900],
    ['urgent', 1000, 500],
  ] as const)('%s is two discs, the second half a lap later', (pace, lap, later) => {
    const { first, second } = draw({ pace });
    expect(moving(first)).toMatch(new RegExp(`animation:[\\w-]+ ${lap}ms ease-out 0ms infinite`, 'u'));
    expect(moving(second)).toMatch(new RegExp(`animation:[\\w-]+ ${lap}ms ease-out ${later}ms infinite`, 'u'));
    expect(frames(moving(first))).toContain('from{transform:scale(1);opacity:0.55;}');
    expect(frames(moving(first))).toContain('to{transform:scale(1.9);opacity:0;}');
  });

  it('is not seen before its turn, nor by a person who asked for less motion', () => {
    const { first, second } = draw({ pace: 'strong' });
    const still = (disc: string[]) => disc.filter((rule) => rule.startsWith('@media (prefers-reduced-motion: reduce)') && rule.includes('animation:none'));
    expect([moving(first), moving(second)]).toEqual([expect.stringContaining('opacity:0;'), expect.stringContaining('opacity:0;')]);
    expect([still(first).length, still(second).length]).toEqual([1, 1]);
  });

  it.each([
    [undefined, 'center'],
    ['left', 'left center'],
    ['right', 'right center'],
  ] as const)('grows from %s', (from, origin) => {
    expect(moving(draw({ from }).first)).toContain(`transform-origin:${origin};`);
  });
});
