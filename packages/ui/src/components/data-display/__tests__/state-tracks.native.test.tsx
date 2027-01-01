import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { paintedOver } from '../../../tokens/hold-contrast';
import { paintedBy } from '../../../tokens/page-around';
import { Avatar } from '../Avatar/index.native';
import { avatarAccent } from '../Avatar/Avatar.metrics';
import { progressPalette } from '../Progress/Progress.metrics';
import { progressPaint } from '../Progress/Progress.paint';
import { expectTrackShown, TRACK_THEMES } from './state-tracks.cases';

afterEach(cleanup);

describe.each(TRACK_THEMES)('what is still empty on a device, %s', (_name, ui) => {
  const { background, primary, danger } = ui.palette;

  it('shows under a progress on the page, a tint and a filled Box', () => {
    const page = [background.default, background.paper];
    const wash = `${primary.main}1a`;
    for (const [where, theme, grounds] of [
      ['page', ui, page],
      ['tint', paintedBy(ui, { veil: true, layers: [[wash]] }), paintedOver([wash], page)],
      ['primary Box', paintedBy(ui, { own: [primary.main] }), [primary.main]],
      ['danger Box', paintedBy(ui, { own: [danger.main] }), [danger.main]],
    ] as const) {
      const { track, fill } = progressPaint(theme, progressPalette(ui, 'primary'));
      expectTrackShown(track, fill, grounds, where);
    }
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
