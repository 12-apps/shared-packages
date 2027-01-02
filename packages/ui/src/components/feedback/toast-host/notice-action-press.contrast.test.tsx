/**
 * A HELD OR FOCUSED CONTROL ON A NOTICE KEEPS THE THEME'S NUMBER (FUT-8233).
 *
 * These actions are plain MUI buttons, whose press ripple is the word's own ink at 30% laid over it:
 * a held action of an info Banner read 4.01:1 where the theme asks 4.5. This reads the rules each action
 * emits and lays what a press paints over the notice, from rest (a touch) and from the hover (a mouse).
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SonnerToast } from '../Sonner/SonnerToast';
import { Toast } from '../Toast/Toast';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { bannerNotice, sonnerNotice } from '../../../tokens/notice';
import { createUiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert';
import { Banner } from '../../data-display/Banner/Banner';
import { CLICKED, type Held, heldReads, paintedIn, REST, TOUCHED } from '../../form/Button/__tests__/press-css';
import { FreshStyles, clearStyles } from '../../layout/Box/__tests__/FreshStyles';

const ROLE = { info: 'info', success: 'success', warning: 'warning', critical: 'error' } as const;
const VARIANTS = Object.keys(ROLE) as (keyof typeof ROLE)[];
/** The theme's own, and brands at both ends and saturated. */
const BRANDS = [undefined, '#ffe45c', '#101010', '#e4007c'] as const;

/**
 * Every notice is drawn on an empty page. A rule an earlier one wrote stays in the page after `cleanup`, and
 * `winner` reads every rule of the page for each colour: with the rules of every theme of the file still there,
 * the last cases read 4,705 rules where the first read 278, and one passed its 20 s on a loaded runner (FUT-9702).
 */
const draw = (notice: React.ReactElement) => render(<FreshStyles>{notice}</FreshStyles>);

/** Takes the notice away, and the rules it wrote with it. */
const wipe = (): void => {
  cleanup();
  clearStyles();
};

afterEach(wipe);

/** The action named `label`, or the icon button. */
const control = (label: string): HTMLElement => screen.queryByText(label) ?? screen.getByLabelText(label);

/** What the control named `label` paints while a finger, and then a mouse, holds it. */
const held = (label: string): Held[] => [TOUCHED, CLICKED].map((state) => paintedIn(control(label), state));

/**
 * The held words that read under the theme's number. A brand's fill is never repainted, and one in the
 * middle has no ink that reaches 7: there, the held word keeps at least its reading at rest.
 */
const low = (label: string, grounds: readonly string[], text: number, main: string | undefined) => {
  const rest = paintedIn(control(label), REST);
  const floor = Math.min(text, heldReads({ ...rest, ripple: 'transparent' }, grounds));
  return held(label).map((state) => ({ label, main, floor, reads: heldReads(state, grounds) })).filter((one) => one.reads < one.floor);
};

const themeOf = (mode: 'light' | 'dark', text: number, main: string | undefined) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, ...(main ? { palette: { primary: { main } } } : {}) })));

const noop = () => undefined;

/** Through the prototype, as in Tabs' tests: the flakiness lint crashes on `act(() => x.focus())`. */
const focusOn = (el: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(el));

/** The controls of `renderNotices` that take the library Button's ring for MUI's pulsate. */
const CONTROLS = ['Fechar alerta', 'Fechar faixa', 'Cheia', 'Marca', 'Agir', 'Cancelar', 'Desfazer'];

const renderNotices = (mode: 'light' | 'dark') =>
  draw(
    <ThemeProvider theme={themeOf(mode, 4.5, undefined)}>
      <Alert closable closeLabel="Fechar alerta">m</Alert>
      <Banner title="t" dismissible dismissLabel="Fechar faixa" actions={[{ label: 'Cheia', onClick: noop, variant: 'primary' }, { label: 'Marca', onClick: noop }]} />
      <SonnerToast id="a" createdAt={0} type="info" title="t" visible dismissLabel="Fechar" persistent closable={false} action={{ label: 'Agir', onClick: noop }} cancel={{ label: 'Cancelar', onClick: noop }} onDismiss={noop} />
      <Toast id="t" message="m" closeLabel="Fechar" action={{ label: 'Desfazer', onClick: noop }} />
    </ThemeProvider>,
  );

/** The rules the page carries for `state`. */
const rulesAt = (state: string): CSSStyleRule[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.includes(state));

/** `value` as jsdom writes a colour. */
const asWritten = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.color = value;
  return probe.style.color;
};

describe.each(['light', 'dark'] as const)('a held action, %s', (mode) => {
  describe.each([4.5, 7])('text at %s', (text) => {
    it.each(VARIANTS)('on a %s Banner: the filled one and the brand\'s outline', (variant) => {
      const found = BRANDS.flatMap((main) => {
        const theme = themeOf(mode, text, main);
        const { stands } = bannerNotice(theme, theme.palette[ROLE[variant]]);
        draw(
          <ThemeProvider theme={theme}>
            <Banner variant={variant} title="t" dismissLabel="Fechar" actions={[{ label: 'Cheia', onClick: noop, variant: 'primary' }, { label: 'Marca', onClick: noop }]} />
          </ThemeProvider>,
        );
        const under = ['Cheia', 'Marca'].flatMap((label) => low(label, stands, text, main));
        wipe();
        return under;
      });
      expect(found).toEqual([]);
    });

    it.each(['default', 'glass', 'minimal'] as const)('on a %s Sonner toast: the action and the cancel', (variant) => {
      const found = BRANDS.flatMap((main) => {
        const theme = themeOf(mode, text, main);
        const { stands } = sonnerNotice(theme, variant, theme.palette.info);
        draw(
          <ThemeProvider theme={theme}>
            <SonnerToast id="a" createdAt={0} type="info" title="t" variant={variant} visible dismissLabel="Fechar" persistent action={{ label: 'Agir', onClick: noop }} cancel={{ label: 'Cancelar', onClick: noop }} onDismiss={noop} />
          </ThemeProvider>,
        );
        const under = ['Agir', 'Cancelar'].flatMap((label) => low(label, stands, text, main));
        wipe();
        return under;
      });
      expect(found).toEqual([]);
    });
  });

  it('keeps the notice\'s own words at rest, with nothing laid under them', () => {
    draw(
      <ThemeProvider theme={themeOf(mode, 4.5, undefined)}>
        <Banner title="t" dismissLabel="Fechar" actions={[{ label: 'Quieta', onClick: noop, variant: 'secondary' }]} />
        <Toast id="t" message="m" closeLabel="Fechar" action={{ label: 'Desfazer', onClick: noop }} />
      </ThemeProvider>,
    );
    const quiet = { ink: 'inherit', fill: 'transparent', ripple: 'transparent' };
    for (const label of ['Quieta', 'Desfazer']) {
      expect(held(label)).toEqual([expect.objectContaining(quiet), expect.objectContaining(quiet)]);
    }
  });

  it('lays nothing under the X of an Alert or a Banner, whose ink is held on its wash alone', () => {
    draw(
      <ThemeProvider theme={themeOf(mode, 4.5, undefined)}>
        <Alert closable closeLabel="Fechar alerta">m</Alert>
        <Banner title="t" dismissible dismissLabel="Fechar faixa" />
      </ThemeProvider>,
    );
    for (const label of ['Fechar alerta', 'Fechar faixa']) {
      expect(held(label).map(({ ripple }) => ripple)).toEqual(['transparent', 'transparent']);
    }
  });

  it('paints no pulsate of the word\'s ink over a control the keyboard is on', async () => {
    renderNotices(mode);
    for (const label of CONTROLS) {
      const focused = control(label);
      focusOn(focused);
      await waitFor(() => expect(focused, label).toHaveClass('Mui-focusVisible'));
      await waitFor(() => expect(focused.querySelector('.MuiTouchRipple-ripplePulsate'), label).toBeNull());
    }
  });

  it('rings under the keyboard every control whose pulsate is gone', async () => {
    renderNotices(mode);
    const rings = rulesAt(':focus-visible').filter((rule) => /solid/u.test(rule.cssText));
    for (const label of CONTROLS) {
      const focused = control(label);
      focusOn(focused);
      await waitFor(() => expect(focused, label).toHaveFocus());
      expect(rings.filter((rule) => focused.matches(rule.selectorText)), label).not.toEqual([]);
    }
  });

  it.each(VARIANTS)('draws the X of a %s Banner, hovered or focused, in the ink held on its wash, and the ring with it', (variant) => {
    const theme = themeOf(mode, 4.5, undefined);
    draw(<ThemeProvider theme={theme}><Banner variant={variant} title="t" dismissible dismissLabel="Fechar faixa" /></ThemeProvider>);
    const { inks, controlWash } = bannerNotice(theme, theme.palette[ROLE[variant]]);
    const closeRule = (state: string) => rulesAt(state).filter((rule) => rule.selectorText.includes('.banner-dismiss') && control('Fechar faixa').matches(rule.selectorText.replace(state, ''))).pop()?.style;
    expect(closeRule(':hover')?.color).toBe(asWritten(inks.hover.control));
    expect(closeRule(':hover')?.getPropertyValue('background-color')).toBe(asWritten(controlWash));
    expect(closeRule(':focus-visible')?.color).toBe(asWritten(inks.hover.control));
    expect(closeRule(':focus-visible')?.outline).toMatch(/solid currentcolor/iu);
  });
});
