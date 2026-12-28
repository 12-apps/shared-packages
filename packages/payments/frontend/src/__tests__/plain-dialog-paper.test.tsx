// @vitest-environment jsdom
import { createTheme, getContrastRatio, ThemeProvider } from '@mui/material/styles';

import { cleanup, render, screen } from './settings-test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConfirmCredentialSave } from '../components/ConfirmCredentialSave';
import { DisconnectDialog } from '../components/ConnectionCard';
import { ConfirmDialog } from '../components/platform/HomologacaoProductionEvidenceCard';

afterEach(cleanup);

const noop = vi.fn();
const COPY = { title: 'T', body: 'B', typeLabel: 'L', word: 'P', submit: 'C', cancel: 'X' };
const PENDING = { spec: { key: 'handle', label: 'Handle', secret: false, required: true }, value: '$a' };

/** MUI's dark wash is a background image on the raised paper (FUT-7379). */
describe('a payments dialog paints the plain paper', () => {
  it.each([
    ['the saved credential', <ConfirmCredentialSave pending={PENDING} busy={false} onCancel={noop} onConfirm={noop} />],
    ['the production run', <ConfirmDialog open copy={COPY} onCancel={noop} onConfirm={noop} />],
  ])('%s', (_name, dialog) => {
    render(dialog);
    expect(getComputedStyle(screen.getByRole('dialog')).backgroundImage).toBe('none');
  });
});

const THEMES = {
  dark: createTheme({
    palette: {
      mode: 'dark',
      primary: { main: '#ed7b1f' },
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
    const words = written(screen.getByRole('dialog')).filter((node) => !node.hasAttribute('aria-hidden'));
    expect(words.length).toBeGreaterThan(6);
    const low = words
      .map((node) => ({ text: node.textContent, ratio: getContrastRatio(getComputedStyle(node).color, groundOf(node)) }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(low).toEqual([]);
  });
});
