import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { AROUND, THEMES } from '../../../data-display/__tests__/progress-on-track.cases';
import { expectRead } from '../../__tests__/pointed-parts-contrast.cases';
import { Box } from '../../Box/Box.native';
import { Dashboard } from '../Dashboard.native';
import { DashboardInfo } from '../DashboardParts.native';

afterEach(cleanup);

const PLACES = Object.entries(AROUND);

/** FUT-8236: the (i) of a native header shows at rest and while it is pressed, whatever the dashboard stands on. */
it.each(THEMES.flatMap(([name, theme]) => PLACES.map(([place, around]) => [name, place, theme, around] as const)))(
  'draws the info icon so that it shows, %s, on %s',
  (_name, _place, theme, around) => {
    render(
      <UiProvider theme={theme}>
        <Box {...around} testID="around"><Dashboard testIdPrefix="d"><DashboardInfo title="t" ariaLabel="about">a</DashboardInfo></Dashboard></Box>
      </UiProvider>,
    );
    const { action, background } = theme.palette;
    const under = paintedOver([getComputedStyle(screen.getByTestId('around')).backgroundColor], [background.default, background.paper]);
    const ink = screen.getByTestId('d-info-trigger').querySelector('svg')?.getAttribute('fill') ?? '';
    expect(ink).not.toBe('');
    expectRead(theme, 'nonText', ink, under);
    // Where no ink shows at rest and pressed both, the button at rest decides.
    const both = [...under, ...paintedOver([action.hover], under)];
    const { nonText } = resolveContrast(theme.contrast);
    if (['#ffffff', '#000000'].some((shade) => worstRatio(shade, both, nonText) >= nonText)) expectRead(theme, 'nonText', ink, both);
  },
);
