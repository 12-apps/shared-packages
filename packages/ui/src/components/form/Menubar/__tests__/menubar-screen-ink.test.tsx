/**
 * A COLOUR A SCREEN WRITES ROUND THE BAR STILL PAINTS ITS BUTTONS (FUT-8241).
 *
 * A screen's rules stand before the library's in the page, so the library's may weigh no more than they did.
 * jsdom weighs no selector: `pageIn` does, `:where()` as nothing.
 */
import Box from '@mui/material/Box/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { createUiTheme } from '../../../../tokens/theme';
import { Menubar } from '../Menubar';

const INK = 'rgb(1, 2, 3)';
const GROUND = 'rgb(4, 5, 6)';
const VARIANTS = ['default', 'glass', 'gradient', 'elevated', 'minimal', 'bordered'] as const;
const STATES: [string, State[]][] = [
  ['at rest', []],
  ['under a pointer', ['hover']],
  ['under a press', ['hover', 'active', 'held']],
  ['under a finger', ['active', 'held']],
  ['under the focus', ['focus-visible']],
];

const drawn = (variant: (typeof VARIANTS)[number], rules: Record<string, object>): HTMLElement => {
  render(
    webShell.wrap(
      createUiTheme(),
      <Box sx={rules}>
        <Menubar ariaLabel="Main" color="primary" items={[{ id: 'help', label: 'Help', icon: <svg /> }]} variant={variant} />
      </Box>,
    ),
  );
  return screen.getByTestId('menubar-button-help');
};

/** The press ripple's layer, as MUI lays it in `part`. */
const rippleIn = (part: Element): Element => {
  const root = part.appendChild(document.createElement('span'));
  root.className = 'MuiTouchRipple-root';
  return root;
};

afterEach(cleanup);

describe.each(VARIANTS)('a button of a %s bar', (variant) => {
  it.each(STATES)('is in the colour the screen writes, %s', (_, states) => {
    const button = drawn(variant, { '& .MuiButton-root': { color: INK } });
    expect(pageIn(states).stated(button, 'color')).toBe(INK);
  });

  it('keeps the ground and the ring the screen writes', () => {
    const button = drawn(variant, {
      '& .MuiButton-root.MuiButton-root:hover': { backgroundColor: GROUND },
      '& .MuiButton-root.MuiButton-root:focus-visible': { outline: `3px solid ${GROUND}` },
    });
    expect(pageIn(['hover', 'active', 'held']).stated(button, 'background-color', 'background')).toBe(GROUND);
    expect(pageIn(['focus-visible']).stated(button, 'outline')).toBe(`3px solid ${GROUND}`);
  });

  it('is held with a ring in the colour the screen writes, and has its icon in it', () => {
    const button = drawn(variant, { '& .MuiButton-root.MuiButton-root': { color: INK, backgroundColor: GROUND } });
    const glyph = screen.getByTestId('menubar-button-help').querySelector('svg') as SVGElement;
    const pressed = pageIn(['hover', 'active', 'held']);
    expect(pressed.stated(rippleIn(button), 'box-shadow')).toMatch(/^inset 0 0 0 \S+ currentcolor$/iu);
    expect(pressed.inherited(glyph, 'color')).toBe(INK);
  });
});
