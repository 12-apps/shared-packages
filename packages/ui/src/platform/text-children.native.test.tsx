import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { plainText, renderTextChildren, textContent } from './text-children';

const style = { fontSize: 16 } as const;

/** A host that renders its children the way `Alert` and `Button` do. */
function Host({ children, lines }: { children?: React.ReactNode; lines?: number }): React.JSX.Element {
  return <View testID="host">{renderTextChildren(children, style, lines)}</View>;
}

/**
 * The rule this file pins: consecutive text children FLOW as one sentence,
 * and an element child breaks the run. The harness caught the opposite — an
 * alert body reading "O corpo do alerta na variante / success / ." down three
 * lines — which is what a per-child wrapper does.
 */
describe('renderTextChildren', () => {
  it('flows a run of text and number children as one line', () => {
    const total = 3;
    render(<Host>O total é {total}.</Host>);
    const host = screen.getByTestId('host');
    expect(host.childElementCount).toBe(1);
    expect(host.textContent).toBe('O total é 3.');
  });

  it('breaks the run around an element child, as a block would on the web', () => {
    render(
      <Host>
        antes
        <View testID="block" />
        depois
      </Host>,
    );
    const host = screen.getByTestId('host');
    expect(host.childElementCount).toBe(3);
    expect(host.firstElementChild).toHaveTextContent('antes');
    expect(host.lastElementChild).toHaveTextContent('depois');
    expect(screen.getByTestId('block')).toBeInTheDocument();
  });

  it('flattens a fragment, which React.Children.toArray does not look inside', () => {
    const total = 3;
    render(
      <Host>
        <>O total é {total}.</>
      </Host>,
    );
    const host = screen.getByTestId('host');
    expect(host.childElementCount).toBe(1);
    expect(host.textContent).toBe('O total é 3.');
  });

  it('keeps the elements of two fragments apart', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <Host>
        <><View testID="a" /><View testID="b" /></>
        <><View testID="c" /><View testID="d" /></>
      </Host>,
    );
    expect(screen.getByTestId('host').childElementCount).toBe(4);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps an element apart from a fragment whose key holds a dot or a colon', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <Host>
        <React.Fragment key="x"><View /></React.Fragment>
        <View key="x.0" />
        <View key="x:.0" />
        {[<React.Fragment key="y"><View /></React.Fragment>, <View key="y:.0" />]}
      </Host>,
    );
    expect(screen.getByTestId('host').childElementCount).toBe(5);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps the elements of nested fragments apart, and their state', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = (words: string): React.JSX.Element => (
      <Host>
        <>
          <><TextInput testID="a" /><View /></>
          <>{words}<TextInput testID="b" /></>
        </>
        <><><TextInput testID="c" /></></>
      </Host>
    );
    const { rerender } = render(view(''));
    const fields = ['a', 'b', 'c'].map((id) => screen.getByTestId(id));
    rerender(view('Total'));
    expect(screen.getByTestId('host').childElementCount).toBe(5);
    expect(['a', 'b', 'c'].map((id) => screen.getByTestId(id))).toEqual(fields);
    fields.forEach((field) => expect(field).toBeInTheDocument());
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('draws no leftover when a mapped list gains a lead and then loses an item', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = (lead: string | null, names: string[]): React.JSX.Element => (
      <Host>
        {lead}
        {names.map((name) => <React.Fragment key={name}><Text>{name}</Text>, </React.Fragment>)}
      </Host>
    );
    const { rerender } = render(view(null, ['A', 'B']));
    const host = screen.getByTestId('host');
    expect(host.textContent).toBe('A, B, ');
    rerender(view('Marcas: ', ['A', 'B']));
    expect(host.textContent).toBe('Marcas: A, B, ');
    rerender(view(null, ['B']));
    expect(host.textContent).toBe('B, ');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps the state of an element while the text before it comes and goes', () => {
    function Field(): React.JSX.Element {
      const [value, setValue] = React.useState('');
      return <TextInput testID="field" value={value} onChangeText={setValue} />;
    }
    const view = (words: string | false, inFragment: boolean): React.JSX.Element => {
      const count = words ? 2 : null;
      return <Host>{inFragment ? <>{words} {count}<Field /></> : [words, count, <Field key="field" />]}</Host>;
    };
    for (const inFragment of [false, true]) {
      const { rerender, unmount } = render(view('Total', inFragment));
      fireEvent.change(screen.getByTestId('field'), { target: { value: 'arroz' } });
      rerender(view(false, inFragment));
      expect(screen.getByTestId('field')).toHaveValue('arroz');
      rerender(view('Outro total', inFragment));
      expect(screen.getByTestId('field')).toHaveValue('arroz');
      unmount();
    }
  });

  it('renders nothing for no children', () => {
    render(<Host />);
    expect(screen.getByTestId('host').childElementCount).toBe(0);
  });

  it('clips to one line when asked, for a button label', () => {
    render(<Host lines={1}>Salvar alterações</Host>);
    // react-native-web renders numberOfLines as a line clamp.
    expect(screen.getByTestId('host').firstElementChild).toHaveTextContent('Salvar alterações');
  });
});

describe('textContent', () => {
  it('reads the words through elements and fragments, and nothing else', () => {
    expect(
      textContent(
        <>
          CEP {3}
          <View>
            <Host>, no recibo</Host>
          </View>
          {null}
          {false}
        </>,
      ),
    ).toBe('CEP 3, no recibo');
    expect(textContent(undefined)).toBe('');
  });
});

describe('plainText', () => {
  it('reads text, numbers and fragments of them as one sentence', () => {
    expect(plainText(['O total é ', 3, '.'])).toBe('O total é 3.');
    expect(
      plainText(
        <>
          a<>b</>
        </>,
      ),
    ).toBe('ab');
  });

  it('is null as soon as one child is an element, and empty for no children', () => {
    expect(plainText(['a', <View key="v" />])).toBeNull();
    expect(plainText(undefined)).toBe('');
  });
});
