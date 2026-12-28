/**
 * A percentage on one of several cards a component draws in a one-column
 * `SettingGrid` is of the row, whose width in px the grid tells its cells.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_SETTING_CARD_COPY as COPY } from '../../../pt-BR';
import { SettingCard } from './SettingCard.native';
import { SettingGrid } from './SettingGrid.native';

let observers: Set<() => void>;
class Observer {
  constructor(private readonly told: (entries: unknown[]) => void) {}
  private readonly run = (): void => this.told([...this.seen].map((target) => ({ target })));
  private readonly seen = new Set<Element>();
  observe(target: Element): void {
    this.seen.add(target);
    observers.add(this.run);
  }
  unobserve(target: Element): void {
    this.seen.delete(target);
  }
  disconnect(): void {
    observers.delete(this.run);
  }
}

beforeEach(() => {
  observers = new Set();
  vi.stubGlobal('ResizeObserver', Observer);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wide = (width: number) => void vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
const resize = (width: number): void => {
  wide(width);
  act(() => observers.forEach((run) => run()));
};
const card = (testID: string, style?: ViewStyle) => (
  <SettingCard title={testID} copy={COPY} onSave={vi.fn()} testID={testID} style={style}>{null}</SettingCard>
);
const Two = ({ style }: { style: ViewStyle }) => <>{card('a', style)}{card('b')}</>;
const look = (testId: string): CSSStyleDeclaration => screen.getByTestId(testId).style;

describe('one of several cards in a one-column SettingGrid (native)', () => {
  it('keeps its share of the row as the grid is resized', async () => {
    wide(300);
    render(<SettingGrid><Two style={{ width: '50%' }} /></SettingGrid>);
    expect([look('a').width, look('a').marginRight]).toEqual(['150px', '150px']);
    resize(310);
    // react-native-web reports the new size a moment after its observer does.
    await waitFor(() => expect([look('a').width, look('a').marginRight]).toEqual(['155px', '155px']));
    expect(look('b').width).toBe('100%');
  });

  it('has a minWidth worked into its width, and none left beside it', () => {
    wide(300);
    render(<SettingGrid><Two style={{ width: 40, minWidth: '50%' }} /></SettingGrid>);
    expect([look('a').width, look('a').minWidth]).toEqual(['150px', '']);
  });
});
