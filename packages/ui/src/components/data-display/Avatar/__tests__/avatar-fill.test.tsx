/** A background the store chose (`fill`), under initials that read on it (FUT-9320). */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { Avatar } from '../Avatar';

const STORE = 'rgb(180, 40, 40)';

class FailingImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => this.onerror?.());
  }
}

const look = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** The ratio the eye gets: a see-through ink is laid on its ground first. */
const ratio = ({ color, backgroundColor }: CSSStyleDeclaration): number =>
  getContrastRatio(blend(backgroundColor, color, decomposeColor(color).values[3] ?? 1), backgroundColor);

/** Every ground the sheets declare for an element, in order: a browser takes the last one it can read. */
function declaredGrounds(element: HTMLElement): string[] {
  const css = [...document.querySelectorAll('style')]
    .map((style) => style.textContent || [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join('\n'))
    .join('\n');
  const own = [...element.classList].flatMap((name) => [...css.matchAll(new RegExp(`\\.${name}\\{([^}]*)\\}`, 'g'))]);
  return own.flatMap(([, body = '']) => [...body.matchAll(/background-color:([^;]*)/g)].map(([, value = '']) => value));
}

describe('an Avatar on the store\'s own colour', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each(['light', 'dark'] as const)('in %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

    it.each([
      [STORE, 'a dark one'],
      ['rgb(255, 212, 0)', 'a light one'],
      ['rgb(233, 30, 99)', 'a mid one'],
      ['rgb(247, 215, 116)', 'a pale yellow'],
      ['rgb(210, 105, 30)', 'an orange'],
      ['rgb(122, 31, 61)', 'a wine red'],
      ['rgb(255, 255, 255)', 'white'],
    ])('paints %s, %s, under initials at 4.5:1', (fill) => {
      render(<ThemeProvider theme={theme}><Avatar fill={fill} dataTestId="store">PS</Avatar></ThemeProvider>);
      expect(look('store').backgroundColor).toBe(fill);
      expect(ratio(look('store'))).toBeGreaterThanOrEqual(4.5);
      expect(screen.getByTestId('store')).not.toHaveAttribute('fill');
    });

    it('keeps the ink of the accent where it reads, and where the colour cannot be calculated with', () => {
      render(
        <ThemeProvider theme={theme}>
          <Avatar dataTestId="plain">PS</Avatar>
          <Avatar fill={theme.palette.primary.main} dataTestId="same">PS</Avatar>
          <Avatar fill="rebeccapurple" dataTestId="named">PS</Avatar>
        </ThemeProvider>,
      );
      expect(look('same').color).toBe(look('plain').color);
      expect(look('named').color).toBe(look('plain').color);
    });
  });

  it('declares the ground of the accent before the fill, for a browser that cannot read the fill', () => {
    render(
      <>
        <Avatar dataTestId="plain">PS</Avatar>
        <Avatar fill="no-colour" dataTestId="store">PS</Avatar>
      </>,
    );
    const accent = declaredGrounds(screen.getByTestId('plain')).at(-1);
    expect(accent).toBeTruthy();
    expect(declaredGrounds(screen.getByTestId('store')).slice(-2)).toEqual([accent, 'no-colour']);
  });

  it('shows a failed image in the error colours, not on the fill', async () => {
    vi.stubGlobal('Image', FailingImage);
    render(<Avatar src="https://example.test/broken.jpg" fallback="PS" fill={STORE} dataTestId="a" />);
    await waitFor(() => expect(screen.getByTestId('a')).toHaveTextContent('PS'));
    expect(look('a').backgroundColor).not.toBe(STORE);
  });
});
