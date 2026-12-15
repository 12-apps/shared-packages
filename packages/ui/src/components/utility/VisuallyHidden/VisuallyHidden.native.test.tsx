import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { VisuallyHidden } from './VisuallyHidden.native';

describe('VisuallyHidden (native)', () => {
  it('is a one-point text out of the flow, its ink transparent, still in the tree', () => {
    render(<VisuallyHidden testID="h">3 devices</VisuallyHidden>);
    const hidden = screen.getByTestId('h');
    expect(hidden).toHaveTextContent('3 devices');
    expect(hidden).toHaveStyle({ position: 'absolute', width: '1px', height: '1px', color: 'rgba(0,0,0,0.00)' });
    expect(hidden).not.toHaveAttribute('aria-hidden');
  });

  it('takes every spelling of the test id and a nativeID', () => {
    render(
      <>
        <VisuallyHidden dataTestId="a" nativeID="label-a">a</VisuallyHidden>
        <VisuallyHidden {...{ 'data-testid': 'b' }}>b</VisuallyHidden>
      </>,
    );
    expect(screen.getByTestId('a')).toHaveAttribute('id', 'label-a');
    expect(screen.getByTestId('b')).toHaveTextContent('b');
  });
});
