import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../../tokens/theme';
import { Link, type NavigationBinding, NavigationProvider } from '../../../navigation/Link';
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
