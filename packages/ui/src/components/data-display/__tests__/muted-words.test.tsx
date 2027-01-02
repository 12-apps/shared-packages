import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AROUND, expectMuted, MUTED, mutedWordCases } from './muted-words.cases';
import { expectRead, groundsOf, THEMES } from '../../layout/__tests__/pointed-parts-contrast.cases';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { paintedBy } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { categoryDescriptionSx, closeButtonSx, stepLabelSx } from '../../feedback/SequenceResolver/SequenceResolver.styles';
import { Dashboard } from '../../layout/Dashboard/Dashboard';
import { DashboardFilterToggle, DashboardInfo, DashboardSettings } from '../../layout/Dashboard/DashboardParts';
import { Fact, Ledger, TagList } from '../CardKit/list-card-parts';
import { EmptyState } from '../EmptyState/EmptyState';
import { ErrorState } from '../ErrorState/ErrorState';
import { LoadingState } from '../LoadingState/LoadingState';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding';
import { deltaToneColor } from '../StatCard/stat-card-delta';

afterEach(() => {
  cleanup();
  clearStyles();
});

mutedWordCases(
  'web',
  (theme, part, around) => {
    render(
      <FreshStyles>
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box {...around} dataTestId="around">{part}</Box>
        </ThemeProvider>
      </FreshStyles>,
    );
  },
  {
    LoadingState: <LoadingState message={MUTED} />,
    'LoadingState, as a skeleton': <LoadingState variant="skeleton" message={MUTED} />,
    EmptyState: <EmptyState title="t" description={MUTED} />,
    'EmptyState, its help link': <EmptyState title="t" helpLink={{ label: MUTED, href: '#' }} />,
    ErrorState: <ErrorState title="t" message={MUTED} />,
    SectionOnboarding: <SectionOnboarding status="configured" title="t" configuredSummary={MUTED} startLabel="s" editLabel="e" collapseLabel="c" />,
    Fact: <Fact label={MUTED} value="1" />,
    Ledger: <Ledger lines={[{ label: 'l', value: MUTED }]} total={{ label: 't', value: '1' }} />,
    TagList: <TagList items={[MUTED]} empty="none" />,
  },
);

it.each(THEMES)('writes the muted words of a sequence and of a figure that did not move, %s', (_name, theme) => {
  const page = [theme.palette.background.default, theme.palette.background.paper];
  const inkOf = (sx: unknown): string => (sx as { color: (theme: UiTheme) => string }).color(theme);
  for (const sx of [stepLabelSx, closeButtonSx(true), categoryDescriptionSx]) expectRead(theme, 'text', inkOf(sx), page);
  expectRead(theme, 'text', inkOf(categoryDescriptionSx), page, [theme.palette.action.hover]);
  // The figure stands on its own card, whatever lies around that.
  for (const around of [theme, paintedBy(theme, { own: [theme.palette.danger.main] })]) expect(deltaToneColor('neutral', around)).toBe(deltaToneColor('neutral', theme));
  expectRead(theme, 'text', deltaToneColor('neutral', theme), page);
});

it.each(THEMES)('writes the summary of a dashboard on its own paper, whatever its button stands on, %s', (_name, theme) => {
  for (const around of AROUND) {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...around}><Dashboard><DashboardInfo title="t" ariaLabel="about">{MUTED}</DashboardInfo></Dashboard></Box>
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'about' }));
    for (const word of [MUTED, 't']) expectRead(theme, 'text', getComputedStyle(screen.getByText(word)).color, [theme.palette.background.paper]);
    cleanup();
  }
});

it.each(THEMES)('draws the filter button of a dashboard so that it shows while the filters do, %s', (_name, theme) => {
  for (const around of AROUND) {
    render(
      <FreshStyles>
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box {...around} dataTestId="around"><Dashboard><DashboardFilterToggle hideLabel="filters" showLabel="show" /></Dashboard></Box>
        </ThemeProvider>
      </FreshStyles>,
    );
    const shown = screen.getByRole('button', { name: 'filters' });
    expectRead(theme, 'nonText', getComputedStyle(shown).color, groundsOf(theme, screen.getByTestId('around'), 'bg' in around), [getComputedStyle(shown).backgroundColor]);
    cleanup();
  }
});

it.each(THEMES)('draws the icon buttons of a dashboard in a mark that reads on what it stands on, %s', (_name, theme) => {
  for (const around of AROUND) {
    render(
      <FreshStyles>
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box {...around} dataTestId="around">
            <Dashboard defaultFiltersVisible={false}>
              <DashboardInfo title="t" ariaLabel="about">a</DashboardInfo>
              <DashboardFilterToggle hideLabel="filters" showLabel="filters" />
              <DashboardSettings title="t" closeLabel="c" ariaLabel="settings">a</DashboardSettings>
              <DashboardSettings ariaLabel="route" href="#" />
            </Dashboard>
          </Box>
        </ThemeProvider>
      </FreshStyles>,
    );
    const parts = [...screen.getAllByRole('button'), screen.getByRole('link')];
    expect(parts.map((part) => part.getAttribute('aria-label'))).toEqual(['about', 'filters', 'settings', 'route']);
    for (const part of parts) expectMuted(theme, 'nonText', getComputedStyle(part).color, around);
    cleanup();
  }
});
