/**
 * The open chip's ink keeps AA on its 12% wash (FUT-6400): `primary.main` there measured 3.87:1 at 13px on a
 * brand's red. Light mode takes the darker step, night the lighter one, as the rail's active row does.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { blend } from '../../../../tokens/color';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { SettingsRailItem } from '../SettingsLayout.items';
import { openInk } from '../SettingsLayout.styles';
import { SettingsSectionChips } from '../SettingsSectionChips';
import type { SettingsNavItem } from '../SettingsLayout.types';
import { tintOf } from '../../../../tokens/declared-role';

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

/** A seed whose `main` moves to hold its label: its wash stays the brand's own (FUT-8028). */
describe('the open section ink on a theme that moves its primary', () => {
  const inkOf = (testId: string): string => {
    const found = /(?:^|[;{])color:([^;}]+)/u.exec(styleTextOf(screen.getByTestId(testId)));
    if (!found?.[1]) throw new Error(`no color rule on ${testId}`);
    return found[1];
  };
  const lowest = (theme: Theme, ink: string, wash: number): number =>
    Math.min(...[theme.palette.background.default, theme.palette.background.paper].map((page) => exactSeen(ink, blend(page, tintOf(theme.palette.primary), wash))));

  it('holds the text ratio on the hovered row, where the dark step does not', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', palette: { primary: '#ff00ff' } })));
    expect(lowest(theme, theme.palette.primary.dark, 0.18)).toBeLessThan(4.5);
    render(
      <ThemeProvider theme={theme}>
        <SettingsRailItem atIndex={false} item={ITEMS[0]!} active linkComponent="a" testIdPrefix="settings" variant="switcher" breakpoint="md" />
      </ThemeProvider>,
    );
    const ink = inkOf('settings-item-branding');
    expect(lowest(theme, ink, 0.12)).toBeGreaterThanOrEqual(4.5);
    expect(lowest(theme, ink, 0.18)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('holds a declared 7 on the open chip, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 }, palette: { primary: '#0E9F6E' } })));
    render(
      <ThemeProvider theme={theme}>
        <SettingsSectionChips items={ITEMS} activeItemId="branding" ariaLabel="Configuração" linkComponent="a" testIdPrefix="settings" />
      </ThemeProvider>,
    );
    expect(lowest(theme, inkOf('settings-chip-branding'), 0.12)).toBeGreaterThanOrEqual(7);
  });

  it.each(['light', 'dark'] as const)('leaves the default theme on its own step, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    expect(openInk(theme, [0.12, 0.18])).toBe(mode === 'dark' ? theme.palette.primary.light : theme.palette.primary.dark);
  });
});
