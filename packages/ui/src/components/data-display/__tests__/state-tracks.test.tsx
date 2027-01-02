import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { paintedOver } from '../../../tokens/hold-contrast';
import { Avatar } from '../Avatar';
import { avatarPaint } from '../Avatar/Avatar.paint';
import { expectTrackShown, TRACK_THEMES } from './state-tracks.cases';

afterEach(cleanup);

describe.each(TRACK_THEMES)('what is still empty, %s', (_name, ui) => {
  const mui = createTheme(muiThemeOptionsFrom(ui));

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
