/** The story whose page a host tints with MUI's theme, in the native Storybook, which mounts none. */
import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it, vi } from 'vitest';

import meta, { TintedPageGround } from '../SettingToggle.stories';

const Story = composeStory(TintedPageGround, meta);

it('opens with no MUI theme around it, its page tinted and nothing logged', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(<Story />);
  expect(logged).not.toHaveBeenCalled();
  logged.mockRestore();
  expect(screen.getAllByRole('switch')).toHaveLength(4);
  expect(screen.getByTestId('grounds')).toHaveStyle({ backgroundColor: '#fdf8f2' });
});

it.each([['light', '#fdf8f2'], ['dark', '#5e1113']] as const)('is tinted by the mode of the theme around it, as in the web Storybook (%s)', (mode, tint) => {
  render(<ThemeProvider theme={createTheme({ palette: { mode } })}><Story /></ThemeProvider>);
  expect(screen.getByTestId('grounds')).toHaveStyle({ backgroundColor: tint });
});
