/** Every colour of an `Avatar`, at the ratio its theme declares (FUT-8236). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { glassOf, paneOf } from '../../../../tokens/glass';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { emittedCss } from '../../../layout/SettingCard/__tests__/emitted-css';
import { Avatar } from '../Avatar';
import { avatarAccent, avatarErrorPaint, avatarRole as nativeRole, LOADING_OVERLAY, spinnerMark, statusColor } from '../Avatar.metrics';
import { avatarPaint } from '../Avatar.paint';

const COLORS = ['primary', 'secondary', 'neutral', 'success', 'warning', 'info', 'danger'] as const;
const STATUSES = ['online', 'offline', 'away', 'busy'] as const;
const LEVELS = [
  { text: 4.5, nonText: 3 },
  { text: 7, nonText: 4.5 },
];
const BRANDS = [undefined, '#fdf3d8', '#1b2a4a'];
const cases = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) =>
    BRANDS.map((main) => {
      const ui = createUiTheme({ mode, contrast, ...(main ? { palette: { primary: { main } } } : {}) });
      return [`${mode} at ${contrast.text}, brand ${main ?? 'default'}`, { ui, mui: createTheme(muiThemeOptionsFrom(ui)), ...contrast }] as const;
    }),
  ),
);

/** Every colour that is not a brand's: a brand stays as the store typed it. */
const HELD = COLORS.slice(2);

describe.each(cases)('an Avatar reads, %s', (_name, { ui, mui, text, nonText }) => {
  const { paper } = ui.palette.background;

  it('in its words, on both platforms, the grey and each status on a ground of its own', () => {
    const grounds = new Set<string>();
    for (const color of HELD) {
      const web = avatarPaint(mui, color);
      const native = avatarAccent(ui, color);
      expect(worstRatio(web.words, [web.ground], text), `${color} web`).toBeGreaterThanOrEqual(text);
      expect(worstRatio(native.contrastText, [native.main], text), `${color} native`).toBeGreaterThanOrEqual(text);
      grounds.add(web.ground);
    }
    expect(grounds.size).toBe(5);
  });

  it('in the initials of a portrait that failed', () => {
    const { main, contrastText } = ui.palette.danger;
    const { fill, ink } = avatarErrorPaint(ui, main, contrastText);
    expect(worstRatio(ink, [fill], text)).toBeGreaterThanOrEqual(text);
  });

  it('in the disc itself against the page, a failed portrait too: a colour stepped under its words is not lost on the page', () => {
    const { danger } = ui.palette;
    for (const color of HELD) {
      expect(worstRatio(avatarPaint(mui, color).ground, [paper], nonText), `${color} web`).toBeGreaterThanOrEqual(nonText);
      expect(worstRatio(avatarAccent(ui, color).main, [paper], nonText), `${color} native`).toBeGreaterThanOrEqual(nonText);
    }
    expect(worstRatio(avatarErrorPaint(ui, danger.main, danger.contrastText).fill, [paper], nonText)).toBeGreaterThanOrEqual(nonText);
  });

  it('in its status dot, on the ring of paper round it', () => {
    for (const status of STATUSES) expect(worstRatio(statusColor(ui, status), [paper], nonText), status).toBeGreaterThanOrEqual(nonText);
  });

  it('in the spinner over its disc and past its edge', () => {
    const glass = glassOf(paneOf(paper, LOADING_OVERLAY.paperAlpha));
    for (const color of COLORS) {
      const disc = avatarAccent(ui, color).main;
      const mark = spinnerMark(ui, ui.palette.primary, disc);
      expect(worstRatio(mark, paintedOver([glass], [paper, disc]), nonText), color).toBeGreaterThanOrEqual(nonText);
    }
  });

  it('in its focus ring, solid on the page and the paper', () => {
    for (const color of COLORS) {
      const { unmount } = render(
        <ThemeProvider theme={mui}>
          <Avatar fallback="AB" color={color} onClick={() => undefined} dataTestId="a" />
        </ThemeProvider>,
      );
      const [, ring = ''] = /focus-visible\s*\{[^}]*outline:\s*[\d.]+rem solid ([^;}]+)/.exec(emittedCss(screen.getByTestId('a'))) ?? [];
      expect(ring, color).not.toBe('');
      expect(worstRatio(ring, [paper, mui.palette.background.default], nonText), color).toBeGreaterThanOrEqual(nonText);
      unmount();
    }
  });

  it('names the same role on native for a glow', () => {
    for (const color of COLORS.slice(3)) expect(nativeRole(ui, color).main).toBe(ui.palette[color as 'success'].main);
  });
});
