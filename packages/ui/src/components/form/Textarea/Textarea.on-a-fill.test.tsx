/** Inside a filled `Box`, what a `Textarea` draws on the glass it paints: the line of an error under the pointer, the icons of the toolbar and the count of the characters (FUT-8240). */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Textarea } from './index';
import { HOVER_PAPER } from './Textarea.styles';
import { toolbarButtonStyles, toolbarStyles } from './Textarea.toolbar.styles';
import { CharacterCount } from './TextareaCharacterCount';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { alpha } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#1B263B', '#6366F1', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);

describe.each(CASES)('in a Box filled with $bg, $mode, $primary', ({ mode, primary, bg }) => {
  const theme: Theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) })));
  const inBox = (part: React.ReactElement) => render(<ThemeProvider theme={theme}><Box bg={bg} dataTestId="fill">{part}</Box></ThemeProvider>);
  const fillDrawn = (): string => paintedOver([getComputedStyle(screen.getByTestId('fill')).backgroundColor], [theme.palette.background.paper])[0] ?? '';

  it.each([10, 85, 101])('the count of the characters reads on its pane, %s of 100', (count) => {
    inBox(<CharacterCount limit={100} count={count} />);
    const { color, backgroundColor } = getComputedStyle(screen.getByText(`${count}/100`));
    for (const ground of paintedOver([backgroundColor], [fillDrawn()])) expect(exactSeen(color, ground)).toBeGreaterThanOrEqual(4.495);
  });

  it.each([false, true])('a label on its own glass reads on the pane drawn, error %s', (error) => {
    inBox(<Textarea glassLabel error={error} label="Note" />);
    const { color, backgroundColor } = getComputedStyle(screen.getByText('Note'));
    const bare = fillDrawn();
    const pane = paintedOver([backgroundColor], [bare])[0] ?? '';
    expect(pane).not.toBe(bare);
    expect(exactSeen(color, pane)).toBeGreaterThanOrEqual(4.495);
  });

  it('the icons of a glass toolbar read on it', () => {
    inBox(<span />);
    const inside = wordsAsTyped(theme, fillDrawn());
    const styles = toolbarStyles({ theme: inside, glass: true });
    const pane = paintedOver([String(styles.background)], [fillDrawn()]);
    const active = paintedOver([String(toolbarButtonStyles({ theme: inside, active: true }).backgroundColor)], pane);
    for (const ground of pane) expect(exactSeen(String(Reflect.get(styles, '--rich-icon')), ground)).toBeGreaterThanOrEqual(4.495);
    for (const ground of active) expect(exactSeen(String(Reflect.get(styles, '--rich-icon-on')), ground)).toBeGreaterThanOrEqual(4.495);
  });

  it('the line of an error under the pointer stands out from the fill and from its paper, or no less than the colour of the role', () => {
    inBox(<Textarea error placeholder="Notes" />);
    const field = screen.getByPlaceholderText('Notes');
    const [, line = ''] = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter(({ cssText }) => Array.from(field.classList).some((name) => cssText.startsWith(`.${name}:hover`)))
      .map(({ cssText }) => /border-color: ([^;]+);/.exec(cssText))
      .find(Boolean) ?? [];
    const { palette } = theme;
    const inside = paintedOver([alpha(palette.background.paper, HOVER_PAPER)], [fillDrawn()]);
    for (const ground of [fillDrawn(), ...inside]) expect(exactSeen(line, ground)).toBeGreaterThanOrEqual(Math.min(3, exactSeen(palette.error.dark, ground)) - 0.005);
  });
});
