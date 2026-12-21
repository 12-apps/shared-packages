import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { inText } from './in-text.native';

const Slot = ({ children }: { children?: React.ReactNode }) => <View testID="slot">{inText(children)}</View>;

/** Holds state, so a remount shows as a count back at 0. */
function Counter(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Pressable testID="counter" onPress={() => setCount(count + 1)}>
      <RNText>{count}</RNText>
    </Pressable>
  );
}

const items = (names: string[]) => names.map((name) => <RNText key={name}>{name}</RNText>);

describe('inText', () => {
  afterEach(() => vi.restoreAllMocks());

  it('joins a run of text and numbers, a fragment included, into one Text', () => {
    render(<Slot>Mesa {3}<> aberta</></Slot>);
    expect(screen.getByText('Mesa 3 aberta').className).toMatch(/css-text-/);
  });

  it.each([
    ['false', false],
    ['null', null],
  ])('joins the text on both sides of %s into one Text', (_name, hole) => {
    render(<Slot>Pedido {hole}{42}</Slot>);
    expect(screen.getByText('Pedido 42').className).toMatch(/css-text-/);
    expect(screen.getByTestId('slot').children).toHaveLength(1);
  });

  it('draws nothing for an empty string, null or false', () => {
    render(<Slot>{''}{null}{false}</Slot>);
    expect(screen.getByTestId('slot')).toBeEmptyDOMElement();
  });

  it('keeps the order of text and elements', () => {
    render(<Slot>antes<RNText>meio</RNText>depois</Slot>);
    expect(screen.getByTestId('slot')).toHaveTextContent('antesmeiodepois');
  });

  it('keeps two lists with the same keys apart', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<Slot>{items(['a', 'b'])}<>{items(['a', 'b'])}</></Slot>);
    expect(screen.getAllByText('a')).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });

  it('keeps the state of what follows a list that grows or a text that appears', () => {
    const tree = (names: string[], words: string | null) => (
      <Slot>
        {words}
        {items(names)}
        <Counter />
      </Slot>
    );
    const { rerender } = render(tree(['a'], null));
    fireEvent.click(screen.getByTestId('counter'));
    rerender(tree(['a', 'b'], 'dois itens'));
    expect(screen.getByTestId('counter')).toHaveTextContent('1');
  });
});
