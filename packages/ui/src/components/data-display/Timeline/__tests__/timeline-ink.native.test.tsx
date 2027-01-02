/** A timeline reads at the contrast the theme declares, on native (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timelineInkCases } from './timeline-ink.cases';
import { Icon } from '../../../../icons/Icon.native';
import { Box } from '../../../layout/Box/Box.native';
import { focusOn } from '../../RegionMap/__tests__/native-stage';
import { Timeline } from '../Timeline.native';
import { cardInk, dotInk } from '../Timeline.ink';
import { actionLook } from '../Timeline.styles.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { CONTRAST_SETTINGS, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { spelled } from '../../../../tokens/__tests__/painted';

timelineInkCases({
  Timeline,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  inkOf: (glyph) => glyph.getAttribute('fill') ?? getComputedStyle(glyph).backgroundColor,
  flat: true,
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
  const { backgroundColor } = getComputedStyle(label.parentElement!);
  expect(backgroundColor).toBe(spelled(actionLook(theme).fills[0]!));
  expect(exactSeen(color, backgroundColor)).toBeGreaterThanOrEqual(text);
  expect(color).toBe('rgb(255, 255, 255)');
});

const theme = settingTheme('light', 4.5, 3, '#ffe082');

it('draws an icon the host brings in the glyph of its dot', () => {
  render(
    <UiProvider theme={theme}>
      <Timeline items={[{ id: 'a', title: 'Sent', timestamp: 'Now', icon: <Icon name="CheckCircle" color="error" /> }]} animated={false} />
    </UiProvider>,
  );
  expect(screen.getByTestId('icon-CheckCircle').getAttribute('fill')).toBe(dotInk(theme, undefined, true).glyph);
});

it.each([
  ['the toggle', 0, (pressable: HTMLElement) => pressable, cardInk(theme).ring],
  ['the action', 1, (pressable: HTMLElement) => pressable.firstElementChild!, actionLook(theme).label],
])('rings %s in its own ink', async (_name, at, ringed, ring) => {
  render(
    <UiProvider theme={theme}>
      <Timeline items={[{ id: 'a', title: 'Sent', timestamp: 'Now', description: 'Out', action: { label: 'Track', onClick: () => {} } }]} variant="detailed" animated={false} />
    </UiProvider>,
  );
  fireEvent.keyDown(document.body, { key: 'Tab' });
  const pressable = screen.getAllByRole('button')[at]!;
  await focusOn(pressable);
  expect(getComputedStyle(ringed(pressable)).outlineColor).toBe(spelled(ring));
});
