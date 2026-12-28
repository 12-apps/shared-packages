import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { describeScheduleOnAGround, type ScheduleParts } from './schedule-on-a-ground.suite';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { cardGradient } from '../../../layout/Card/Card.gradient';
import { Chip } from '../../Chip/Chip';
import { DayRuler } from '../../DayRuler/DayRuler';
import { ScheduleGrid } from '../ScheduleGrid';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>{children}</ThemeProvider>
);

const painted = (theme: UiTheme): readonly string[] =>
  cardGradient(theme, [theme.palette.primary, theme.palette.secondary], true).grounds;

/** As written to the page, for jsdom drops a gradient it cannot read. */
const hatch = (band: HTMLElement): string => {
  const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  const rule = Array.from(band.classList, (name) => css.split(`.${name}{`)[1]?.split('}')[0] ?? '').join('');
  return rule.split(';').filter((line) => line.startsWith('background')).join();
};

describeScheduleOnAGround('web', { painted, hatch, Box, Card, Chip, DayRuler, ScheduleGrid, Provider } as unknown as ScheduleParts);

/** The header paints the page's ground across the Card, so today's name in it is the page's too. */
describe("today's name in the header", () => {
  it.each(['light', 'dark'] as const)('is the page\'s own on a gradient Card, %s', (mode) => {
    const theme = createUiTheme({ mode });
    const grid = <ScheduleGrid columns={[{ label: 'Today', today: true }]} groups={[]} cell={() => ({ blocks: [] })} />;
    const ink = (): string => getComputedStyle(screen.getByText('Today')).color;
    const { unmount } = render(<Provider theme={theme}>{grid}</Provider>);
    const page = ink();
    unmount();
    render(<Provider theme={theme}><Card variant="gradient" interactive>{grid}</Card></Provider>);
    expect(ink()).toBe(page);
  });
});

/** In a narrow pane the names are pinned over the days on the page's own ground, and their Chips are the page's there. */
describe('the Chips of a pinned name', () => {
  const chip = 'rule';
  const grid = (
    <ScheduleGrid
      columns={[{ label: 'Today' }]}
      groups={[{ rows: [{ id: 'a', label: 'Ana', chips: <Chip label={chip} variant="outlined" color="warning" /> }] }]}
      cell={() => ({ blocks: [] })}
    />
  );
  const ink = (): string => getComputedStyle(screen.getByText(chip)).color;

  it.each(['light', 'dark'] as const)('are the page ones on a gradient Card, %s', (mode) => {
    const theme = createUiTheme({ mode });
    const inCard = <Provider theme={theme}><Card variant="gradient" interactive>{grid}</Card></Provider>;
    const { unmount } = render(<Provider theme={theme}>{grid}</Provider>);
    const page = ink();
    unmount();
    const wide = render(inCard);
    expect(ink()).not.toBe(page);
    wide.unmount();
    // What the container query writes, which jsdom does not read.
    render(<><style>{'[data-sg-corner] { position: sticky !important }'}</style>{inCard}</>);
    expect(ink()).toBe(page);
  });
});
