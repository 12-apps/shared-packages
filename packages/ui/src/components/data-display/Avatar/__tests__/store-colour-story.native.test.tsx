/** The same story in the native Storybook: the native Avatar paints the store's colours (FUT-9320). */
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import meta, { StoreColour } from '../Avatar.stories';

const Story = composeStory(StoreColour, meta);

/** The ratio the eye gets: a see-through ink is laid on its ground first. */
const ratio = (ink: string, ground: string): number =>
  getContrastRatio(blend(ground, ink, decomposeColor(ink).values[3] ?? 1), ground);

it.each(['light', 'dark'] as const)('paints the four store colours in %s, each under initials at 4.5:1', (mode) => {
  render(<UiProvider theme={createUiTheme({ mode })}><Story /></UiProvider>);
  const fills = screen.getAllByLabelText('Avatar').map((avatar) => getComputedStyle(avatar).backgroundColor);
  expect(fills).toHaveLength(5);
  expect(fills.slice(1)).toEqual(['rgb(180, 40, 40)', 'rgb(20, 110, 80)', 'rgb(255, 212, 0)', 'rgb(233, 30, 99)']);
  expect(fills[0]).not.toBe(fills[1]);
  const inks = screen.getAllByText('PS').map((initials) => getComputedStyle(initials).color);
  expect(inks).toHaveLength(5);
  inks.forEach((ink, index) => expect(ratio(ink, fills[index] ?? '')).toBeGreaterThanOrEqual(4.5));
});
