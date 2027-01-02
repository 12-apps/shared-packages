import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { paintedOver } from '../../../tokens/hold-contrast';
import { Avatar } from '../Avatar/index.native';
import { avatarAccent } from '../Avatar/Avatar.metrics';
import { Progress } from '../Progress/index.native';
import { expectTrackShown, TRACK_THEMES } from './state-tracks.cases';

afterEach(cleanup);

describe.each(TRACK_THEMES)('what is still empty on a device, %s', (_name, ui) => {
  it('is a see-through tenth of its colour under a progress, and shows on the page and a tint', () => {
    const { background, primary } = ui.palette;
    render(<UiProvider theme={ui}><Progress value={40} testID="p" /></UiProvider>);
    const track = getComputedStyle(screen.getByRole('progressbar')).backgroundColor;
    expect(track).toMatch(/, 0\.1\)$/);
    const page = [background.default, background.paper];
    expectTrackShown(track, primary.main, page, 'page');
    expectTrackShown(track, primary.main, paintedOver([`${primary.main}1a`], page), 'tint');
  });

  it('shows under the spinner of a loading avatar', () => {
    render(<UiProvider theme={ui}><Avatar fallback="a" loading dataTestId="a" /></UiProvider>);
    const overlay = screen.getByTestId('a-loading');
    const spinner = getComputedStyle(screen.getByTestId('a-loading-spinner'));
    const disc = paintedOver([getComputedStyle(overlay).backgroundColor], [avatarAccent(ui, 'primary').main]);
    expectTrackShown(spinner.borderRightColor, spinner.borderTopColor, disc, 'avatar');
  });
});

describe('the wash over a loading avatar on a device', () => {
  it.each(['circle', 'square', 'rounded', 'status'] as const)('has the corners of a %s one', (variant) => {
    render(<Avatar fallback="a" loading variant={variant} dataTestId="a" />);
    const wash = getComputedStyle(screen.getByTestId('a-loading')).borderTopLeftRadius;
    expect(wash).toBe({ circle: '20px', status: '20px', square: '0px', rounded: '8px' }[variant]);
  });
});
