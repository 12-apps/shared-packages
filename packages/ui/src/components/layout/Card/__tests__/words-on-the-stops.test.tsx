import ToggleButton from '@mui/material/ToggleButton/index.js';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Link, type NavigationBinding, NavigationProvider } from '../../../navigation/Link';
import { Box } from '../../Box';
import { RowButton } from '../../RowButton';
import { Card } from '../Card';
import { cardGradient } from '../Card.gradient';

afterEach(cleanup);

const router: NavigationBinding = { useNavigate: () => () => undefined, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), useHref: (to) => String(to) };

/** A link's words are calculated on the Card's stops, whatever theme its styles hand the calculation (FUT-8028). */
it.each(['light', 'dark'] as const)('a Link in a clickable gradient Card reads on every stop, %s', (mode) => {
  const ui = createUiTheme({ mode });
  const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}><NavigationProvider binding={router}><Card variant="gradient" interactive><Link to="/a">ver</Link></Card></NavigationProvider></ThemeProvider>,
  );
  for (const stop of [...rest, ...hover]) expect(exactSeen(window.getComputedStyle(screen.getByText('ver')).color, stop)).toBeGreaterThanOrEqual(ui.contrast.text);
});

const inCard = (mode: 'light' | 'dark', children: React.ReactNode, interactive = false) => {
  const ui = createUiTheme({ mode });
  const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], interactive);
  render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}><Card variant="gradient" interactive={interactive}>{children}</Card></ThemeProvider>);
  return { stops: [...rest, ...hover], asked: ui.contrast.text };
};
const styleOf = (text: string): CSSStyleDeclaration => window.getComputedStyle(screen.getByText(text));

/** A bare string takes the CSS ink around it, and the Card's own was calculated on the Card's stops, not on the wash laid over them. */
it.each(
  ([['light', false], ['light', true], ['dark', false], ['dark', true]] as const).flatMap(([mode, interactive]) => (['Box', 'RowButton'] as const).flatMap((part) => (['selected', 'hover'] as const).map((bg) => ({ mode, interactive, part, bg })))),
)('a bare string in a $part washed $bg of a gradient Card reads on it, $mode, clickable $interactive', ({ mode, interactive, part, bg }) => {
  const { stops, asked } = inCard(mode, part === 'Box' ? <Box bg={bg}>solta</Box> : <RowButton aria-label="linha" onClick={() => undefined} bg={bg}>solta</RowButton>, interactive);
  const { color, backgroundColor } = styleOf('solta');
  for (const stop of stops) expect(exactSeen(color, inkOn(backgroundColor, stop)), stop).toBeGreaterThanOrEqual(asked);
});

it('a Box that lays nothing in a gradient Card leaves its string in the ink of the Card', () => {
  inCard('light', <><Box>solta</Box><span>do card</span></>);
  expect(styleOf('solta').color).toBe(styleOf('do card').color);
});

it('a colour the caller states for a washed Box in a gradient Card stays', () => {
  inCard('light', <><Box bg="selected" sx={{ color: 'rgb(1, 2, 3)' }}>por sx</Box><Box bg="selected" color="rgb(4, 5, 6)">por prop</Box></>);
  expect([styleOf('por sx').color, styleOf('por prop').color]).toEqual(['rgb(1, 2, 3)', 'rgb(4, 5, 6)']);
});

/** MUI's own toggles write their word in `action.active`, which the Card hands on held as its other words are. */
it.each(['light', 'dark'] as const)('a word in the page\'s icon ink reads on every stop of a clickable gradient Card, %s', (mode) => {
  const { stops, asked } = inCard(mode, <ToggleButtonGroup><ToggleButton value="a">cru</ToggleButton></ToggleButtonGroup>, true);
  for (const stop of stops) expect(exactSeen(styleOf('cru').color, stop), stop).toBeGreaterThanOrEqual(asked);
});
