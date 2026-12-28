/**
 * Where the keyboard's focus goes around the native SequenceResolver
 * (react-native-web in jsdom): back to what opened it on every way out; the
 * resolver's own titles, focused for the reader, draw no ring, wear the
 * theme's font, and are no stop when Tab goes round the dialog.
 */
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiThemeContext } from '../../../../provider/ui-theme-context';
import { createUiTheme } from '../../../../tokens/theme';
import type { SequenceOverview } from '../SequenceResolver.types.native';
import { P, click, escape, renderResolver } from './sequence-native.fixture';

/** A host theme that names its font, as an app does: the titles must wear it. */
const branded = createUiTheme({ mode: 'light', typography: { fontFamily: 'Inter' } });
const Branded = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <UiThemeContext.Provider value={branded}>{children}</UiThemeContext.Provider>
);

/** A plain page button with the focus, as the host's "Resolver" would have it when the dialog opens. */
function focusedOpener(): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = 'Resolver';
  button.dataset['opener'] = '';
  document.body.appendChild(button);
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- the opener is set up focused, synchronously; every case waits for where focus ends.
    button.focus();
  });
  return button;
}

afterEach(() => {
  cleanup();
  document.querySelectorAll('[data-opener]').forEach((node) => node.remove());
});

const WAYS_OUT = [
  ['the close button', () => click('sr-close')],
  ['Escape', escape],
] as const;

describe('focus after the resolver closes (native)', () => {
  it.each(WAYS_OUT)('gives the focus back to the opener when %s closes it', async (_way, closeIt) => {
    const button = focusedOpener();
    const { props, rerender } = renderResolver();
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('title-a'));
    closeIt();
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    rerender({ open: false });
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('gives the focus back to the opener when Concluir on the end screen closes it', async () => {
    const button = focusedOpener();
    const { props, rerender } = renderResolver({ queue: [P('a')] });
    click('sr-primary');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Tudo resolvido'));
    click('sr-done-confirm');
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    rerender({ open: false });
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('gives the focus back to the opener when the run closes itself (done: null)', async () => {
    const button = focusedOpener();
    renderResolver({ queue: [P('a')], done: null });
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('title-a'));
    click('sr-primary');
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
});

const overview: SequenceOverview = {
  label: (total) => `Ver todos (${total})`,
  title: '3 problemas a resolver',
  categories: [{ label: 'Compra · 3', count: 3, keys: ['a', 'b', 'c'] }],
  pickLabel: 'Resolver',
  continueLabel: 'Continuar em sequência',
};

/** The title that names the dialog, as `aria-labelledby` says. */
const dialogTitle = (): HTMLElement => {
  const id = screen.getByRole('dialog').getAttribute('aria-labelledby') ?? '';
  const node = document.getElementById(id);
  if (!node) throw new Error(`no title #${id}`);
  return node;
};

const TITLES = [
  ['the intro', () => renderResolver({
    intro: { title: '3 problemas a resolver', categories: [], startAllLabel: 'Resolver todos', onStartAll: () => undefined },
  }, Branded)],
  ['the end screen', () => {
    renderResolver({ queue: [P('a')] }, Branded);
    click('sr-primary');
  }],
  ['the overview', () => {
    renderResolver({ overview }, Branded);
    click('sr-see-all');
  }],
] as const;

/** Where Tab lands past the last stop: react-native-web's bracket after the modal. */
const bracketAfter = (): HTMLElement => screen.getByRole('dialog').parentElement?.nextElementSibling as HTMLElement;

const moveFocusTo = (node: HTMLElement): void => {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- every caller waits for where focus ends.
    node.focus();
  });
};

describe("the resolver's own titles (native)", () => {
  it.each(TITLES)('draws no focus ring on the title of %s, in the theme font', async (_screen, show) => {
    show();
    await waitFor(() => expect(document.activeElement).toBe(dialogTitle()));
    const css = getComputedStyle(dialogTitle());
    // Chromium's ring is `outline-style: auto`, which ignores a width of 0: the style must be set too.
    expect([css.outlineStyle, css.outlineWidth]).toEqual(['solid', '0px']);
    // jsdom lets react-native-web's `font` class win over the inline family, so the inline one is read.
    expect(dialogTitle().style.fontFamily).toBe('Inter');
    expect(dialogTitle().getAttribute('role')).toBe('heading');
  });

  it('skips the overview title when Tab goes round the dialog, onto close', async () => {
    renderResolver({ overview });
    click('sr-see-all');
    await waitFor(() => expect(document.activeElement).toBe(dialogTitle()));
    moveFocusTo(screen.getByTestId('sr-continue'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('sr-continue')));
    moveFocusTo(bracketAfter());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('sr-close')));
  });
});
