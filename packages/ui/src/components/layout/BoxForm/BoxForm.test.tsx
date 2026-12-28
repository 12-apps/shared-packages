import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxButton } from '../BoxButton';
import { BoxInput } from '../BoxInput';
import { BoxForm } from './index';

describe('BoxForm (web)', () => {
  it('submits with a submitting button, and not with a plain one', () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <BoxForm onSubmit={onSubmit} aria-label="Address">
        <BoxInput aria-label="CEP" />
        <BoxButton type="button">Cancel</BoxButton>
        <BoxButton type="submit">Save</BoxButton>
      </BoxForm>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('form', { name: 'Address' })).toBeInTheDocument();
  });

  it('is a column with a gap, puts the divider between the fields, and is a plain block with neither', () => {
    render(
      <>
        <BoxForm gap={1} divider={<hr />} dataTestId="stack"><i /><i /></BoxForm>
        <BoxForm dataTestId="plain" />
      </>,
    );
    expect(screen.getByTestId('stack')).toHaveStyle({ display: 'flex', flexDirection: 'column', gap: '8px' });
    expect(screen.getByTestId('stack').innerHTML).toBe('<i></i><hr><i></i>');
    expect(screen.getByTestId('plain')).toHaveStyle({ display: 'block' });
  });

  it('types the shapes the screens write', () => {
    const ref = React.createRef<HTMLFormElement>();
    const nodes = [
      <BoxForm
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<HTMLFormElement | null>();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          expectTypeOf(event.currentTarget).toEqualTypeOf<HTMLFormElement & EventTarget>();
        }}
        onKeyDown={(event) => event.key}
        noValidate
        sx={{ p: 1 }}
      />,
      <BoxForm ref={ref} onSubmit={(event: React.FormEvent) => event.preventDefault()} />,
      <BoxForm onSubmit={(event: { preventDefault(): void }) => event.preventDefault()} />,
      // @ts-expect-error the element is the component's own
      <BoxForm component="div" />,
    ];
    expect(nodes).toHaveLength(4);
  });
});
