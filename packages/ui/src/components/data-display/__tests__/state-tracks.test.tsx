import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { paintedOver } from '../../../tokens/hold-contrast';
import { paintedBy } from '../../../tokens/page-around';
import { Avatar } from '../Avatar';
import { avatarPaint } from '../Avatar/Avatar.paint';
import { progressPaint } from '../Progress/Progress.paint';
import { barVariantStyles } from '../Progress/Progress.styles';
import { expectTrackShown, TRACK_THEMES } from './state-tracks.cases';

afterEach(cleanup);

describe.each(TRACK_THEMES)('what is still empty, %s', (_name, ui) => {
  const mui = createTheme(muiThemeOptionsFrom(ui));
  const { background, primary, error } = mui.palette;

  it('shows under a progress on the page, a tint and a filled Box', () => {
    const page = [background.default, background.paper];
    const wash = `${primary.main}1a`;
    for (const [where, theme, grounds] of [
      ['page', mui, page],
      ['tint', paintedBy(mui, { veil: true, layers: [[wash]] }), paintedOver([wash], page)],
      ['primary Box', paintedBy(mui, { own: [primary.main] }), [primary.main]],
      ['danger Box', paintedBy(mui, { own: [error.main] }), [error.main]],
    ] as const) {
      const { track, fill } = progressPaint(theme, primary);
      expectTrackShown(track, fill, grounds, where);
    }
  });

  it('is filled by a linear bar in the colour held on that ground', () => {
    const onItself = paintedBy(mui, { own: [primary.main] });
    const bar = barVariantStyles(onItself, 'linear', primary).backgroundColor;
    expect(bar).toBe(progressPaint(onItself, primary).fill);
    expect(bar).not.toBe(primary.main);
  });

  it('shows under the spinner of a loading avatar', () => {
    render(<ThemeProvider theme={mui}><Avatar fallback="a" loading dataTestId="a" /></ThemeProvider>);
    const overlay = screen.getByTestId('a-loading');
    const spinner = getComputedStyle(screen.getByTestId('a-loading-spinner'));
    const disc = paintedOver([getComputedStyle(overlay).backgroundColor], [avatarPaint(mui, 'primary').ground]);
    expectTrackShown(spinner.borderRightColor, spinner.borderTopColor, disc, 'avatar');
  });
});

describe('the wash over a loading avatar', () => {
  it.each(['circle', 'square', 'rounded', 'status'] as const)('has the corners of a %s one', (variant) => {
    render(<Avatar fallback="a" loading variant={variant} dataTestId="a" />);
    const corners = (id: string): string => getComputedStyle(screen.getByTestId(id)).borderRadius;
    expect(corners('a-loading')).toBe(corners('a'));
    expect(corners('a-loading')).not.toBe('inherit');
  });
});
