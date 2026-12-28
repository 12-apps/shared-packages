import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { BoxInput } from './index';

function Cep() {
  const [cep, setCep] = React.useState('');
  return <BoxInput type="text" inputMode="numeric" aria-label="CEP" value={cep} onChange={(event) => setCep(event.target.value)} />;
}

describe('BoxInput (web)', () => {
  it('is a controlled field', () => {
    render(<Cep />);
    fireEvent.change(screen.getByRole('textbox', { name: 'CEP' }), { target: { value: '0131' } });
    expect(screen.getByRole('textbox')).toHaveValue('0131');
    expect(screen.getByRole('textbox')).toHaveAttribute('inputmode', 'numeric');
  });

  it('takes a file through its ref and its accept', () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<BoxInput ref={ref} type="file" accept="image/png" aria-label="Photo" />);
    expect(screen.getByLabelText('Photo')).toHaveAttribute('accept', 'image/png');
    expect(ref.current?.files).toHaveLength(0);
  });

  it('types the shapes the screens write', () => {
    const nodes = [
      <BoxInput
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<HTMLInputElement | null>();
        }}
        onChange={(event) => {
          expectTypeOf(event).toEqualTypeOf<React.ChangeEvent<HTMLInputElement>>();
        }}
        onKeyDown={(event) => event.key}
        onPaste={(event: React.ClipboardEvent<HTMLInputElement>) => void event}
        type="range"
        min={0}
        max={4}
        sx={{ width: 40 }}
      />,
      <BoxInput onChange={(event: { target: { value: string } }) => void event} />,
      // @ts-expect-error an input holds no children
      <BoxInput>x</BoxInput>,
      // @ts-expect-error the element is the component's own
      <BoxInput component="div" />,
    ];
    expect(nodes).toHaveLength(4);
  });
});
