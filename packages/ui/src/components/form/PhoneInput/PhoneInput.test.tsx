import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_PHONE_INPUT_COPY } from '../../../pt-BR';
import { PhoneInput } from './PhoneInput';

/**
 * FUT-9118: `formatAsYouType` masks the web field while the person types,
 * where the default writes the number out only on blur. One adopter's
 * super-admin prospect form passes it.
 */
const field = (): HTMLInputElement => screen.getByRole('textbox') as HTMLInputElement;

describe('PhoneInput (web) formatAsYouType', () => {
  it('masks the number with the country mask while typing', () => {
    const onChange = vi.fn();
    render(<PhoneInput copy={PT_BR_PHONE_INPUT_COPY} label="Telefone" countryCode="BR" formatAsYouType onChange={onChange} />);
    fireEvent.change(field(), { target: { value: '11987654321' } });
    expect(field()).toHaveValue('(11) 98765-4321');
    expect(onChange).toHaveBeenLastCalledWith('(11) 98765-4321', true, 'BR');
  });

  it('keeps the mask on blur rather than writing the number out again', () => {
    render(<PhoneInput copy={PT_BR_PHONE_INPUT_COPY} label="Telefone" countryCode="BR" formatAsYouType />);
    fireEvent.change(field(), { target: { value: '11987654321' } });
    fireEvent.blur(field());
    expect(field()).toHaveValue('(11) 98765-4321');
  });

  it('without it, leaves what is typed until the person leaves the field', () => {
    render(<PhoneInput copy={PT_BR_PHONE_INPUT_COPY} label="Telefone" countryCode="BR" />);
    fireEvent.change(field(), { target: { value: '11987654321' } });
    expect(field()).toHaveValue('11987654321');
    fireEvent.blur(field());
    expect(field()).not.toHaveValue('11987654321');
  });
});
