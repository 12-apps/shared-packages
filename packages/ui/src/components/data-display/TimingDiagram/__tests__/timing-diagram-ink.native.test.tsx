/** A timing diagram reads at the contrast the theme declares, on native (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { timingDiagramInkCases } from './timing-diagram-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { TimingDiagram } from '../TimingDiagram.native';
import { PT_BR_TIMING_DIAGRAM_COPY as copy } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { CONTRAST_SETTINGS, pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { seenIn } from '../../../../tokens/__tests__/seen-in';

/** jsdom lays nothing out: the plot is told it is wide enough for every time. */
vi.mock('../../../layout/WidthQuery/useMeasure.native', () => ({ useMeasure: () => ({ measureProps: {}, width: 2000 }) }));

timingDiagramInkCases({ TimingDiagram, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

it.each(CONTRAST_SETTINGS)('the explanation of a pressed bar reads, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = settingTheme(mode, text, nonText);
  render(
    <UiProvider theme={theme}>
      <TimingDiagram copy={copy} data={{ dns: 100, total: 100 }} animated={false} />
    </UiProvider>,
  );
  fireEvent.click(screen.getByTestId('timing-segment-dns'));
  expect(seenIn(screen.getByTestId('timing-tooltip').firstElementChild!, pagesOf(theme))).toBeGreaterThanOrEqual(text);
});
