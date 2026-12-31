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
import { inkOn, laidOver, worstRatio } from '../../../tokens/hold-contrast';
import { bannerNotice, sonnerNotice } from '../../../tokens/notice';
import { createUiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert';
import { Banner } from '../../data-display/Banner/Banner';
import { FreshStyles, clearStyles } from '../../layout/Box/__tests__/FreshStyles';

/** `rippleVisible`'s opacity in MUI's TouchRipple. */
const RIPPLE_OPACITY = 0.3;
const PRESS = '.MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate)';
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

/** What the browser matches while the button is held, with each suffix's weight over the button's own class. */
const TOUCHED: Record<string, number> = { '': 0, [`:has(${PRESS})`]: 2 };
const CLICKED: Record<string, number> = { ...TOUCHED, ':hover': 1, [`:where(:has(${PRESS})):hover`]: 1 };

/** A rule, or the rules of an `@supports` the browsers of today all answer. */
const supported = (rule: CSSRule): CSSRule[] => (rule.cssText.startsWith('@supports') ? Array.from((rule as CSSGroupingRule).cssRules) : [rule]);

/** The value of `property` that wins among the rules `cls` emits at these suffixes: the heaviest, then the last. */
const winner = (cls: string, suffixes: Record<string, number>, property: string): string | undefined =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).flatMap(supported))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.style.getPropertyValue(property) !== '')
    .map((rule) => ({ weight: suffixes[rule.selectorText.replace(`.${cls}`, '')], value: rule.style.getPropertyValue(property) }))
    .filter((rule): rule is { weight: number; value: string } => rule.weight !== undefined)
    .sort((one, other) => one.weight - other.weight)
    .pop()?.value;

const inside = (from: Record<string, number>, suffix: string): Record<string, number> =>
  Object.fromEntries(Object.entries(from).map(([own, weight]) => [`${own}${suffix}`, weight]));

interface Held {
  ink: string;
  fill: string;
  ripple: string;
  /** Whether the ripple is laid under the word and not over it. */
  under: boolean;
}

/** The action named `label`, or the icon button. */
const control = (label: string): HTMLElement => screen.queryByText(label) ?? screen.getByLabelText(label);

/** What the control named `label` paints in each of these states. */
const painted = (label: string, states: Record<string, number>[]): Held[] => {
  const cls = String(control(label).className.split(/\s+/u).find((name) => name.startsWith('css-')));
  return states.map((state) => {
    const ink = String(winner(cls, state, 'color'));
    // MUI's own variable for the fill, which it sets under a mouse alone.
    const fill = winner(cls, state, 'background-color') ?? 'transparent';
    return {
      ink,
      fill: fill.startsWith('var(') ? 'transparent' : fill,
      ripple: winner(cls, { ...inside(state, ` ${PRESS}`), ...inside(state, ' .MuiTouchRipple-ripple') }, 'color') ?? ink,
      under: winner(cls, inside(state, ' .MuiTouchRipple-root'), 'z-index') === '-1' && winner(cls, state, 'isolation') === 'isolate',
    };
  });
};

/** While a finger, and then a mouse, holds it. */
const held = (label: string): Held[] => painted(label, [TOUCHED, CLICKED]);

/** The word of a held action over each colour the notice stands on. */
const reads = ({ ink, fill, ripple, under }: Held, grounds: readonly string[]): number =>
  Math.min(...grounds.map((ground) => {
    const filled = fill === 'transparent' ? ground : inkOn(fill, ground);
    if (ripple === 'transparent') return worstRatio(ink, [filled], 1);
    const washed = laidOver(filled, inkOn(ripple, filled), RIPPLE_OPACITY);
    return worstRatio(under ? ink : laidOver(inkOn(ink, filled), inkOn(ripple, filled), RIPPLE_OPACITY), [washed], 1);
  }));

/**
 * The held words that read under the theme's number. A brand's fill is never repainted, and one in the
 * middle has no ink that reaches 7: there, the held word keeps at least its reading at rest.
 */
const low = (label: string, grounds: readonly string[], text: number, main: string | undefined) => {
  const [rest] = painted(label, [{ '': 0 }]);
  const floor = Math.min(text, rest ? reads({ ...rest, ripple: 'transparent' }, grounds) : text);
  return held(label).map((state) => ({ label, main, floor, reads: reads(state, grounds) })).filter((one) => one.reads < one.floor);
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
