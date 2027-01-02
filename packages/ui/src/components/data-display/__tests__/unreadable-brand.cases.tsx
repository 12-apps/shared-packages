import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import type { ChartProps } from '../Chart/Chart.types';
import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap/RegionMap.fixtures';

/** Colours a host may write that the package cannot read a number from. */
const UNREADABLE = ['color(display-p3 0.2 0.4 0.9)', 'var(--brand)', 'transparent', 'red'];

type Kit = Record<'Chart' | 'Timeline' | 'RegionMap', React.ElementType>;

const chart = (Chart: React.ElementType, look: Partial<ChartProps>): React.ReactElement => (
  <Chart title="Sales" type="bar" animate={false} data={[{ name: 'Mon', a: 10 }]} series={[{ dataKey: 'a' }]} {...look} />
);

/** `compact` has no button of MUI's, which calculates its own hover from the brand and reads fewer colours than a browser. */
const timeline = (Timeline: React.ElementType, color?: string): React.ReactElement => (
  <Timeline variant="compact" animated={false} items={[{ id: '1', title: 'Paid', timestamp: 'now', ...(color ? { color } : {}) }]} />
);

/** `wrap` draws the scene under the theme, as the host's provider does on that renderer. */
export const drawsUnreadableColours = ({ Chart, Timeline, RegionMap }: Kit, wrap: (theme: UiTheme, scene: React.ReactElement) => React.ReactElement): void => {
  describe.each(UNREADABLE)('a colour the package cannot read: %s', (color) => {
    const seed = { main: color, light: color, dark: color, contrastText: '#ffffff' };
    const scenes: [string, React.ReactElement, boolean][] = [
      ['Chart', chart(Chart, {}), true],
      ['Chart that glows', chart(Chart, { glow: true }), true],
      ['Timeline', timeline(Timeline), true],
      ['RegionMap', <RegionMap regions={REGION_MAP_AREAS} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} listMode="expanded" onToggle={() => undefined} dataTestId="map" />, true],
      ['Timeline item', timeline(Timeline, color), false],
    ];

    it.each(scenes)('%s is drawn', (_name, scene, asBrand) => {
      for (const mode of ['light', 'dark'] as const) {
        const theme = createUiTheme({ mode, ...(asBrand ? { palette: { primary: seed } } : {}) });
        const { container, unmount } = render(wrap(theme, scene));
        expect(container.textContent).not.toBe('');
        unmount();
      }
    });
  });
};
