import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { ScrollView, TextInput } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Sheet } from './index.native';
import type { SheetProps } from './index.native';
import {
  SHEET_FOOTER,
  SHEET_HANDLE,
  SHEET_MAX_HEIGHT,
  SHEET_MAX_WIDTH,
  SHEET_RADIUS_UNITS,
  SHEET_SIDE_WIDTH,
} from './Sheet.metrics';
import { pressWithMouse } from '../../../__tests__/press.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * Rendered through react-native-web. jsdom lays nothing out, so geometry is
 * asserted as the style that decides it.
 */
const PHONE = { top: 24, right: 6, bottom: 34, left: 4 };
const LONG_TITLE = 'Observação para a cozinha sobre o preparo do prato principal da mesa compartilhada do salão';

function renderSheet(props: Partial<SheetProps> = {}): { onOpenChange: ReturnType<typeof vi.fn> } {
  const onOpenChange = vi.fn();
  render(
    <Sheet open onOpenChange={onOpenChange} title="Observação" dataTestId="s" {...props}>
      {props.children ?? 'corpo'}
    </Sheet>,
  );
  return { onOpenChange };
}

const paper = (): HTMLElement => screen.getByTestId('s-paper');
const headerOf = (): HTMLElement => screen.getByTestId('s-header');
/** The grab bar is the header's first child, drawn over the row of words. */
const handles = (): Element[] =>
  [...headerOf().children].filter((node) => getComputedStyle(node).width === `${SHEET_HANDLE.width}px`);
/** Puts jsdom's window at `width`, as react-native-web reads it. */
function windowIs(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  fireEvent(window, new Event('resize'));
});

describe('Sheet (native)', () => {
  it('renders nothing while closed, a modal while open, and unmounts again', async () => {
    const sheet = (open?: boolean): React.ReactElement => (
      <Sheet open={open} title="Observação" dataTestId="s">
        corpo
      </Sheet>
    );
    const { rerender } = render(sheet());
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
    rerender(sheet(true));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(screen.getByTestId('s-content')).getByText('corpo')).toBeInTheDocument();
    rerender(sheet(false));
    await waitFor(() => expect(screen.queryAllByTestId('s-paper')).toHaveLength(0));
  });

  it.each([
    ['the close button', () => pressWithMouse(screen.getByRole('button', { name: 'close' }))],
    ['a press outside', () => pressWithMouse(screen.getByTestId('s-backdrop'))],
    ['Back, which the web renders as Escape', () => fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' })],
  ])('asks to close once on %s, and stays until its host agrees', (_name, close) => {
    const { onOpenChange } = renderSheet();
    close();
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(paper()).toBeInTheDocument();
  });

  it('takes a close request with no handler', () => {
    renderSheet({ onOpenChange: undefined });
    pressWithMouse(screen.getByRole('button', { name: 'close' }));
    expect(paper()).toBeInTheDocument();
  });

  it('opens again while it is closing', () => {
    const sheet = (open: boolean): React.ReactElement => (
      <Sheet open={open} title="Observação" dataTestId="s">
        corpo
      </Sheet>
    );
    const { rerender } = render(sheet(true));
    rerender(sheet(false));
    rerender(sheet(true));
    expect(within(paper()).getByText('corpo')).toBeInTheDocument();
  });

  it('keeps the focus and the field under new inline handlers and nodes', async () => {
    const sheet = (n: number): React.ReactElement => (
      <Sheet open onOpenChange={() => undefined} title="Observação" footer={<>Salvar {n}</>} style={{ maxHeight: 300 }}>
        <TextInput aria-label="Nota" />
      </Sheet>
    );
    const { rerender } = render(sheet(1));
    const field = screen.getByRole('textbox', { name: 'Nota' });
    // The sheet takes the focus to itself as it opens; only then does the field keep it.
    await waitFor(() => {
      act(() => TextInput.State.focusTextInput(field as never));
      expect(document.activeElement).toBe(field);
    });
    rerender(sheet(2));
    expect(screen.getByRole('textbox', { name: 'Nota' })).toBe(field);
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getByTestId('sheet-footer')).toHaveTextContent('Salvar 2');
  });

  it('is announced by its title, on the paper, with or without asDialog', () => {
    renderSheet({ asDialog: true, zIndex: 1400 });
    expect(screen.getByRole('group', { name: 'Observação' })).toBe(paper());
    expect(screen.getByRole('heading', { name: 'Observação', level: 6 })).toBe(screen.getByTestId('s-header-title'));
    expect(screen.getByTestId('s').style.zIndex).not.toBe('1400');
    cleanup();
    renderSheet({ title: undefined });
    expect(paper()).not.toHaveAttribute('role');
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
  });

  it('answers to the web default id', () => {
    render(<Sheet open title="Observação" footer="Salvar" />);
    for (const id of ['sheet', 'sheet-header', 'sheet-header-title', 'sheet-header-close-button', 'sheet-content', 'sheet-footer']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });

  it('drops what only the web draws instead of forwarding it', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderSheet({ className: 'x', id: 'web-id', snapPoints: [0.5], glow: true } as Partial<SheetProps>);
    expect(document.querySelectorAll('#web-id, .x')).toHaveLength(0);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe('Sheet (native) header and footer', () => {
  it('names the close button with closeLabel, and draws none without it', () => {
    renderSheet({ closeLabel: 'Fechar' });
    expect(screen.getByRole('button', { name: 'Fechar' })).toBe(screen.getByTestId('s-header-close-button'));
    cleanup();
    renderSheet({ showCloseButton: false });
    expect(screen.queryAllByRole('button', { name: 'close' })).toHaveLength(0);
  });

  it('draws no close button at all, named or not, with showCloseButton off', () => {
    renderSheet({ showCloseButton: false });
    expect(headerOf()).toBeInTheDocument();
    expect(screen.queryAllByTestId('s-header-close-button')).toHaveLength(0);
  });

  it('draws the description under the title', () => {
    renderSheet({ description: 'Vai com o pedido' });
    expect(within(headerOf()).getByText('Vai com o pedido')).toBeInTheDocument();
  });

  it('draws the grab bar on a bottom sheet alone, unless it is turned off', () => {
    renderSheet();
    expect(handles()).toHaveLength(1);
    cleanup();
    renderSheet({ showHandle: false });
    expect(handles()).toHaveLength(0);
    cleanup();
    renderSheet({ position: 'right' });
    expect(handles()).toHaveLength(0);
  });

  it('draws no header with nothing to put in it', () => {
    renderSheet({ title: undefined, showHandle: false, showCloseButton: false });
    expect(screen.queryAllByTestId('s-header')).toHaveLength(0);
  });

  it('wraps a long title beside the close button', () => {
    renderSheet({ title: LONG_TITLE });
    const title = screen.getByTestId('s-header-title');
    expect(title.parentElement).toHaveStyle({ minWidth: '0px', flexShrink: '1' });
    expect(getComputedStyle(title).whiteSpace).not.toBe('nowrap');
  });

  it('keeps the header and the footer out of the one scroller', () => {
    renderSheet({ footer: 'Salvar' });
    const content = screen.getByTestId('s-content');
    expect(content).not.toContainElement(headerOf());
    expect(content).not.toContainElement(screen.getByTestId('s-footer'));
    expect(screen.getByTestId('s-footer')).toHaveStyle({ flexShrink: '0', borderTopWidth: `${SHEET_FOOTER.ruleWidth}px` });
    cleanup();
    renderSheet();
    expect(screen.queryAllByTestId('s-footer')).toHaveLength(0);
  });

  it('lets a tap through to a control with the keyboard up, in every scroller', () => {
    vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mockClear();
    renderSheet({ footer: 'Salvar' });
    const calls = vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([props]) => props.keyboardShouldPersistTaps === 'handled')).toBe(true);
  });
});

describe('Sheet (native) shape', () => {
  it('stands at the bottom, as tall as its content up to the ceiling of its size', () => {
    renderSheet();
    expect(screen.getByTestId('s')).toHaveStyle({ justifyContent: 'flex-end' });
    expect(paper()).toHaveStyle({ width: '100%', maxWidth: `${SHEET_MAX_WIDTH}px`, maxHeight: `${SHEET_MAX_HEIGHT.md}px` });
    expect(paper().style.height).toBe('');
  });

  it.each(['md', 'lg', 'xl'] as const)('takes the bottom ceiling of %s', (size) => {
    renderSheet({ size });
    expect(paper()).toHaveStyle({ maxHeight: `${SHEET_MAX_HEIGHT[size]}px` });
  });

  it('grows nothing in a bottom sheet, so one line never fills the ceiling', () => {
    renderSheet();
    const outer = paper().firstElementChild as HTMLElement;
    for (const node of [outer, outer.firstElementChild, screen.getByTestId('s-content')]) {
      expect(node).toHaveStyle({ flexGrow: '0' });
    }
    cleanup();
    renderSheet({ position: 'right' });
    expect(screen.getByTestId('s-content')).toHaveStyle({ flexGrow: '1' });
  });

  it('spans the window under fullHeight, keeping its ceiling', () => {
    renderSheet({ fullHeight: true });
    expect(paper()).toHaveStyle({ maxWidth: '100%', maxHeight: `${SHEET_MAX_HEIGHT.md}px` });
  });

  it.each([
    [320, 'md', SHEET_SIDE_WIDTH.md.floor],
    [1280, 'lg', SHEET_SIDE_WIDTH.lg.floor],
    [2000, 'lg', 640],
    [2000, 'xl', 800],
  ] as const)('stands on the right at %i wide under size %s', (width, size, expected) => {
    windowIs(width);
    renderSheet({ position: 'right', size });
    expect(screen.getByTestId('s')).toHaveStyle({ flexDirection: 'row', justifyContent: 'flex-end' });
    expect(paper()).toHaveStyle({ width: `${expected}px`, maxWidth: '92%', height: '100%' });
  });

  it('rounds the corners away from its edge, and gives way to a borderRadius', () => {
    const radius = `${createUiTheme().spacing(SHEET_RADIUS_UNITS)}px`;
    renderSheet();
    expect(paper()).toHaveStyle({ borderTopLeftRadius: radius, borderTopRightRadius: radius });
    cleanup();
    renderSheet({ position: 'right' });
    expect(paper()).toHaveStyle({ borderTopLeftRadius: radius, borderBottomLeftRadius: radius });
    cleanup();
    renderSheet({ style: { borderRadius: 0 } });
    expect(getComputedStyle(paper()).borderTopLeftRadius).not.toBe(radius);
  });

  it('takes the lengths of style, over those of its size', () => {
    renderSheet({ style: { maxHeight: '94%', maxWidth: 480 } });
    expect(paper()).toHaveStyle({ maxHeight: '94%', maxWidth: '480px' });
    cleanup();
    renderSheet({ position: 'right', style: { width: 380 } });
    expect(paper()).toHaveStyle({ width: '380px', maxWidth: '100%' });
  });

  it('keeps the maxHeight of style on a right sheet', () => {
    renderSheet({ position: 'right', style: { maxHeight: 300 } });
    expect(paper()).toHaveStyle({ maxHeight: '300px' });
  });

  it('keeps the limits of its size when style holds what only a browser reads', () => {
    renderSheet({ style: { maxHeight: 'calc(100dvh - 8px)' as '1%', maxWidth: 'min(1px, 2px)' as '1%' } });
    expect(paper()).toHaveStyle({ maxHeight: `${SHEET_MAX_HEIGHT.md}px`, maxWidth: `${SHEET_MAX_WIDTH}px` });
    cleanup();
    renderSheet({ position: 'right', style: { width: 'min(1px, 2px)' as '1%' } });
    expect(paper()).toHaveStyle({ width: `${SHEET_SIDE_WIDTH.md.floor}px`, maxWidth: '92%' });
  });

  it('pads the window edges it touches', () => {
    render(
      <SafeAreaInsetsContext.Provider value={PHONE}>
        <Sheet open title="Observação" dataTestId="s">
          corpo
        </Sheet>
      </SafeAreaInsetsContext.Provider>,
    );
    expect(paper()).toHaveStyle({ paddingBottom: '34px' });
  });

  it.each(['light', 'dark'] as const)('reads its paint from the %s theme', (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <Sheet open title="Observação" description="Vai com o pedido" footer="Salvar" dataTestId="s" />
      </UiProvider>,
    );
    const { text, background, divider } = theme.palette;
    expect(paper()).toHaveStyle({ backgroundColor: background.paper });
    expect(screen.getByTestId('s-header-title')).toHaveStyle({ color: text.primary });
    expect(screen.getByText('Vai com o pedido')).toHaveStyle({ color: text.secondary });
    expect(screen.getByText('Salvar')).toHaveStyle({ color: text.primary });
    expect(screen.getByTestId('s-footer')).toHaveStyle({ borderTopColor: divider });
    expect(handles()[0]).toHaveStyle({ backgroundColor: alpha(text.primary, SHEET_HANDLE.alpha) });
  });
});
