/** The stories that stand a toggle on two grounds, in the native Storybook: each ground is the native theme's. */
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it, vi } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import meta, { Grounds, TintedPageGround } from '../SettingToggle.stories';

const OnTheme = composeStory(Grounds, meta);
const Tinted = composeStory(TintedPageGround, meta);

/** A theme whose page and paper are neither one colour nor MUI's own. */
const GROUND = {
  light: { default: '#eeeeee', paper: '#fafafa' },
  dark: { default: '#000000', paper: '#202020' },
};
const draw = (story: React.ReactElement, mode: 'light' | 'dark'): void => {
  render(<UiProvider theme={createUiTheme({ mode, palette: { background: GROUND[mode] } })}>{story}</UiProvider>);
};

it.each(['light', 'dark'] as const)('stands on the page and the paper of the theme, in %s', (mode) => {
  draw(<OnTheme />, mode);
  expect(screen.getAllByRole('switch')).toHaveLength(4);
  expect(screen.getByTestId('grounds')).toHaveStyle({ backgroundColor: GROUND[mode].default });
  expect(screen.getByTestId('ground-paper')).toHaveStyle({ backgroundColor: GROUND[mode].paper });
});

it.each([['light', '#fdf8f2'], ['dark', '#5e1113']] as const)('tints the page alone, by the mode of the theme, in %s', (mode, tint) => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  draw(<Tinted />, mode);
  expect(logged).not.toHaveBeenCalled();
  logged.mockRestore();
  expect(screen.getByTestId('grounds')).toHaveStyle({ backgroundColor: tint });
  expect(screen.getByTestId('ground-paper')).toHaveStyle({ backgroundColor: GROUND[mode].paper });
});
