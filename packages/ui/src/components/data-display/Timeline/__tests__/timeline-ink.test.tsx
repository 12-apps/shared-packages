/** A timeline reads at the contrast the theme declares, on the web (FUT-8239). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timelineInkCases } from './timeline-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Timeline } from '../Timeline';
import { UiProvider } from '../../../../provider/UiProvider';
import { CONTRAST_SETTINGS, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';

timelineInkCases({
  Timeline,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: (glyph) => getComputedStyle(glyph).color,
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
  expect(ends).toHaveLength(2);
  for (const end of ends) expect(exactSeen(color, end)).toBeGreaterThanOrEqual(text);
  expect(color).toBe('rgb(255, 255, 255)');
});
