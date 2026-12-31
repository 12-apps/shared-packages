/**
 * EACH STATE'S INK REACHES ITS PART OF THE ALERT (FUT-4506, FUT-8233).
 *
 * What each ink reads at is `tokens/__tests__/notice.test.ts`; this holds the sheet: the root carries the words'
 * ink, the icon and the close button their own, and a state writes only what it changes. jsdom resolves no
 * `:hover`, so the rules are read as they are emitted.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { alertNotice, type Notice, type NoticeInks } from '../../../../tokens/notice';
import { createUiTheme } from '../../../../tokens/theme';
import { blocksFor } from '../../__tests__/pointer-states.helpers';
import { Alert } from '../Alert';
import { ALERT_CLOSE_CLASS, pointerInkStyles } from '../Alert.ink';

const ICON = '& > .MuiAlert-icon';
const CLOSE = `& .${ALERT_CLOSE_CLASS}`;
const inks = (word: string, mark: string, close: string): NoticeInks => ({ word, quiet: word, mark, close, control: word });
const notice = (rest: NoticeInks, hover: NoticeInks, press: NoticeInks): Pick<Notice, 'inks'> => ({ inks: { rest, hover, press } });

describe('the rules of the pointer states', () => {
  const calm = inks('#111111', '#222222', '#333333');

  it('writes every part at rest, and nothing under a pointer where no ink moves', () => {
    const { rest, hover, press } = pointerInkStyles(notice(calm, calm, calm));
    expect(rest).toMatchObject({ color: '#111111', [ICON]: { color: '#222222' }, [CLOSE]: { color: '#333333' } });
    expect(hover).toEqual({});
    expect(press).toEqual({ [`${ICON}, ${CLOSE}`]: { transition: 'none' } });
  });

  it('writes only the parts whose ink moves', () => {
    const { hover, press } = pointerInkStyles(notice(calm, { ...calm, mark: '#444444' }, { ...calm, word: '#555555' }));
    expect(hover).toEqual({ [ICON]: { color: '#444444' } });
    // Back to the ink of rest on the press: a pressed alert is hovered too, and that rule has to be undone.
    expect(press).toMatchObject({ color: '#555555', [ICON]: { color: '#222222' } });
    expect(press).not.toHaveProperty(CLOSE);
  });
});

describe.each(['light', 'dark'] as const)('a rendered %s-mode Alert', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const colour = (testId: string): string => getComputedStyle(screen.getByTestId(testId)).color;
  const asRgb = (value: string): string => {
    const probe = document.createElement('i');
    probe.style.color = value;
    return probe.style.color;
  };

  it.each(['info', 'success', 'warning', 'danger', 'glass', 'gradient'] as const)("paints the %s variant's own inks", (variant) => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Alert variant={variant} title="t" description="d" closable closeLabel="Fechar" data-testid="a" />
      </ThemeProvider>,
    );
    const role = variant === 'glass' || variant === 'gradient' ? 'info' : variant;
    const { rest } = alertNotice(theme, { variant, role: role === 'danger' ? theme.palette.error : theme.palette[role] }).inks;
    expect(colour('a')).toBe(asRgb(rest.word));
    expect(colour('a-icon')).toBe(asRgb(rest.mark));
    // jsdom reads the button's own `inherit`, which comes later in the sheet, over the more specific rule of the root.
    const sheet = Array.from(document.querySelectorAll('style')).map((el) => el.textContent ?? '').join('\n').replace(/\s/gu, '');
    expect(sheet).toContain(`.${ALERT_CLOSE_CLASS}{color:${rest.close.replace(/\s/gu, '')};`);
    unmount();
  });

  it('tints a gradient toward black, which moves away from its white ink by night', () => {
    const { shade } = alertNotice(theme, { variant: 'gradient', role: theme.palette.info });
    expect([shade.hover, shade.press].every((tint) => tint.startsWith('rgba(0, 0, 0'))).toBe(true);
  });
});

it("leaves a host's own ink on the root alone under a pointer", () => {
  const theme = createTheme({
    ...muiThemeOptionsFrom(createUiTheme()),
    components: { MuiAlert: { styleOverrides: { root: { '&&': { color: '#3d2a00', backgroundColor: '#f4ead8' } } } } },
  });
  const { getByText, unmount } = render(
    <ThemeProvider theme={theme}>
      <Alert variant="info" title="Título" description="Descrição" />
    </ThemeProvider>,
  );
  // The description says no colour of its own, so the host's reaches it.
  const own = Array.from(document.querySelectorAll('style')).map((el) => el.textContent ?? '').join('\n');
  const { word } = alertNotice(theme, { variant: 'info', role: theme.palette.info }).inks.hover;
  expect(own).toContain('#3d2a00');
  expect(getByText('Descrição').getAttribute('style') ?? '').not.toContain('color');
  expect(blocksFor(own, ':hover').filter((block) => block.includes('inset') && block.replace(/\s/gu, '').split(';').includes(`color:${word.replace(/\s/gu, '')}`))).toEqual([]);
  unmount();
});
