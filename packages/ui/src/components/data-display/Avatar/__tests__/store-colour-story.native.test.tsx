/** The same story in the native Storybook: the native Avatar paints the store's colours (FUT-9320). */
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import meta, { StoreColour } from '../Avatar.stories';

const Story = composeStory(StoreColour, meta);

it.each(['light', 'dark'] as const)('paints the two store colours in %s, under one ink', (mode) => {
  render(<UiProvider theme={createUiTheme({ mode })}><Story /></UiProvider>);
  const fills = screen.getAllByLabelText('Avatar').map((avatar) => getComputedStyle(avatar).backgroundColor);
  expect(fills).toHaveLength(3);
  expect(fills.slice(1)).toEqual(['rgb(180, 40, 40)', 'rgb(20, 110, 80)']);
  expect(fills[0]).not.toBe(fills[1]);
  const inks = screen.getAllByText('PS').map((initials) => getComputedStyle(initials).color);
  expect(new Set(inks).size).toBe(1);
});
