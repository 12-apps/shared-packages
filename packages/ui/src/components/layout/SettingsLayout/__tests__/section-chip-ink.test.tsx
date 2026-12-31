/**
 * The open chip's ink keeps AA on its 12% wash (FUT-6400): `primary.main` there measured 3.87:1 at 13px on a
 * brand's red. Light mode takes the darker step, night the lighter one, as the rail's active row does.
 */
import { alpha, createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SettingsSectionChips } from '../SettingsSectionChips';
import { statusWordColor, statusWordSurfaces } from '../SettingsStatusMarker';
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

describe('the down chip word (FUT-9525)', () => {
  const DOWN: SettingsNavItem[] = [
    { id: 'branding', label: 'Perfil e marca', href: '#/config/branding', status: 'ok' },
    { id: 'domains', label: 'Domínios', href: '#/config/domains', status: 'down', statusText: 'Parou' },
  ];

  it.each(['light', 'dark'] as const)('is inked in the red word ink, never the amber one, in %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    render(
      <ThemeProvider theme={theme}>
        <SettingsSectionChips items={DOWN} activeItemId="branding" ariaLabel="Configuração" linkComponent="a" testIdPrefix="settings" />
      </ThemeProvider>,
    );
    const word = screen.getByTestId('settings-chip-status-text-domains');
    expect(word).toHaveTextContent(/^Parou$/u);
    const red = statusWordColor(theme, 'error').toLowerCase().replace(/\s+/gu, '');
    const amber = statusWordColor(theme, 'warning').toLowerCase().replace(/\s+/gu, '');
    expect(red).not.toBe(amber);
    expect(styleTextOf(word)).toContain(`color:${red}`);
    expect(styleTextOf(word)).not.toContain(`color:${amber}`);
    // The word follows the label after a middle dot, drawn before it, so "Domínios · Parou" reads as one chip.
    expect(styleTextOf(word)).toMatch(/::before\{content:"·"/u);
    // The chip sits on the soft error fill, the surface the red ink was stepped against, with a half-strength red border.
    const norm = (value: string) => value.toLowerCase().replace(/\s+/gu, '');
    const errorFill = statusWordSurfaces(theme, 'error')[1] ?? '';
    expect(errorFill).not.toBe(statusWordSurfaces(theme, 'warning')[1]);
    const chipCss = styleTextOf(screen.getByTestId('settings-chip-domains'));
    expect(chipCss).toContain(`background-color:${norm(errorFill)}`);
    expect(chipCss).toContain(`border:1pxsolid${norm(alpha(theme.palette.error.main, 0.5))}`);
    // A chip with no word draws no word element at all: the branding chip is there, with its marker, and no word.
    const branding = screen.getByTestId('settings-chip-branding');
    expect(branding).toBeInTheDocument();
    expect(within(branding).getByTestId('settings-chip-status-branding')).toBeInTheDocument();
    expect(within(branding).queryAllByTestId('settings-chip-status-text-branding')).toHaveLength(0);
  });
});
