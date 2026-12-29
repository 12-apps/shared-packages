import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Stepper } from './Stepper.native';

const steps = [{ id: 'a', label: 'Ordered' }, { id: 'b', label: 'Packing' }];

describe('Stepper dense (native)', () => {
  it('sets its labels at 11px, drops the column floor and shortens the connector', () => {
    render(<Stepper steps={steps} activeId="b" size="xs" dense />);
    expect(screen.getByText('Ordered').style).toMatchObject({ fontSize: '11px', lineHeight: '13.75px' });
    expect(screen.getByText('1').style.fontSize).toBe('11px');
    expect(screen.getByTestId('stepper-step-content-0')).toHaveStyle({ minWidth: '0px' });
    expect(screen.getByTestId('stepper-connector-0')).toHaveStyle({ marginLeft: '6px', marginRight: '6px', minWidth: '6px' });
  });

  it('is off by default', () => {
    render(<Stepper steps={steps} activeId="b" size="xs" />);
    expect(screen.getByText('Ordered').style.fontSize).not.toBe('11px');
    expect(screen.getByTestId('stepper-step-content-0')).toHaveStyle({ minWidth: '44px' });
  });
});
