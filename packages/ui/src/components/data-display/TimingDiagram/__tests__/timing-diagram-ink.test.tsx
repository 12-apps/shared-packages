/** A timing diagram reads at the contrast the theme declares, on the web (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { timingDiagramInkCases } from './timing-diagram-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { TimingDiagram } from '../TimingDiagram';
import { barGlow } from '../TimingDiagram.ink';
import { PT_BR_TIMING_DIAGRAM_COPY as copy } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider';
import { CONTRAST_SETTINGS, pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { paintedIn, spelled } from '../../../../tokens/__tests__/painted';
import { paintsOf, seenIn } from '../../../../tokens/__tests__/seen-in';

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

it.each(['light', 'dark'] as const)('a bar under the pointer glows deeper, in its own colour, %s', (mode) => {
  render(
    <UiProvider theme={settingTheme(mode, 4.5, 3)}>
      <TimingDiagram copy={copy} data={{ dns: 100, total: 100 }} animated={false} />
    </UiProvider>,
  );
  const bar = screen.getByTestId('timing-segment-dns');
  expect(paintedIn(bar, ':hover', 'box-shadow')).toBe(spelled(barGlow(paintsOf(bar)[0]!, 0.5)));
});
