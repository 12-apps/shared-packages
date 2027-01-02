import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Text, type PressableProps, type View, type ViewProps } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TimelineItem } from './Timeline.base';
import { Timeline } from './Timeline.native';
import type { TimelineProps } from './Timeline.types.native';
import { Icon } from '../../../icons/Icon.native';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { UiProvider } from '../../../provider/UiProvider.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/** The reader's text size, which a browser does not have. */
const fontScaleOf = vi.hoisted(() => vi.fn(() => 1));

/** The heading blocks and the pressable cards, as given: react-native-web drops what only a device's reader hears. */
const readerBlocks = vi.hoisted((): ViewProps[] => []);
const pressedCards = vi.hoisted((): PressableProps[] => []);
const activate = (index: number): void => (readerBlocks[index]?.onAccessibilityAction as (() => void) | undefined)?.();
/** Whether each pressable card is one stop for a reader, and what each heading block is to it. */
const cardStops = () => pressedCards.map(({ accessible }) => accessible);
const blockStops = () => readerBlocks.map(({ accessible, accessibilityActions }) => ({ accessible, accessibilityActions }));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const View = forwardRef<HTMLElement, ViewProps>(function View(props, ref) {
    if (props.onAccessibilityAction) readerBlocks.push(props);
    return createElement(native.View, { ...props, ref } as object);
  });
  const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    if (props.testID === 'timeline-card') pressedCards.push(props);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, View, Pressable, useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: fontScaleOf() }) };
});

const readAt = (fontScale: number): void => void fontScaleOf.mockReturnValue(fontScale);

const labels = PT_BR_UI_LABELS.timeline;
const placed: TimelineItem = {
  id: '1',
  title: 'Pedido recebido',
  description: 'Recebemos o seu pedido',
  timestamp: '10:00',
  icon: <Icon name="CheckCircle" size={40} color="error" />,
  color: '#4caf50',
  metadata: { Pedido: '#12345', Situação: 'Confirmado' },
};
const packed: TimelineItem = { id: '2', title: 'Pedido separado', description: 'Tudo na caixa', timestamp: '11:00', color: '#f44336' };
const sent: TimelineItem = { id: '3', title: 'Pedido enviado', timestamp: '14:00' };
const entries = [placed, packed, sent];

const timeline = (props: Partial<TimelineProps> = {}, mode: 'light' | 'dark' = 'light'): React.JSX.Element => (
  <UiProvider theme={{ mode }}>
    <Timeline items={entries} animated={false} labels={labels} {...props} />
  </UiProvider>
);
const draw = (props: Partial<TimelineProps> = {}, mode?: 'light' | 'dark') => render(timeline(props, mode));

const cards = (): HTMLElement[] => screen.queryAllByTestId('timeline-card');
const dots = (): HTMLElement[] => screen.queryAllByTestId('timeline-dot');
const rows = (): HTMLElement[] => screen.queryAllByTestId('timeline-item-container');
const connectors = (): HTMLElement[] => screen.queryAllByTestId('timeline-connector');
const openers = (): HTMLElement[] => screen.queryAllByRole('button', { name: labels.expandDetails });
/** Whether the details that hold these words are laid out, or closed. */
const shown = (words: string): boolean => {
  const { display, visibility } = getComputedStyle(screen.getByText(words).parentElement as Element);
  return display !== 'none' && visibility !== 'hidden';
};
const px = (node: Element | null | undefined, property: string): number => parseFloat(getComputedStyle(node as Element).getPropertyValue(property));

beforeEach(() => {
  readerBlocks.length = 0;
  pressedCards.length = 0;
  fontScaleOf.mockReturnValue(1);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Timeline (native)', () => {
  it('draws one named card and one dot for each entry, in order, with its title a level 6 heading', () => {
    draw({ variant: 'detailed' });
    expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual([
      'Item da linha do tempo: Pedido recebido',
      'Item da linha do tempo: Pedido separado',
      'Item da linha do tempo: Pedido enviado',
    ]);
    expect(screen.getAllByRole('heading', { level: 6 }).map((title) => title.textContent)).toEqual(['Pedido recebido', 'Pedido separado', 'Pedido enviado']);
    expect(screen.getAllByTestId('timeline-timestamp').map((time) => time.textContent)).toEqual(['10:00', '11:00', '14:00']);
    expect(dots()).toHaveLength(3);
  });

  it('joins each dot to the next one, and the last to nothing', () => {
    draw();
    expect(rows().map((row) => within(row).queryAllByTestId('timeline-connector').length)).toEqual([1, 1, 0]);
    expect(connectors()[0]).toHaveStyle({ top: '40px', left: '19px', bottom: '-16px', width: '2px' });
    cleanup();
    draw({ showConnector: false });
    expect(connectors()).toHaveLength(0);
  });

  it('draws no entry for an empty list, and one alone without a line', () => {
    draw({ items: [] });
    expect(screen.getByTestId('timeline-container')).toBeInTheDocument();
    expect(cards()).toHaveLength(0);
    cleanup();
    draw({ items: [placed] });
    expect([cards().length, connectors().length]).toEqual([1, 0]);
  });

  it('answers to either spelling of the test id', () => {
    draw({ testID: 'device' });
    expect(screen.getByTestId('device')).toBeInTheDocument();
    cleanup();
    draw({ 'data-testid': 'web' });
    expect(screen.getByTestId('web')).toBeInTheDocument();
  });

  it('answers in English for a label the caller left out', () => {
    draw({ labels: { expandDetails: 'Abrir' } });
    expect(screen.getAllByRole('button', { name: 'Abrir' })).toHaveLength(2);
    expect(screen.getByRole('article', { name: 'Timeline item: Pedido enviado' })).toBeInTheDocument();
  });

  it('mirrors every second entry of an alternating column, words and action included', () => {
    const action = { label: 'Rastrear', onClick: vi.fn() };
    draw({ alternating: true, variant: 'detailed', items: [...entries, { ...packed, id: '4', action }] });
    expect(rows().map((row) => getComputedStyle(row).flexDirection)).toEqual(['row', 'row-reverse', 'row', 'row-reverse']);
    expect(screen.getAllByRole('heading').map((title) => getComputedStyle(title).textAlign === 'right')).toEqual([false, true, false, true]);
    expect(screen.getAllByTestId('timeline-timestamp').map((time) => getComputedStyle(time).textAlign === 'right')).toEqual([false, true, false, true]);
    expect(screen.getAllByText('Tudo na caixa')[0]).toHaveStyle({ textAlign: 'right' });
    expect(screen.getByRole('button', { name: 'Rastrear' }).parentElement).toHaveStyle({ justifyContent: 'flex-end' });
  });

  it('keeps every entry the same way round without alternating, and side by side', () => {
    draw();
    expect(rows().map((row) => getComputedStyle(row).flexDirection)).toEqual(['row', 'row', 'row']);
    cleanup();
    draw({ alternating: true, orientation: 'horizontal' });
    expect(rows().map((row) => getComputedStyle(row).flexDirection)).toEqual(['column', 'column', 'column']);
    expect(screen.getAllByRole('heading').map((title) => getComputedStyle(title).textAlign === 'right')).toEqual([false, false, false]);
  });

  it('gives side by side entries 280 px each before they scroll', () => {
    draw({ orientation: 'horizontal' });
    expect(rows()[0]).toHaveStyle({ minWidth: '280px' });
    expect(rows()[0]?.parentElement).toHaveStyle({ minWidth: `${3 * 280 + 2 * 16}px` });
    expect(connectors()[0]).toHaveStyle({ left: '40px', top: '19px', width: '240px', height: '2px' });
  });

  it('grows the rail and the entries with the reader text size, as rem does', () => {
    readAt(1.5);
    draw({ orientation: 'horizontal' });
    expect(dots()[0]).toHaveStyle({ width: '60px', height: '60px' });
    expect(rows()[0]).toHaveStyle({ minWidth: '420px' });
    expect(rows()[0]?.parentElement).toHaveStyle({ minWidth: `${3 * 420 + 2 * 16}px` });
  });
});

describe('the dot of a timeline entry (native)', () => {
  it('is a 40 px disc in the entry colour, ringed in paper, with a shadow of its own', () => {
    draw();
    expect(dots()[0]).toHaveStyle({ width: '40px', height: '40px', borderTopLeftRadius: '20px', borderTopWidth: '2px', borderTopColor: '#ffffff' });
    expect(dots()[0]).toHaveStyle({ backgroundColor: '#4caf50' });
    expect(dots()[1]).toHaveStyle({ backgroundColor: '#f44336' });
    expect(getComputedStyle(dots()[0] as Element).boxShadow).toContain('76');
    expect(getComputedStyle(dots()[0] as Element).boxShadow).not.toBe(getComputedStyle(dots()[1] as Element).boxShadow);
  });

  it('gives a house icon the size and ink of the dot, and a plain entry a small disc', () => {
    draw();
    const icon = screen.getByTestId('icon-CheckCircle');
    expect(icon).toHaveAttribute('width', '19.2');
    // White read 2.8 on this green: the nearest shade of it that makes 3.
    expect(icon).toHaveAttribute('fill', 'rgb(71, 71, 71)');
    // MUI's Circle fills 20 of its 24 units: 10.67 px of the 12.8 px icon.
    const discs = screen.getAllByTestId('item-icon-default').map((disc) => getComputedStyle(disc));
    expect(discs.map(({ width, height }) => [parseFloat(width).toFixed(2), parseFloat(height).toFixed(2)])).toEqual([
      ['10.67', '10.67'],
      ['10.67', '10.67'],
    ]);
    expect(discs.map(({ backgroundColor }) => backgroundColor)).toEqual(['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
  });

  it('draws any other icon as given, and wraps a bare word', () => {
    draw({ items: [{ ...sent, icon: <Text testID="own">!</Text> }, { ...packed, icon: '2' }] });
    expect(screen.getByTestId('own')).toHaveTextContent('!');
    const word = screen.getByText('2');
    expect(word).not.toBe(screen.getAllByTestId('item-icon')[1]);
    expect(word.style.fontSize).toBe('16px');
  });
});

describe('the card of a timeline entry (native)', () => {
  it('opens and closes one entry by its toggle, and leaves the others', () => {
    draw();
    expect(shown('Recebemos o seu pedido')).toBe(false);
    const [first, second] = openers() as [HTMLElement, HTMLElement];
    expect(first).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(first);
    expect(shown('Recebemos o seu pedido')).toBe(true);
    expect(shown('Tudo na caixa')).toBe(false);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveAccessibleName(labels.collapseDetails);
    fireEvent.click(second);
    expect(shown('Recebemos o seu pedido')).toBe(true);
    expect(shown('Tudo na caixa')).toBe(true);
    fireEvent.click(first);
    expect(shown('Recebemos o seu pedido')).toBe(false);
    expect(shown('Tudo na caixa')).toBe(true);
  });

  it('holds the width of closed details side by side, out of sight and reach', () => {
    draw({ orientation: 'horizontal' });
    const words = screen.getByText('Recebemos o seu pedido');
    expect(shown('Recebemos o seu pedido')).toBe(false);
    expect(words.parentElement).toHaveStyle({ display: 'flex', height: '0px', overflowY: 'hidden' });
    expect(words.parentElement).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(openers()[0] as HTMLElement);
    expect(shown('Recebemos o seu pedido')).toBe(true);
    expect(words.parentElement).not.toHaveAttribute('aria-hidden', 'true');
  });

  it('has a toggle only where something hides behind it', () => {
    draw();
    expect(cards().map((card) => within(card).queryAllByRole('button').length)).toEqual([1, 1, 0]);
    cleanup();
    draw({ variant: 'compact' });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  describe('an entry with no description', () => {
    const onClick = vi.fn();
    const action = { label: 'Rastrear', onClick };
    const metadata = { Pedido: '#777' };

    beforeEach(() => onClick.mockClear());

    it('opens to its action, which a press then runs', () => {
      draw({ items: [{ ...sent, action }] });
      expect(screen.queryAllByRole('button', { name: 'Rastrear' })).toHaveLength(0);
      fireEvent.click(openers()[0] as HTMLElement);
      fireEvent.click(screen.getByRole('button', { name: 'Rastrear' }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['its metadata', { metadata }],
      ['its metadata and its action', { metadata, action }],
    ])('opens to %s', (_what, details) => {
      draw({ items: [{ ...sent, ...details }] });
      expect(screen.queryAllByRole('button', { name: 'Rastrear' })).toHaveLength(0);
      fireEvent.click(openers()[0] as HTMLElement);
      expect(screen.getByTestId('timeline-metadata')).toBeVisible();
      expect(screen.queryAllByRole('button', { name: 'Rastrear' })).toHaveLength('action' in details ? 1 : 0);
    });

    it('has no toggle over empty metadata', () => {
      draw({ items: [{ ...sent, metadata: {} }] });
      expect(openers()).toHaveLength(0);
    });

    it('shows them at once when detailed, with no toggle, and never when compact', () => {
      const items = [{ ...sent, metadata, action }];
      draw({ items, variant: 'detailed' });
      expect([openers().length, screen.queryAllByRole('button', { name: 'Rastrear' }).length, screen.queryAllByTestId('timeline-metadata').length]).toEqual([0, 1, 1]);
      cleanup();
      draw({ items, variant: 'compact' });
      expect([screen.queryAllByRole('button').length, screen.queryAllByTestId('timeline-metadata').length]).toEqual([0, 0]);
    });
  });

  it('gives the toggle a finger of 44 px in the 34 it takes, and the keyboard a stop', () => {
    draw({ variant: 'detailed' });
    const toggle = openers()[0] as HTMLElement;
    expect(toggle).toHaveStyle({ width: '44px', height: '44px', marginTop: '-5px', marginLeft: '-5px' });
    expect(toggle).toHaveAttribute('tabindex', '0');
    expect(toggle).not.toBeDisabled();
    expect(within(toggle).getByTestId('ExpandMoreIcon')).toBeInTheDocument();
  });

  it('shows the details of a detailed entry at once, and claims no state for its toggle', () => {
    draw({ variant: 'detailed' });
    expect(shown('Recebemos o seu pedido')).toBe(true);
    expect(openers()[0]).not.toHaveAttribute('aria-expanded');
  });

  it('prints a compact entry whole, in small type and with no heading or metadata', () => {
    draw({ variant: 'compact' });
    expect(screen.getByText('Recebemos o seu pedido').style.fontSize).toBe('12px');
    expect(screen.getByText('Pedido recebido').style.fontSize).toBe('14px');
    expect(px(cards()[0], 'padding-left')).toBe(12);
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(screen.queryAllByTestId('timeline-metadata')).toHaveLength(0);
  });

  it('prints each metadata pair on its own chip', () => {
    draw({ variant: 'detailed' });
    expect(screen.getAllByTestId('timeline-metadata').map((chip) => chip.textContent)).toEqual(['Pedido: #12345', 'Situação: Confirmado']);
  });

  it('keeps the lines of a wrapped chip off its edge, inside the 24 px of one line', () => {
    draw({ variant: 'detailed' });
    const chip = screen.getByText('Pedido: #12345');
    const box = chip.parentElement;
    expect(px(box, 'padding-top')).toBe(2);
    expect(parseFloat(chip.style.lineHeight) + 2 * (px(box, 'padding-top') + px(box, 'border-top-width'))).toBe(px(box, 'min-height'));
  });

  it.each(['light', 'dark'] as const)('writes the time in 12 px capitals of the second ink, on a ringed card, in %s', (mode) => {
    draw({}, mode);
    const time = screen.getAllByTestId('timeline-timestamp')[0] as HTMLElement;
    expect([time.style.fontSize, time.style.textTransform]).toEqual(['12px', 'uppercase']);
    expect(time.style.color).toBe(screen.getByText('Recebemos o seu pedido').style.color);
    expect(time.style.color).not.toBe(screen.getByText('Pedido recebido').style.color);
    expect(cards()[0]).toHaveStyle({ borderTopWidth: '1px', borderTopStyle: 'solid' });
  });

  it('hands the entry pressed to the caller, and not for its toggle or its action', () => {
    const onItemClick = vi.fn();
    const onClick = vi.fn();
    draw({ variant: 'detailed', onItemClick, items: [{ ...placed, action: { label: 'Rastrear', onClick } }, packed] });
    fireEvent.click(openers()[0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Rastrear' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onItemClick).not.toHaveBeenCalled();
    fireEvent.click(cards()[1] as HTMLElement);
    expect(onItemClick.mock.calls).toEqual([[packed]]);
  });

  it('lifts a pressed card that has a press, and leaves one without', () => {
    vi.useFakeTimers();
    const press = (card: HTMLElement): void => {
      fireEvent.mouseDown(card, { button: 0 });
      act(() => void vi.advanceTimersByTime(200));
    };
    draw({ onItemClick: vi.fn() });
    expect(getComputedStyle(cards()[0] as Element).transform).not.toContain('translateY');
    press(cards()[0] as HTMLElement);
    expect(cards()[0]).toHaveStyle({ transform: 'translateY(-2px)', boxShadow: ELEVATION_SHADOWS[8] });
    cleanup();
    draw();
    press(cards()[0] as HTMLElement);
    expect(getComputedStyle(cards()[0] as Element).transform).not.toContain('translateY');
  });

  it('gives the 31 px action a finger of 44', () => {
    draw({ variant: 'detailed', items: [{ ...placed, action: { label: 'Rastrear', onClick: vi.fn() } }] });
    const button = screen.getByRole('button', { name: 'Rastrear' });
    const face = button.firstElementChild;
    const drawn = parseFloat(screen.getByText('Rastrear').style.lineHeight) + 2 * px(face, 'padding-top');
    expect(drawn).toBeCloseTo(30.75);
    expect(drawn + 2 * px(button, 'padding-top')).toBeCloseTo(44);
    expect(px(button, 'margin-top')).toBeCloseTo(-px(button, 'padding-top'));
  });

  it('lets a long action label wrap inside its card', () => {
    draw({ variant: 'detailed', items: [{ ...placed, action: { label: 'Acompanhar o encaminhamento', onClick: vi.fn() } }] });
    expect(screen.getByRole('button', { name: 'Acompanhar o encaminhamento' })).toHaveStyle({ flexShrink: '1' });
  });

  it('rings the toggle and the action for a keyboard, and not for a finger', () => {
    // jsdom does not work out `:focus-visible`: the browser's verdict is supplied.
    const byKeyboard = vi.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(true);
    draw({ variant: 'detailed', items: [{ ...placed, action: { label: 'Rastrear', onClick: vi.fn() } }] });
    const toggle = openers()[0] as HTMLElement;
    const action = screen.getByRole('button', { name: 'Rastrear' });
    const rings = (): string[] => [toggle.style.outlineWidth, (action.firstElementChild as HTMLElement).style.outlineWidth];
    const plain = rings();
    fireEvent.focusIn(toggle);
    fireEvent.focusIn(action);
    expect(rings()).toEqual(['2px', '2px']);
    fireEvent.focusOut(toggle);
    fireEvent.focusOut(action);
    byKeyboard.mockReturnValue(false);
    fireEvent.focusIn(toggle);
    fireEvent.focusIn(action);
    expect(rings()).toEqual(plain);
  });

  it('gives a device reader the press on the heading block, only where a card has one', () => {
    draw({ onItemClick: vi.fn() });
    expect(screen.queryAllByRole('button', { name: /Pedido/ })).toHaveLength(0);
    // The card itself is no stop, for a keyboard or for a reader: either one would hide the controls inside it.
    expect(cards().map((card) => card.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1']);
    expect(cardStops()).toEqual([false, false, false]);
    cleanup();
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const onItemClick = vi.fn();
    draw({ onItemClick });
    expect(screen.getAllByRole('button', { name: /Pedido/ })).toHaveLength(3);
    const stop = { accessible: true, accessibilityActions: [{ name: 'activate' }] };
    expect(blockStops()).toEqual([stop, stop, stop]);
    activate(1);
    expect(onItemClick.mock.calls).toEqual([[packed]]);
    cleanup();
    draw();
    expect(screen.queryAllByRole('button', { name: /Pedido/ })).toHaveLength(0);
  });
});
