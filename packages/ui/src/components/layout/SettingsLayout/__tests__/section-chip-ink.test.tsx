/**
 * The open chip's ink keeps AA on its 12% wash (FUT-6400): `primary.main` there measured 3.87:1 at 13px on a
 * brand's red. Light mode takes the darker step, night the lighter one, as the rail's active row does.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SettingsSectionChips } from '../SettingsSectionChips';
import type { SettingsNavItem } from '../SettingsLayout.types';

const ITEMS: SettingsNavItem[] = [
  { id: 'branding', label: 'Perfil e marca', href: '#/config/branding' },
  { id: 'hours', label: 'Horários', href: '#/config/hours' },
];

function styleTextOf(el: HTMLElement): string {
  const classes = Array.from(el.classList);
  return Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try {
        return Array.from(sheet.cssRules);
      } catch {
        return [];
      }
    })
    .filter((rule) => classes.some((cls) => rule.cssText.includes(`.${cls}`)))
    .map((rule) => rule.cssText)
    .join('')
    .replace(/\s+/gu, '')
    .toLowerCase();
}

function chips(mode: 'light' | 'dark') {
  const theme = createTheme({ palette: { mode } });
  render(
    <ThemeProvider theme={theme}>
      <SettingsSectionChips items={ITEMS} activeItemId="branding" ariaLabel="Configuração" linkComponent="a" testIdPrefix="settings" />
    </ThemeProvider>,
  );
  return theme;
}

describe('the open chip ink', () => {
  it('is the primary dark step in light mode, and the resting chip keeps text.secondary', () => {
    const theme = chips('light');
    expect(styleTextOf(screen.getByTestId('settings-chip-branding'))).toContain(`color:${theme.palette.primary.dark.toLowerCase()}`);
    expect(styleTextOf(screen.getByTestId('settings-chip-hours'))).toContain(`color:${theme.palette.text.secondary.toLowerCase().replace(/\s+/gu, "")}`);
  });

  it('is the primary light step at night', () => {
    const theme = chips('dark');
    expect(styleTextOf(screen.getByTestId('settings-chip-branding'))).toContain(`color:${theme.palette.primary.light.toLowerCase()}`);
  });
});
