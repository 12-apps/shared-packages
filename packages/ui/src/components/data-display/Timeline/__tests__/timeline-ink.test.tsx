/** A timeline reads at the contrast the theme declares, on the web (FUT-8239). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timelineInkCases } from './timeline-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Timeline } from '../Timeline';
import { UiProvider } from '../../../../provider/UiProvider';
import { CELEBRATION_GRADIENTS } from '../../../../tokens/ink.core';
import { CONTRAST_SETTINGS, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { paintedIn, spelled } from '../../../../tokens/__tests__/painted';
import { actionInk, scrollbarInk } from '../Timeline.ink';

timelineInkCases({
  Timeline,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: (glyph) => getComputedStyle(glyph).color,
  flat: false,
});

it.each(CONTRAST_SETTINGS)('the action of an entry reads on the violet sweep, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = settingTheme(mode, text, nonText);
  render(
    <UiProvider theme={theme}>
      <Timeline items={[{ id: 'a', title: 'Sent', timestamp: 'Now', action: { label: 'Track', onClick: () => {} } }]} variant="detailed" animated={false} />
    </UiProvider>,
  );
  const { color, backgroundImage } = getComputedStyle(screen.getByRole('button', { name: 'Track' }));
  const ends = backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{6}/gi) ?? [];
  expect(ends.map(spelled)).toEqual(actionInk(theme, CELEBRATION_GRADIENTS.violet).fills.map(spelled));
  for (const end of ends) expect(exactSeen(color, end)).toBeGreaterThanOrEqual(text);
  expect(color).toBe('rgb(255, 255, 255)');
});

it.each([
  ['the groove', '-track', 'track'],
  ['the bar', '-thumb', 'thumb'],
  ['the bar under the pointer', '-thumb:hover', 'thumbHeld'],
] as const)('paints %s an overflowing timeline is scrolled by', (_name, part, ink) => {
  const theme = settingTheme('light', 4.5, 3, '#ffe082');
  render(
    <UiProvider theme={theme}>
      <Timeline items={[{ id: 'a', title: 'Sent', timestamp: 'Now' }]} orientation="horizontal" animated={false} />
    </UiProvider>,
  );
  expect(paintedIn(screen.getByTestId('timeline-container'), `::-webkit-scrollbar${part}`, 'background')).toBe(spelled(scrollbarInk(theme)[ink]));
});
