/** A timeline reads at the contrast the theme declares, on native (FUT-8239). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timelineInkCases } from './timeline-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Timeline } from '../Timeline.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { CONTRAST_SETTINGS, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';

timelineInkCases({
  Timeline,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: (glyph) => glyph.getAttribute('fill') ?? getComputedStyle(glyph).backgroundColor,
});

it.each(CONTRAST_SETTINGS)('the action of an entry reads on the violet sweep, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = settingTheme(mode, text, nonText);
  render(
    <UiProvider theme={theme}>
      <Timeline items={[{ id: 'a', title: 'Sent', timestamp: 'Now', action: { label: 'Track', onClick: () => {} } }]} variant="detailed" animated={false} />
    </UiProvider>,
  );
  const label = screen.getByText('Track');
  const { color } = getComputedStyle(label);
  expect(exactSeen(color, getComputedStyle(label.parentElement!).backgroundColor)).toBeGreaterThanOrEqual(text);
  expect(color).toBe('rgb(255, 255, 255)');
});
