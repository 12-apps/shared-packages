import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { BoxButton } from './BoxButton/BoxButton';
import { BoxLink } from './BoxLink/BoxLink';
import { createUiTheme } from '../../tokens/theme';

/** `BoxLink underline="soft"` and `BoxButton appearance="link"` (FUT-9321), web half. */

const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rule the element's own class has under the pointer: jsdom computes none. */
const hoverRule = (element: HTMLElement): string =>
  [...element.classList].flatMap((name) => allCss().match(new RegExp(`\\.${name}:hover\\{[^}]*\\}`, 'gu')) ?? []).join('');

function draw(mode: 'light' | 'dark', ui: React.ReactElement): HTMLElement {
  const { palette } = createUiTheme({ mode });
  const theme = createTheme({ palette: { mode, primary: { main: palette.primary.main } } });
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
  return screen.getByTestId('press');
}

/** What MUI's own underlined link draws under the same brand. */
const LINE = { light: 'rgba(99, 102, 241, 0.4)', dark: 'rgba(129, 140, 248, 0.4)' } as const;

describe.each(['light', 'dark'] as const)('the soft line (web, %s)', (mode) => {
  it.each<[string, () => React.ReactElement]>([
    ['BoxLink', () => <BoxLink href="/ajustes" underline="soft" color="inherit" dataTestId="press">Abrir</BoxLink>],
    ['BoxButton', () => <BoxButton type="button" appearance="link" dataTestId="press">Abrir</BoxButton>],
  ])('%s: the brand at 40% at rest, the words\' ink under the pointer', (_name, form) => {
    const press = draw(mode, form());
    const { textDecoration, textDecorationColor, color } = getComputedStyle(press);
    expect(textDecoration).toContain('underline');
    expect(textDecorationColor.replace(/,\s*/gu, ', ')).toBe(LINE[mode]);
    expect(color).toBe('inherit');
    expect(hoverRule(press)).toContain('text-decoration-color:inherit');
  });
});

describe('BoxButton appearance="link" (web)', () => {
  it('takes the browser\'s own button off and still presses', async () => {
    const onClick = vi.fn();
    const button = draw('light', <BoxButton type="button" appearance="link" onClick={onClick} dataTestId="press">Abrir</BoxButton>);
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveStyle({ paddingTop: '0px', paddingLeft: '0px', borderTopWidth: '0px', backgroundColor: 'rgba(0, 0, 0, 0)' });
    const own = [...button.classList].flatMap((name) => allCss().match(new RegExp(`\\.${name}(?::[a-z-]+)?\\{[^}]*\\}`, 'gu')) ?? []).join('');
    for (const rule of ['none;appearance:none', 'margin:0px', 'border-radius:0;', 'outline:0px solid', 'font:inherit', 'letter-spacing:inherit', 'vertical-align:middle', 'none;user-select:none', 'cursor:pointer', '-webkit-tap-highlight-color:transparent', ':disabled{cursor:default', ':focus-visible{outline:auto']) expect(own).toContain(rule);
    fireEvent.click(button);
    await waitFor(() => expect(onClick).toHaveBeenCalledOnce());
    expect(button.hasAttribute('appearance')).toBe(false);
  });

  it('without it the button is the browser\'s own', () => {
    const press = draw('light', <BoxButton type="button" dataTestId="press">Abrir</BoxButton>);
    expect(getComputedStyle(press).textDecorationColor).not.toBe(LINE.light);
    expect(hoverRule(press)).toBe('');
    expect(press).not.toHaveStyle({ paddingLeft: '0px' });
  });
});
