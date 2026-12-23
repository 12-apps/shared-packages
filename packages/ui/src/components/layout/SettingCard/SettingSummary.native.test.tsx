/**
 * The summary cut at two lines, and the [i] that holds the rest. jsdom lays
 * nothing out, so the two heights a browser gives are stubbed; what is really
 * drawn is the stories' and the harness's.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingGroup } from './SettingGroup.native';
import { SettingToggle } from './SettingToggle.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';

const LONG = 'Receba um resumo por dia com os pedidos, as comandas abertas e o que ficou para amanhã';
const heights = (text: number, box: number): void => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(text);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(box);
};
const cut = (): void => heights(80, 40);
const fits = (): void => heights(40, 40);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const toggle = (props: Partial<SettingToggleProps> = {}) => (
  <SettingToggle title="Avisos" summary={LONG} checked={false} onChange={vi.fn()} copy={COPY} testID="s" {...props} />
);
const info = () => screen.queryByRole('button', { name: COPY.moreInfo });

describe('a summary of more than two lines (native)', () => {
  it('is cut at two, and an [i] on the title row holds the whole of it', () => {
    cut();
    render(toggle());
    expect(screen.getByTestId('s-summary').style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(screen.getByTestId('s-title').parentElement).toContainElement(info());
    fireEvent.click(info()!);
    expect(screen.getByRole('tooltip')).toHaveTextContent(LONG);
  });

  it('has no [i] while the summary fits, at any length of text', () => {
    fits();
    render(toggle());
    expect(info()).toBeNull();
  });

  it('never flips the switch from the [i], nor from the bubble it opens', async () => {
    cut();
    const onChange = vi.fn();
    render(toggle({ onChange }));
    // A flip reaches the host a tick after the press, so each press is let through.
    const press = async (target: HTMLElement): Promise<void> => {
      await act(async () => void fireEvent.click(target));
    };
    await press(info()!);
    await press(screen.getByRole('tooltip'));
    // The room round the target, which no control there takes.
    await press(screen.getByTestId('s-title').nextElementSibling as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
    await press(screen.getByTestId('s'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('is a 40px target whose extra size is handed back to the row', () => {
    cut();
    render(toggle());
    expect(info()).toHaveStyle({ width: '40px', height: '40px' });
    const holder = screen.getByTestId('s-title').nextElementSibling;
    expect(holder).toHaveStyle({ marginTop: '-12px', marginBottom: '-12px', marginLeft: '-8px', marginRight: '-8px' });
  });

  it('shows a ring while the keyboard is on it', () => {
    cut();
    render(toggle());
    expect(info()).not.toHaveStyle({ outlineStyle: 'solid' });
    act(() => void HTMLElement.prototype.focus.call(info()!));
    expect(info()).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px' });
  });

  it('measures again when the text changes and when its box does', () => {
    // react-native-web makes one of its own, for `onLayout`, and keeps it.
    const listeners: ((entries: object[]) => void)[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(notify: (entries: object[]) => void) { listeners.push(notify); }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    });
    fits();
    const { rerender } = render(toggle());
    cut();
    rerender(toggle({ summary: `${LONG}, com o valor de cada uma` }));
    expect(info()).toBeInTheDocument();
    fits();
    act(() => listeners.forEach((notify) => notify([])));
    expect(info()).toBeNull();
  });

  it('stays whole, with no [i], beside a host`s own `titleAction`', () => {
    cut();
    render(toggle({ titleAction: <Text>ajuda</Text> }));
    expect(info()).toBeNull();
    expect(screen.getByTestId('s-summary').style.getPropertyValue('-webkit-line-clamp')).toBe('');
  });

  it('stays whole, with no [i], as a node', () => {
    cut();
    render(toggle({ summary: <Text>{LONG}</Text> }));
    expect(info()).toBeNull();
    expect(screen.getByText(LONG).style.getPropertyValue('-webkit-line-clamp')).toBe('');
  });

  it('does the same on a group, and names the [i] after the title with no `moreInfo`', () => {
    cut();
    const { moreInfo: _moreInfo, ...copy } = COPY;
    render(
      <SettingGroup title="Entrega" summary={LONG} checked onChange={vi.fn()} copy={copy} inactiveHint="Ative" testID="g">{null}</SettingGroup>,
    );
    expect(screen.getByRole('button', { name: 'Entrega' })).toBeInTheDocument();
  });
});
