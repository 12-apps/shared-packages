/**
 * THE GRID DRAWS EACH BLOCK'S BREAK FOR THAT BLOCK'S OWN TONE, ON THE WEB (FUT-8238).
 *
 * The rule itself is measured in `break-under-words.test.ts`. Here it is read from the stylesheet of the mounted grid.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { ScheduleGrid } from '../ScheduleGrid';
import { BODY_TONES, DEFAULT, SIGNAL_TONES, solvedThemes, SPAN, TONES } from './break-under-words.fixture';

/** Every rule the mounted element's own classes carry. */
const rulesOf = (element: HTMLElement): string =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => [...element.classList].some((name) => text.startsWith(`.${name}`)))
    .join('\n');

it.each(['light', 'dark'] as const)('hatches the padding alone of the tones whose ink does not read on the hatch, %s', (mode) => {
  const [theme] = solvedThemes(mode, DEFAULT);
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme!))}>
      <ScheduleGrid
        columns={[{ label: 'Seg' }]}
        groups={[{ title: 'Tons', rows: TONES.map((tone) => ({ id: tone, label: tone })) }]}
        cell={(row) => ({ blocks: TONES.filter((tone) => tone === row).map((tone) => ({ id: tone, label: '11:00–19:00', tone, breakSpan: SPAN })) })}
        aria-label="Escala"
        dataTestId="sg"
      />
    </ThemeProvider>,
  );
  const inStrips = TONES.filter((tone) => /::before/.test(rulesOf(screen.getByTestId(`sg-break-${tone}`))));
  expect(inStrips).toEqual(SIGNAL_TONES);
  for (const tone of BODY_TONES) expect(rulesOf(screen.getByTestId(`sg-break-${tone}`)), tone).toContain('position: absolute');
});
