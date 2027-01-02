/**
 * A COLOUR A SCREEN WRITES ROUND THE SECTION NAV STILL PAINTS ITS SLOTS (FUT-8241).
 *
 * A screen's rules stand before the library's in the page, so the library's may weigh no more than they did.
 * jsdom weighs no selector: `pageIn` does, `:where()` as nothing.
 */
import Box from '@mui/material/Box/index.js';
import GlobalStyles from '@mui/material/GlobalStyles/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, type State } from '../../../../test-utils/__tests__/painted-words';
import { createUiTheme } from '../../../../tokens/theme';
import { Box as FilledBox } from '../../../layout/Box/Box';
import { SectionNav } from '../SectionNav';
import { RaisedActionButton } from '../SectionNav.primary';

const INK = 'rgb(1, 2, 3)';
const GROUND = 'rgb(4, 5, 6)';
const parts = (): HTMLElement[] => ['section-nav-dest-lit', 'section-nav-dest-idle', 'section-nav-primary'].map((part) => screen.getByTestId(part));
const STATES: [string, State[]][] = [
  ['at rest', []],
  ['under a pointer', ['hover']],
  ['under a press', ['hover', 'active', 'held']],
  ['under a finger', ['active', 'held']],
  ['under the focus', ['focus-visible']],
];
const act = (): void => undefined;
const icon = <svg />;

const drawn = (layout: 'bar' | 'rail', rules: Record<string, object>): void => {
  render(
    webShell.wrap(
      createUiTheme(),
      <Box sx={rules}>
        <SectionNav
          copy={EN_US_SECTION_NAV_COPY}
          destinations={[
            { id: 'lit', label: 'Lit', icon, active: true, onSelect: act },
            { id: 'idle', label: 'Idle', icon, onSelect: act },
          ]}
          label="Sections"
          layout={layout}
          primary={{ label: 'Create', title: 'Create', icon, groups: [{ id: 'g', entries: [{ id: 'on', label: 'On', icon, active: true, onSelect: act }, { id: 'off', label: 'Off', icon, onSelect: act }] }] }}
        />
      </Box>,
    ),
  );
};

afterEach(cleanup);

describe.each(['bar', 'rail'] as const)('a slot of a %s', (layout) => {
  it.each(STATES)('is in the colour the screen writes, %s', (_, states) => {
    drawn(layout, { '& [data-testid]': { color: INK } });
    const painted = pageIn(states);
    expect(parts().map((part) => painted.stated(part, 'color'))).toEqual(parts().map(() => INK));
  });

  it('keeps the ground and the ring the screen writes', () => {
    drawn(layout, { '& [data-testid][data-testid]:hover': { background: GROUND }, '& [data-testid][data-testid]:focus-visible': { outline: `3px solid ${GROUND}` } });
    const pressed = pageIn(['hover', 'active', 'held']);
    const focused = pageIn(['focus-visible']);
    expect(parts().map((part) => pressed.stated(part, 'background-color', 'background'))).toEqual(parts().map(() => GROUND));
    expect(parts().map((part) => focused.stated(part, 'outline'))).toEqual(parts().map(() => `3px solid ${GROUND}`));
  });
});

/** The menu of the create button opens in a portal: a screen reaches it from the theme's own sheet, so its rules are written on the page. */
describe('an entry of the create menu', () => {
  it.each(STATES)('is in the colour the screen writes, %s', (_, states) => {
    render(<GlobalStyles styles={{ '.MuiMenuItem-root.MuiMenuItem-root': { color: INK } }} />);
    drawn('rail', {});
    fireEvent.click(screen.getByTestId('section-nav-primary'));
    const painted = pageIn(states);
    expect(['on', 'off'].map((entry) => painted.stated(screen.getByTestId(`section-nav-primary-entry-${entry}`), 'color'))).toEqual([INK, INK]);
  });
});

/** What lies on a filled button is in the ink of its word, which the screen may write with the ground. */
describe('a filled button a screen paints', () => {
  const PAINT = { color: INK, backgroundColor: GROUND };

  /** The press ripple as MUI lays it in `part`, which mounts it only when it is pressed. */
  const rippleIn = (part: Element): [Element, Element] => {
    const root = part.appendChild(document.createElement('span'));
    root.className = 'MuiTouchRipple-root';
    const wave = root.appendChild(document.createElement('span'));
    wave.className = 'MuiTouchRipple-ripple';
    return [root, wave];
  };

  it.each([['a mouse', ['hover', 'active', 'held']], ['a finger', ['active', 'held']]] as [string, State[]][])('is held by %s with a ring in its own word, and nothing under it', (_, states) => {
    drawn('rail', { '& [data-testid][data-testid]': PAINT });
    const button = screen.getByTestId('section-nav-primary');
    const [root, wave] = rippleIn(button);
    const pressed = pageIn(states);
    expect(pressed.stated(root, 'box-shadow')).toMatch(/^inset 0 0 0 \S+ currentcolor$/iu);
    expect(pressed.stated(wave, 'color')).toBe('transparent');
    expect(pressed.stated(button, 'color')).toBe(INK);
  });

  it('has its icon in its own word', () => {
    drawn('bar', { '& [data-testid][data-testid]': PAINT });
    const glyph = screen.getByTestId('section-nav-primary').querySelector('svg') as SVGElement;
    expect(pageIn([]).inherited(glyph, 'color')).toBe(INK);
  });

  it('has the line round it in its own word, on a fill that swallows it', () => {
    const button = <RaisedActionButton label="Alone" icon={icon} onClick={act} />;
    render(webShell.wrap(createUiTheme(), <Box sx={{ '& button[type]': PAINT }}><FilledBox bg="primary">{button}</FilledBox></Box>));
    expect(pageIn([]).stated(screen.getByRole('button'), 'border')).toMatch(/^1px solid currentcolor$/iu);
  });
});
