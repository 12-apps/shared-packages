/** A timing diagram reads at the contrast the theme declares, on the web (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timingDiagramInkCases } from './timing-diagram-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { TimingDiagram } from '../TimingDiagram';
import { PT_BR_TIMING_DIAGRAM_COPY as copy } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider';
import { CONTRAST_SETTINGS, pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { seenIn } from '../../../../tokens/__tests__/seen-in';

timingDiagramInkCases({ TimingDiagram, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

it.each(CONTRAST_SETTINGS)('the explanation of a bar reads, %s, words at %s and marks at %s', async (mode, text, nonText) => {
  const theme = settingTheme(mode, text, nonText);
  render(
    <UiProvider theme={theme}>
      <TimingDiagram copy={copy} data={{ dns: 100, total: 100 }} animated={false} />
    </UiProvider>,
  );
  fireEvent.mouseOver(screen.getByTestId('timing-segment-dns'));
  const bubble = (await screen.findByText(`${copy.dns}: 100ms`)).closest('.MuiTooltip-tooltip')!;
  expect(seenIn(bubble, pagesOf(theme))).toBeGreaterThanOrEqual(text);
});
