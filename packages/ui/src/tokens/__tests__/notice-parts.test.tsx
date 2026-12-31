/** WHAT A NOTICE PAINTS NOWHERE ELSE HELD (FUT-8233): a full-strength description, no drawing on the DOM, a spinner, the overflow line of a Sonner stack. */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { Alert } from '../../components/data-display/Alert';
import { Banner } from '../../components/data-display/Banner';
import { SonnerProvider, type SonnerContextType, useSonner } from '../../components/feedback/Sonner';
import { Toast } from '../../components/feedback/Toast';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { sonnerNotice, toastNotice } from '../notice';
import { createUiTheme } from '../theme';

const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark', contrast: { text: 7 } })));
/** The same with a second ink too faint for the page, which the notice has to bring up. */
const faint = createTheme(theme, { palette: { text: { secondary: '#444444' } } });
const inTheme = (inside: React.ReactElement, on = theme) => render(<ThemeProvider theme={on}>{inside}</ThemeProvider>);

it('writes the description of an Alert at full strength, since a fade would lower the ink that was calculated', () => {
  inTheme(<Alert description="A message" />);
  expect(getComputedStyle(screen.getByText('A message')).opacity).not.toMatch(/^0/u);
});

it('keeps the calculated notice of a Banner off its element', () => {
  inTheme(<Banner title="A title" dismissLabel="Close" data-testid="banner" />);
  expect(screen.getByTestId('banner').getAttributeNames()).not.toContain('notice');
});

it('writes the overflow line of a Sonner stack in the ink held on the page', () => {
  const api: { current?: SonnerContextType } = {};
  const Capture = (): null => {
    api.current = useSonner();
    return null;
  };
  inTheme(<SonnerProvider dismissLabel="Close" hiddenCountLabel={(count) => `${count} more`}><Capture /></SonnerProvider>, faint);
  act(() => Array.from({ length: 7 }, (_, at) => at).forEach((at) => api.current?.toast(`toast ${at}`, { duration: 60_000 })));
  const probe = document.createElement('i');
  probe.style.color = sonnerNotice(faint, 'minimal', faint.palette.primary).inks.rest.quiet;
  expect(getComputedStyle(screen.getByText('2 more')).color).toBe(probe.style.color);
  expect(probe.style.color).not.toBe('rgb(68, 68, 68)');
});

it('turns the spinner of a promise toast in the mark of its notice', () => {
  inTheme(<Toast id="t" variant="promise" message="Saving" dataTestId="toast" />);
  const probe = document.createElement('i');
  probe.style.color = toastNotice(theme, theme.palette.info, false, theme.palette.primary.main).inks.rest.mark;
  expect(getComputedStyle(screen.getByRole('progressbar')).color).toBe(probe.style.color);
});
