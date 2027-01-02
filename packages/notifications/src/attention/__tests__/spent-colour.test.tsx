// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Icon } from '@12-apps/ui/icons';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

import type { AttentionSeverity } from '../core';
import { AttentionButton, AttentionOthersButton } from '../react/attention-button';
import { AttentionTab } from '../react/attention-tab';

/**
 * A spent wait is a step deeper than a late one, in the same amber: on the
 * disc and its second outline, on the tab, and on the "+N", whose white ball
 * takes that colour further toward black by night.
 */
const LATE = 'rgb(237, 108, 2)';
const DEEP = 'rgb(185, 84, 2)';

const named = (name: string): HTMLElement => screen.getByRole('button', { name });
const fill = (element: Element): string => getComputedStyle(element).backgroundColor;

const draw = (severity: AttentionSeverity, mode: 'light' | 'dark' = 'light'): void => {
  const main = '#ed6c02';
  render(
    <ThemeProvider theme={createTheme({ palette: { mode, warning: { main } } })}>
      <AttentionButton entry={{ severity, progress: 1 }} icon={<Icon name="NotificationsActive" />} waited="7 min" label="Next" onOpen={vi.fn()} />
      <AttentionOthersButton count={3} severity={severity} label="Others" expanded={false} onClick={vi.fn()} />
      <AttentionTab count={3} worst={severity} pulse="still" label="Folded" zIndex={1} onExpand={vi.fn()} />
    </ThemeProvider>,
  );
};

afterEach(cleanup);

describe('the colour of a spent wait', () => {
  it.each([
    ['late', LATE, 0, '#ed6c02'],
    ['spent', DEEP, 2, DEEP],
  ] as const)('%s fills the disc and the tab with its own step', (severity, colour, outlines, laid) => {
    draw(severity);
    expect(fill(named('Next'))).toBe(colour);
    expect([...named('Next').children].filter((disc) => fill(disc) === colour)).toHaveLength(outlines);
    expect(getComputedStyle(named('Folded')).backgroundImage).toContain(`(180deg, ${laid}`);
  });

  it.each([
    ['light', DEEP],
    ['dark', 'rgb(120, 55, 1)'],
  ] as const)('writes the "+N" and its edge in that step on white (%s)', (mode, colour) => {
    draw('spent', mode);
    const ball = named('Others');
    expect([fill(ball), getComputedStyle(ball).borderTopColor, getComputedStyle(screen.getByText('+3')).color]).toEqual(['rgb(255, 255, 255)', colour, colour]);
  });
});
