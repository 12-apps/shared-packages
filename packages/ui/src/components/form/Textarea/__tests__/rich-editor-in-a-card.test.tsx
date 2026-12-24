import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { EN_US_RICH_EDITOR_TOOLBAR_COPY } from '../../../../en-US.form';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../../tokens/theme';
import { inkOf, seenUnder } from '../../../layout/Card/__tests__/own-ground-marks.suite';
import { Card } from '../../../layout/Card/Card';
import { TextareaRichEditor } from '../TextareaRichEditor';

/** What the rich editor paints, it stands on: its paper is the page's, its glass shows the Card (FUT-8028, R5-ui-10). */
describe.each((['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ mode, text }))))('the rich editor in a gradient Card, $mode at $text', ({ mode, text }) => {
  afterEach(cleanup);
  const ui = createUiTheme({ mode, contrast: { text } });
  const page = createTheme(muiThemeOptionsFrom(ui));
  const show = (glass: boolean, inCard = true) => {
    const editor = <TextareaRichEditor copy={EN_US_RICH_EDITOR_TOOLBAR_COPY} glass={glass} characterLimit={200} />;
    return render(<ThemeProvider theme={page}>{inCard ? <Card variant="gradient" interactive onClick={() => undefined}>{editor}</Card> : editor}</ThemeProvider>);
  };
  const parts = (): Record<string, Element> => ({
    words: screen.getByRole('textbox'),
    'a toolbar icon': screen.getByRole('button', { name: 'Bold' }),
    counter: screen.getByText(/\/200$/),
  });
  const inks = (): Record<string, string> => Object.fromEntries(Object.entries(parts()).map(([name, node]) => [name, inkOf(node)]));

  it('on its own paper: every ink is the one it has on the page', () => {
    show(false, false);
    const onPage = inks();
    cleanup();
    show(false);
    expect(inks()).toEqual(onPage);
  });

  it('on its glass: every ink reads on what shows through', () => {
    show(true);
    for (const [name, node] of Object.entries(parts())) {
      const seen = (ink: string): number => Math.min(...seenUnder(node, ui.palette.background.default).map((under) => exactSeen(ink, under)));
      // The counter's plate is most of the paper: the page's muted ink, a little under a theme's 7 where the Card shows.
      const asked = name === 'counter' ? Math.min(text, 5) : text;
      expect(seen(inkOf(node)), name).toBeGreaterThanOrEqual(Math.min(asked, Math.max(seen('#fff'), seen('#000'))) - 0.02);
    }
  });

  it('a field that turns to glass keeps the element the caret is in', () => {
    const at = (glass: boolean): React.ReactElement => <ThemeProvider theme={page}><TextareaRichEditor copy={EN_US_RICH_EDITOR_TOOLBAR_COPY} glass={glass} /></ThemeProvider>;
    const { rerender } = render(at(false));
    const field = screen.getByRole('textbox');
    rerender(at(true));
    expect(screen.getByRole('textbox')).toBe(field);
  });
});
