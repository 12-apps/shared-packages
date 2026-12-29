// @vitest-environment jsdom
import { createTheme, darken, getContrastRatio, getOverlayAlpha, lighten, ThemeProvider } from '@mui/material/styles';

import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { cleanup, render, screen } from './settings-test-utils';

import { ConfirmCredentialSave } from '../components/ConfirmCredentialSave';
import { DisconnectDialog } from '../components/ConnectionCard';
import { ConfirmDialog } from '../components/platform/HomologacaoProductionEvidenceCard';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const noop = vi.fn();
const COPY = { title: 'T', body: 'B', typeLabel: 'L', word: 'P', submit: 'C', cancel: 'X' };
const PENDING = { spec: { key: 'handle', label: 'Handle', secret: false, required: true }, value: '$a' };

const THEMES = {
  dark: createTheme({
    palette: {
      mode: 'dark',
      primary: { main: '#ed7b1f' },
      error: { main: '#DF8D81' },
      background: { default: '#1c231b', paper: '#283127' },
      text: { primary: '#ffffff', secondary: '#A5AEA3' },
    },
  }),
  light: createTheme(),
};

/** Every element of `root` that writes words of its own. */
const written = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>('*')].filter((node) =>
    [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()),
  );

/** The nearest solid ground behind `node`: a button's own, or the paper. */
function groundOf(node: HTMLElement | null): string {
  if (!node) throw new Error('no ground');
  const { backgroundColor } = getComputedStyle(node);
  return /^(rgb\(|#)/.test(backgroundColor) ? backgroundColor : groundOf(node.parentElement);
}

/** The removal dialog wrote with the panel's inks, which are for white cards. */
describe('the removal dialog reads on the paper of the theme', () => {
  it.each([
    ['dark', 'remove'],
    ['dark', 'toProduction'],
    ['light', 'remove'],
    ['light', 'toProduction'],
  ] as const)('%s, %s', (mode, variant) => {
    render(
      <ThemeProvider theme={THEMES[mode]}>
        <DisconnectDialog open displayName="Aurora" busy={false} receiving variant={variant} onCancel={noop} onConfirm={noop} onPauseInstead={noop} />
      </ThemeProvider>,
    );
    const words = written(screen.getByRole('dialog'));
    // The marks before each consequence are read too, though they are hidden from a screen reader.
    expect(words.filter((node) => node.hasAttribute('aria-hidden')).map((node) => node.textContent)).toContain('·');
    expect(words.length).toBeGreaterThan(8);
    const low = words
      .map((node) => ({ text: node.textContent, ratio: getContrastRatio(getComputedStyle(node).color, groundOf(node)) }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(low).toEqual([]);
  });
});

const removal = (props: Partial<Parameters<typeof DisconnectDialog>[0]>): ReactElement => (
  <DisconnectDialog open displayName="Aurora" busy={false} receiving onCancel={noop} onConfirm={noop} onPauseInstead={noop} {...props} />
);

const show = (mode: 'dark' | 'light', element: ReactElement): HTMLElement => {
  render(<ThemeProvider theme={THEMES[mode]}>{element}</ThemeProvider>);
  return screen.getByRole('dialog');
};

/** The value of the winning declaration of `property` for `node`, whether the browser knows it or not. */
const stated = (node: HTMLElement, property: string): string =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && !rule.selectorText.includes('::') && node.matches(rule.selectorText))
    .map((rule) => rule.style.getPropertyValue(property) && `${rule.style.getPropertyValue(property)} ${rule.style.getPropertyPriority(property)}`)
    .filter(Boolean)
    .at(-1) ?? '';

/** MUI lays a white wash over a raised paper by night, stronger the higher it stands. */
describe('a payments dialog paints the plain paper, with an edge by night (FUT-7379)', () => {
  const PAPERS: Array<[string, ReactElement, number, boolean]> = [
    ['the saved credential', <ConfirmCredentialSave pending={PENDING} busy={false} onCancel={noop} onConfirm={noop} />, 24, false],
    ['the production run', <ConfirmDialog open copy={COPY} onCancel={noop} onConfirm={noop} />, 24, false],
    ['the removal', removal({}), 24, false],
    ['the way to production', removal({ variant: 'toProduction' }), 24, false],
    ['the way to production on a phone', removal({ variant: 'toProduction' }), 16, true],
  ];
  const onPhone = (phone: boolean): void =>
    void vi.stubGlobal('matchMedia', (media: string) => ({ matches: phone, media, addEventListener: noop, removeEventListener: noop }));

  it.each(PAPERS)('%s', (_name, element, elevation, phone) => {
    onPhone(phone);
    const dialog = show('dark', element);
    const { palette } = THEMES.dark;
    const washed = lighten(palette.background.paper, Number(getOverlayAlpha(elevation)));
    const behind = darken(palette.background.default, 0.5);
    const edge = /rgba?\([^)]*\)|#\w+/.exec(getComputedStyle(dialog).outline)?.[0] ?? palette.background.paper;
    expect(stated(dialog, '--Paper-overlay')).toBe('none important');
    expect(getContrastRatio(edge, behind)).toBeGreaterThanOrEqual(getContrastRatio(washed, behind) - 0.01);
  });

  it.each(PAPERS)('%s: no edge by day', (_name, element, _elevation, phone) => {
    onPhone(phone);
    expect(getComputedStyle(show('light', element)).outline).not.toContain('solid');
  });
});

describe('what the removal dialog draws', () => {
  it('writes its disabled pause offer in an ink that reads on the ground it paints', () => {
    show('dark', removal({ busy: true }));
    const pause = screen.getByTestId('payments-pause-instead');
    expect(pause.hasAttribute('disabled')).toBe(true);
    expect(getContrastRatio(getComputedStyle(pause).color, groundOf(pause))).toBeGreaterThanOrEqual(4.5);
  });

  it('edges its error by night, and not by day', () => {
    const { palette } = THEMES.dark;
    const edgeIn = (mode: 'dark' | 'light'): string => {
      cleanup();
      show(mode, removal({ error: 'E' }));
      return getComputedStyle(screen.getByTestId('payments-disconnect-error')).outline;
    };
    const edge = /rgba?\([^)]*\)|#\w+/.exec(edgeIn('dark'))?.[0] ?? palette.background.paper;
    expect(getContrastRatio(edge, palette.background.paper)).toBeGreaterThanOrEqual(3);
    expect(edgeIn('light')).not.toContain('solid');
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- the bundler inlines the sources; no file is read, and the real tree is the subject */
declare global {
  interface ImportMeta {
    glob(pattern: string, options: { query: string; import: string; eager: true }): Record<string, string>;
  }
}
const SOURCES = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true });

it('every dialog and drawer of the package states its plain paper', () => {
  const count = (source: string, pattern: RegExp): number => source.match(pattern)?.length ?? 0;
  const opened = Object.entries(SOURCES)
    .filter(([path]) => !/(test|stories)\.tsx$/.test(path))
    .map(([path, source]) => ({ path, papers: count(source, /<(Dialog|Drawer|SwipeableDrawer|Menu|Popover)(?=[\s>])/g), plain: count(source, /\braisedPaperSx\(/g) }))
    .filter(({ papers }) => papers > 0);
  expect(opened.length).toBeGreaterThan(2);
  expect(opened.filter(({ papers, plain }) => plain < papers)).toEqual([]);
});
