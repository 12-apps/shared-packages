import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AROUND, expectMuted, MUTED, mutedWordCases } from './muted-words.cases';
import { expectRead, THEMES } from '../../layout/__tests__/pointed-parts-contrast.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';
import { categoryDescriptionStyle, secondaryTextStyle, stepLabelStyle } from '../../feedback/SequenceResolver/SequenceResolver.look.native';
import { Dashboard } from '../../layout/Dashboard/Dashboard.native';
import { DashboardInfo } from '../../layout/Dashboard/DashboardParts.native';
import { EmptyState } from '../EmptyState/EmptyState.native';
import { ErrorState } from '../ErrorState/ErrorState.native';
import { LoadingState } from '../LoadingState/LoadingState.native';
import { Progress } from '../Progress/Progress.native';
import { timedBarStyle } from '../Progress/Progress.look.native';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding.native';

afterEach(cleanup);

mutedWordCases(
  'native',
  (theme, part, around) => {
    render(
      <UiProvider theme={theme}>
        <Box {...around} testID="around">{part}</Box>
      </UiProvider>,
    );
  },
  {
    LoadingState: <LoadingState message={MUTED} />,
    'LoadingState, as a skeleton': <LoadingState variant="skeleton" message={MUTED} />,
    EmptyState: <EmptyState title="t" description={MUTED} />,
    'EmptyState, its help link': <EmptyState title="t" helpLink={{ label: MUTED, href: '#' }} />,
    ErrorState: <ErrorState title="t" message={MUTED} />,
    'Progress, a dial': <Progress variant="circular" value={30} showLabel label={MUTED} />,
    SectionOnboarding: <SectionOnboarding status="configured" title="t" configuredSummary={MUTED} startLabel="s" editLabel="e" collapseLabel="c" />,
  },
);

it.each(THEMES)('writes the muted words of a sequence, and draws a bar while it is held, %s', (_name, theme) => {
  const page = [theme.palette.background.default, theme.palette.background.paper];
  for (const style of [stepLabelStyle, secondaryTextStyle, categoryDescriptionStyle]) expectRead(theme, 'text', String(style(theme).color), page);
  expectRead(theme, 'text', String(categoryDescriptionStyle(theme).color), page, [theme.palette.action.hover]);
  expect(timedBarStyle(theme, false)).not.toHaveProperty('backgroundColor');
  expectRead(theme, 'nonText', String(timedBarStyle(theme, true).backgroundColor), page);
});

it.each(THEMES)('writes the summary of a dashboard on its own paper, whatever its button stands on, %s', (_name, theme) => {
  for (const around of AROUND) {
    render(
      <UiProvider theme={theme}>
        <Box {...around}><Dashboard><DashboardInfo title="t" ariaLabel="about">{MUTED}</DashboardInfo></Dashboard></Box>
      </UiProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'about' }));
    for (const word of [MUTED, 't']) expectRead(theme, 'text', getComputedStyle(screen.getByText(word)).color, [theme.palette.background.paper]);
    cleanup();
  }
});

it.each(THEMES)('draws the information button of a dashboard in a mark that reads on what it stands on, %s', (_name, theme) => {
  for (const around of AROUND) {
    render(
      <UiProvider theme={theme}>
        <Box {...around} testID="around"><Dashboard><DashboardInfo title="t" ariaLabel="about">a</DashboardInfo></Dashboard></Box>
      </UiProvider>,
    );
    const ink = screen.getByRole('button', { name: 'about' }).querySelector('[fill]')?.getAttribute('fill') ?? '';
    expectMuted(theme, 'nonText', ink, around);
    cleanup();
  }
});
