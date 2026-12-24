/**
 * THE DIAGRAM ON A CLICKABLE GRADIENT CARD (FUT-8028): its frame is see-through, so the total, a phase's time and
 * the phase's own mark are held on the frame as the Card's stops show through it, at rest and under the pointer.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { alpha } from '../../../../tokens/color';
import { inkOn, type MovedGrounds, paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { TIMING_PHASES } from '../../../../tokens/ink.core';
import { surfaceAround } from '../../../../tokens/page-around';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import type { TimingDiagramBaseProps } from '../TimingDiagram.base';
import { TIMING_DIAGRAM_METRICS as M } from '../TimingDiagram.metrics';

interface Parts {
  Diagram: React.ComponentType<TimingDiagramBaseProps>;
  Card: React.ComponentType<{ variant: 'gradient'; interactive: boolean; onClick: () => void; children: React.ReactNode }>;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  useTheme: () => UiTheme;
  /** How much of a bar's colour is left at its far end, where the build lets the ground through it. */
  barEnd?: number;
}

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a pale brand', { palette: { primary: '#93C5FD' } }],
  ['a navy brand, dark', { mode: 'dark', palette: { primary: '#1E3A8A' } }],
];
const COPY: TimingDiagramBaseProps['copy'] = {
  heading: 'Timing', regionLabel: 'timing', total: (time) => `Total ${time}`, totalTime: (time) => `Total ${time}`,
  dns: 'DNS', connect: 'Connect', ssl: 'SSL', request: 'Request', response: 'Response',
};
const DATA = { dns: 45, connect: 80, ssl: 60, request: 120, response: 200, total: 505 };

export const timingOnASurface = ({ Diagram, Card, Provider, useTheme, barEnd }: Parts): void => {
  afterEach(cleanup);

  /** The diagram on the Card, and the Card's stops as painted and as typed. */
  const drawn = (ui: UiTheme, variant: 'horizontal' | 'waterfall') => {
    const seen = vi.fn<(stops: MovedGrounds | undefined) => void>();
    const Stops = (): null => {
      seen(surfaceAround(useTheme()));
      return null;
    };
    render(<Provider theme={ui}><Card variant="gradient" interactive onClick={() => undefined}><Stops /><Diagram copy={COPY} data={DATA} variant={variant} animated={false} /></Card></Provider>);
    return seen.mock.lastCall?.[0] ?? { grounds: [], typedOn: [] };
  };

  it.each(THEMES)('%s: every word and mark holds on the frame', (_title, options) => {
    const ui = createUiTheme(options);
    const stops = drawn(ui, 'horizontal').grounds;
    const frame = paintedOver([alpha(ui.palette.background.paper, M.frame.paperAlpha)], stops);
    const reads = (ink: string, min: number): number => worstRatio(ink, frame, min);
    expect(stops.length).toBeGreaterThan(0);
    expect(reads(getComputedStyle(screen.getByText(/^Total/)).color, ui.contrast.text)).toBeGreaterThanOrEqual(ui.contrast.text);
    const times = screen.getAllByTestId('timing-label');
    expect(times).toHaveLength(5);
    for (const time of times) expect(reads(getComputedStyle(time).color, ui.contrast.text)).toBeGreaterThanOrEqual(ui.contrast.text);
  });

  it.each(THEMES)('%s: a bar and the time on it read as well as on the Card as typed, or hold', (_title, options) => {
    const ui = createUiTheme(options);
    const { grounds, typedOn } = drawn(ui, 'waterfall');
    const paper = alpha(ui.palette.background.paper, M.frame.paperAlpha);
    const bar = getComputedStyle(screen.getByTestId('timing-segment-dns'));
    const color = /rgba?\([^)]*\)|#[0-9a-f]{6}/i.exec(`${bar.backgroundImage}${bar.background}`)?.[0] ?? bar.backgroundColor;
    grounds.forEach((ground, i) => {
      const [now, typed] = [ground, typedOn[i] ?? ground].map((stop) => inkOn(paper, stop)) as [string, string];
      const { text, nonText } = ui.contrast;
      expect(worstRatio(color, [now], nonText)).toBeGreaterThanOrEqual(Math.min(nonText, worstRatio(TIMING_PHASES.dns, [typed], nonText)));
      if (!barEnd) return;
      const word = getComputedStyle(screen.getByText('80ms')).color;
      const end = alpha(TIMING_PHASES.connect, barEnd);
      expect(worstRatio(word, [inkOn(end, now)], text)).toBeGreaterThanOrEqual(Math.min(text, worstRatio('#ffffff', [inkOn(end, typed)], text)));
    });
  });
};

