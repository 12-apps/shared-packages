/**
 * What a native `Card` hands on in its two branches, plain and pressable: the
 * grid's word to the cards it holds, and the host's style over its own look.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Card } from './Card.native';
import type { CardProps } from './Card.types.native';
import { PT_BR_SETTING_CARD_COPY as COPY } from '../../../pt-BR';
import { CardGrid } from '../CardGrid/CardGrid.native';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingGrid } from '../SettingCard/SettingGrid.native';

afterEach(() => vi.restoreAllMocks());

const id = (testId: string): HTMLElement => screen.getByTestId(testId);
const One = ({ children }: { children: React.ReactNode }) => <>{children}</>;
const branches: [string, Partial<CardProps>][] = [
  ['plain', {}],
  ['pressable', { onPress: vi.fn() }],
];

describe.each(branches)('a %s Card among several of one component (native)', (_kind, props) => {
  it('has the row of a SettingGrid while a setting card in it is open', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
    render(
      <SettingGrid>
        <One>
          <Card testID="a" {...props}>
            <SettingCard title="s" copy={COPY} onSave={vi.fn()} testID="s">{null}</SettingCard>
          </Card>
          <Card testID="b">b</Card>
        </One>
      </SettingGrid>,
    );
    expect(id('a').style.width).toMatch(/^322\.6/);
    await act(async () => void fireEvent.click(id('s-edit')));
    expect(id('a').style.width).toBe('100%');
    expect(id('b').style.width).toMatch(/^322\.6/);
  });

  it('draws the border and ground of the host over its accent', () => {
    const style: ViewStyle = { borderWidth: 7, backgroundColor: 'rgb(1, 2, 3)' };
    render(
      <CardGrid cardWidth={130}>
        <One>
          <Card testID="a" accent="warning" accentSide="all" style={style} {...props}>a</Card>
          <Card testID="b">b</Card>
        </One>
      </CardGrid>,
    );
    expect(id('a')).toHaveStyle({ borderTopWidth: '7px', backgroundColor: 'rgb(1, 2, 3)' });
  });
});

describe('a pressed Card (native)', () => {
  it('keeps the ground of the host, where its own would change', async () => {
    const ground = (testId: string): string => getComputedStyle(id(testId)).backgroundColor;
    render(
      <>
        <Card testID="own" variant="glass" interactive onPress={vi.fn()}>own</Card>
        <Card testID="host" variant="glass" interactive onPress={vi.fn()} style={{ backgroundColor: 'rgb(1, 2, 3)' }}>host</Card>
      </>,
    );
    const rest = ground('own');
    fireEvent.mouseDown(id('own'), { button: 0 });
    await waitFor(() => expect(ground('own')).not.toBe(rest));
    fireEvent.mouseUp(id('own'), { button: 0 });
    const atRest = id('host').style.cssText;
    fireEvent.mouseDown(id('host'), { button: 0 });
    await waitFor(() => expect(id('host').style.cssText).not.toBe(atRest));
    expect(ground('host')).toBe('rgb(1, 2, 3)');
  });
});
