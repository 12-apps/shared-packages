import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { BoxButton } from './BoxButton/BoxButton.native';
import { BoxLink } from './BoxLink/BoxLink.native';
import { NoticeTypeContext } from '../../platform/notice-type.native';
import { OverlayScope } from '../../platform/overlay-scope.native';
import { UiProvider } from '../../provider/UiProvider.native';
import { createUiTheme } from '../../tokens/theme';
import { Alert } from '../data-display/Alert/Alert.native';
import { InlineText } from '../typography/InlineText/InlineText.native';

/** `BoxLink color="inherit" underline="soft"` and `BoxButton appearance="link"` (FUT-9321), native half. */

const LINE = { light: 'rgba(99, 102, 241, 0.4)', dark: 'rgba(129, 140, 248, 0.4)' } as const;
const FORMS: Array<[string, () => React.ReactElement]> = [
  ['BoxLink', () => <BoxLink href="/ajustes" underline="soft" color="inherit" dataTestId="press">Abrir</BoxLink>],
  ['BoxButton', () => <BoxButton type="button" appearance="link" dataTestId="press">Abrir</BoxButton>],
];
const spaced = (color: string): string => color.replace(/,\s*/gu, ', ').replace('0.40', '0.4');

describe.each(['light', 'dark'] as const)('the soft line (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });
  const draw = (ui: React.ReactElement) => render(<UiProvider theme={theme}>{ui}</UiProvider>);

  it.each(FORMS)('%s: underlined in the brand at 40%', (_name, form) => {
    draw(form());
    const style = getComputedStyle(screen.getByText('Abrir'));
    // react-native-web writes `textDecorationLine` as the `text-decoration` shorthand.
    expect(style.textDecoration).toContain('underline');
    expect(spaced(style.textDecorationColor)).toBe(LINE[mode]);
  });

  it.each(FORMS)('%s: in an alert, the words take the type and ink of the alert\'s own', (_name, form) => {
    draw(<Alert variant="warning" animate={false}>Datas{form()}</Alert>);
    const around = getComputedStyle(screen.getByText('Datas'));
    const words = getComputedStyle(screen.getByText('Abrir'));
    expect([words.color, words.fontSize, words.lineHeight]).toEqual([around.color, around.fontSize, around.lineHeight]);
  });

  it.each(FORMS)('%s: outside any, the page\'s own ink', (_name, form) => {
    draw(form());
    const probe = document.createElement('i');
    probe.style.color = theme.palette.text.primary;
    expect(getComputedStyle(screen.getByText('Abrir')).color).toBe(probe.style.color);
  });

  it.each(FORMS)('%s: a press reaches 48 and moves nothing around it', (_name, form) => {
    draw(<Alert variant="warning" animate={false}>{form()}</Alert>);
    const press = getComputedStyle(screen.getByTestId('press'));
    const line = Number.parseFloat(screen.getByText('Abrir').style.lineHeight);
    const room = Number.parseFloat(press.paddingTop);
    expect(line + 2 * room).toBeCloseTo(48, 3);
    expect(Number.parseFloat(press.marginTop)).toBeCloseTo(-room, 3);
  });
});

describe('the words inside', () => {
  it('an InlineText nests: its weight, the alert\'s ink', () => {
    render(
      <Alert variant="warning" animate={false}>
        Datas
        <BoxLink href="/ajustes" underline="soft" color="inherit"><InlineText weight="semibold">Abrir</InlineText></BoxLink>
      </Alert>,
    );
    const words = screen.getByText('Abrir');
    expect(getComputedStyle(words).fontWeight).toBe('600');
    expect(getComputedStyle(words.parentElement as HTMLElement).color).toBe(getComputedStyle(screen.getByText('Datas')).color);
  });
});

describe('the words around', () => {
  const link = <BoxLink href="/ajustes" underline="soft" color="inherit">Abrir</BoxLink>;
  const ink = (words: string): string => getComputedStyle(screen.getByText(words)).color;

  it('an overlay opened in an alert is out of it; one the web keeps in the page is not', () => {
    const { palette } = createUiTheme();
    const probe = document.createElement('i');
    probe.style.color = palette.text.primary;
    const { unmount } = render(<Alert variant="warning" animate={false}>Datas<OverlayScope>{link}</OverlayScope></Alert>);
    expect(ink('Abrir')).toBe(probe.style.color);
    unmount();
    render(<Alert variant="warning" animate={false}>Datas<OverlayScope inPage>{link}</OverlayScope></Alert>);
    expect(ink('Abrir')).toBe(ink('Datas'));
  });

  it('an alert drawn again hands down the same type, so a link in it is not drawn again', () => {
    const seen: unknown[] = [];
    const Probe = (): null => {
      seen.push(React.useContext(NoticeTypeContext));
      return null;
    };
    const ui = (): React.ReactElement => <Alert variant="warning" animate={false}><Probe /></Alert>;
    render(ui()).rerender(ui());
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[0]).not.toBeNull();
    expect(new Set(seen).size).toBe(1);
  });
});

describe('without them', () => {
  it('a link and a button in an alert keep the page\'s ink, no line and no press room', () => {
    render(
      <Alert variant="warning" animate={false}>
        <BoxLink href="/a" dataTestId="link">Link</BoxLink>
        <BoxButton type="button" dataTestId="button">Botão</BoxButton>
      </Alert>,
    );
    for (const [id, words] of [['link', 'Link'], ['button', 'Botão']] as const) {
      expect(getComputedStyle(screen.getByTestId(id)).paddingTop).toBe('0px');
      expect(getComputedStyle(screen.getByText(words)).textDecoration).not.toContain('underline');
    }
    expect(getComputedStyle(screen.getByText('Link')).color).toBe(getComputedStyle(screen.getByText('Botão')).color);
  });

  it('a link button presses once', () => {
    const onClick = vi.fn();
    render(<BoxButton type="button" appearance="link" onClick={onClick}>Abrir</BoxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
