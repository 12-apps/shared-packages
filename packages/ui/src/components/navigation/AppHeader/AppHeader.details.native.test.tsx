import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppHeaderDetails } from './AppHeader.details.native';
import type { AppHeaderDetailsProps } from './AppHeader.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio, decomposeColor, recomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const ROWS: AppHeaderDetailsProps['rows'] = [
  { label: 'Hoje', value: 'Aberto até 22h', tone: 'success' },
  { id: 'end', label: 'Endereço', value: 'Rua Bela Cintra, 1200\nConsolação' },
];
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const byId = (id: string): HTMLElement => screen.getByTestId(id);

/** A theme colour, in hex or calculated, as jsdom reports it. */
const asRgb = (color: string): string => recomposeColor(decomposeColor(color));

function setWindow(width: number, height = 800): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => void window.dispatchEvent(new Event('resize')));
}

const show = (props: Partial<AppHeaderDetailsProps> = {}, mode: 'light' | 'dark' = 'light') => {
  const onClose = vi.fn();
  const view = render(
    <UiProvider theme={{ mode }}>
      <AppHeaderDetails open onClose={onClose} title="Bistrô" rows={ROWS} {...props} />
    </UiProvider>,
  );
  return { onClose, ...view };
};

const isSheet = (): boolean => screen.queryAllByTestId('app-header-details-paper').length > 0;

beforeEach(() => setWindow(390));
afterEach(() => setWindow(0, 0));

describe('AppHeaderDetails (native)', () => {
  it('draws nothing while closed', () => {
    show({ open: false });
    expect(screen.queryAllByText('Bistrô')).toHaveLength(0);
  });

  it.each([
    ['auto', undefined, 599, true],
    ['auto', undefined, 600, false],
    ['auto', 'md', 700, true],
    ['sheet', undefined, 1280, true],
    ['dialog', undefined, 390, false],
  ] as const)('%s with breakpoint %s at %dpx is a sheet: %s', (presentation, breakpoint, width, sheet) => {
    setWindow(width);
    show({ presentation, breakpoint });
    expect(isSheet()).toBe(sheet);
    expect(screen.getByText('Bistrô')).toBeInTheDocument();
  });

  it.each([
    [359, '100%'],
    [360, '90%'],
  ])('lets the sheet at %dpx reach %s of the window, with no drag handle', (width, maxHeight) => {
    setWindow(width);
    show();
    expect(styleOf(byId('app-header-details-paper')).maxHeight).toBe(maxHeight);
    expect(byId('app-header-details-header').children).toHaveLength(1);
  });

  it('caps the dialog at 460px', () => {
    show({ presentation: 'dialog' });
    expect(styleOf(byId('app-header-details')).maxWidth).toBe('460px');
  });

  it.each(['sheet', 'dialog'] as const)('closes the %s from its close button and from Escape', (presentation) => {
    const { onClose } = show({ presentation });
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    // react-native-web routes Escape where a device routes hardware Back.
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('writes each row as a label and a value, with a rule between rows and none under the last', () => {
    show();
    const [first, last] = screen.getAllByTestId('app-header-details-row') as [HTMLElement, HTMLElement];
    expect(within(first).getByText('Hoje')).toBeInTheDocument();
    expect(styleOf(first).borderBottomWidth).toBe('1px');
    expect(styleOf(last).borderBottomWidth).not.toBe('1px');
    expect(last.textContent).toBe('EndereçoRua Bela Cintra, 1200\nConsolação');
  });

  it('keeps the rule under the last row when something follows it', () => {
    show({ children: 'Estacionamento no local' });
    expect(styleOf(screen.getAllByTestId('app-header-details-row')[1] as HTMLElement).borderBottomWidth).toBe('1px');
    expect(screen.getByText('Estacionamento no local').style.fontSize).toBe('16px');
  });

  it('wraps a long label inside half the row', () => {
    show({ rows: [{ label: 'Horário de funcionamento aos domingos e feriados', value: 'Fechado' }] });
    const label = screen.getByText(/^Horário/);
    expect(styleOf(label).maxWidth).toBe('50%');
    expect(styleOf(label).whiteSpace).toBe('pre-wrap');
  });

  it.each(['sheet', 'dialog'] as const)('breaks a long word inside its side of the row, and inside the %s', (presentation) => {
    const long = (what: string): string => `https://example.com/${what}/${'a'.repeat(120)}`;
    show({
      presentation,
      title: long('title'),
      subtitle: long('subtitle'),
      rows: [{ label: long('label'), value: long('value') }],
      children: long('child'),
    });
    const text = (what: string): HTMLElement => screen.getByText(long(what));
    // The value ends its row at the right, so nothing but its holder's cap keeps it to its side.
    expect(styleOf(text('value').parentElement as HTMLElement).maxWidth).toBe('100%');
    expect(styleOf(text('label')).maxWidth).toBe('50%');
    for (const what of ['title', 'subtitle', 'label', 'value', 'child']) {
      expect(styleOf(text(what)).wordWrap).toBe('break-word');
      expect(styleOf(text(what)).whiteSpace).toBe('pre-wrap');
    }
  });

  it.each(['sheet', 'dialog'] as const)('holds each element of a value to its side of the row in the %s', (presentation) => {
    show({
      presentation,
      rows: [
        { label: 'Site', value: <Text testID="alone">{'a'.repeat(120)}</Text> },
        {
          label: 'Rede',
          value: (
            <>
              Perfil
              <Text testID="mixed">{'b'.repeat(120)}</Text>
            </>
          ),
        },
      ],
    });
    for (const id of ['alone', 'mixed']) {
      const holder = styleOf(byId(id).parentElement as HTMLElement);
      const side = styleOf(byId(id).parentElement?.parentElement as HTMLElement);
      // The holder is as wide as what it holds, up to its side, and stretches it to that width.
      expect(holder.maxWidth).toBe('100%');
      expect(holder.alignItems).toBe('stretch');
      expect(side.alignItems).toBe('flex-end');
      expect(side.minWidth).toBe('0px');
    }
    expect(byId('mixed').parentElement).not.toContainElement(screen.getByText('Perfil'));
  });

  it.each(['light', 'dark'] as const)('writes every tone at 4.5:1 on the %s panel', (mode) => {
    const tones = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;
    show({ rows: tones.map((tone) => ({ label: `l-${tone}`, value: `v-${tone}`, tone })) }, mode);
    const { paper } = createUiTheme({ mode }).palette.background;
    tones.forEach((tone) => {
      const value = screen.getByText(`v-${tone}`);
      expect(value.style.fontWeight).toBe('700');
      expect(getContrastRatio(value.style.color, paper)).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('writes a toned value in its tone, and a plain one in the text ink', () => {
    show();
    const { success } = createUiTheme().palette;
    expect([success.main, success.dark].map(asRgb)).toContain(screen.getByText('Aberto até 22h').style.color);
    expect(screen.getByText(/^Rua Bela Cintra/).style.color).not.toBe(screen.getByText('Aberto até 22h').style.color);
  });

  it('draws an element as a value', () => {
    show({ rows: [{ label: 'Telefone', value: <Text testID="phone">(11) 5555-0100</Text> }] });
    expect(screen.getAllByTestId('app-header-details-row')[0]).toContainElement(byId('phone'));
  });

  it.each(['sheet', 'dialog'] as const)('puts words under the title of the %s and an element above the rows', (presentation) => {
    const { unmount } = show({ presentation, subtitle: 'Cozinha de autor' });
    expect(byId('app-header-details-body')).not.toContainElement(screen.getByText('Cozinha de autor'));
    unmount();
    show({ presentation, subtitle: <Text testID="rich">Autor</Text> });
    expect(
      byId('rich').compareDocumentPosition(byId('app-header-details-body')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it.each(['sheet', 'dialog'] as const)('ends the %s in the action', (presentation) => {
    const onClick = vi.fn();
    const { unmount } = show({ presentation, action: { label: 'Sair da mesa', onClick } });
    expect(byId('app-header-details-action')).toBe(screen.getByRole('button', { name: 'Sair da mesa' }));
    fireEvent.click(byId('app-header-details-action'));
    expect(onClick).toHaveBeenCalledTimes(1);
    unmount();
    show({ presentation, action: { label: 'Sair', onClick, disabled: true, dataTestId: 'out' } });
    fireEvent.click(byId('out'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('paints the action in the colour it asks for', () => {
    show({ action: { label: 'Sair', onClick: () => undefined, color: 'danger' } });
    const danger = styleOf(byId('app-header-details-action')).backgroundColor;
    expect(danger).toBe(asRgb(createUiTheme().palette.danger.main));
  });

  it('has no footer without an action', () => {
    show();
    expect(screen.queryAllByTestId('app-header-details-footer')).toHaveLength(0);
  });
});
