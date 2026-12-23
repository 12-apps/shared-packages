/** How a DEVICE knows a summary is cut: it has no `scrollHeight`, and says the lines of a text by an event. */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { SettingToggle } from './SettingToggle.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';

type Drawn = Record<string, unknown>;
const { texts } = vi.hoisted(() => ({ texts: [] as Record<string, unknown>[] }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Text = React.forwardRef<unknown, Drawn>((props, ref) => {
    texts.push(props);
    return React.createElement(actual.Text as React.ElementType, { ...props, ref });
  });
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios' }, Text };
});

afterEach(() => {
  texts.length = 0;
});

const LONG = 'Um resumo por dia, com os pedidos e as comandas abertas';
const counter = (): Drawn => texts.filter((props) => 'onTextLayout' in props).at(-1)!;
const laidOut = (lines: number): void => {
  const onTextLayout = counter().onTextLayout as (event: object) => void;
  act(() => onTextLayout({ nativeEvent: { lines: Array.from({ length: lines }, () => ({})) } }));
};
const info = () => screen.queryByRole('button', { name: COPY.moreInfo });

it('counts the lines on an unseen copy with no limit, and shows the [i] past two', () => {
  render(<SettingToggle title="Avisos" summary={LONG} checked={false} onChange={vi.fn()} copy={COPY} testID="s" />);
  expect(texts.filter((props) => props.testID === 's-summary').at(-1)).toMatchObject({ numberOfLines: 2 });
  expect(counter().numberOfLines).toBeUndefined();
  const copies = screen.getAllByText(LONG);
  expect(copies).toHaveLength(2);
  const unseen = copies[1]?.parentElement;
  expect(unseen).toHaveAttribute('aria-hidden', 'true');
  expect(unseen).toHaveStyle({ position: 'absolute', opacity: '0' });
  laidOut(2);
  expect(info()).toBeNull();
  laidOut(3);
  expect(info()).toBeInTheDocument();
  laidOut(1);
  expect(info()).toBeNull();
});
