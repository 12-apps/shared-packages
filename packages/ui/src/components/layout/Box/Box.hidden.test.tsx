import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';

function Counter(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return <button type="button" onClick={() => setCount(count + 1)}>{count}</button>;
}

describe('Box hidden (web)', () => {
  it.each([
    ['a column', {}],
    ['a grid', { columns: 2 }],
  ])('%s is not drawn, whatever display the box sets, and is out of reach', (_, props) => {
    render(<Box {...props} hidden dataTestId="b"><Counter /></Box>);
    expect(screen.getByTestId('b')).toHaveStyle({ display: 'none' });
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('is drawn with hidden={false}', () => {
    render(<Box hidden={false} dataTestId="b"><Counter /></Box>);
    expect(screen.getByTestId('b')).toBeVisible();
    expect(screen.getByTestId('b')).not.toHaveAttribute('hidden');
  });

  it('keeps the state of what it holds', () => {
    const { rerender } = render(<Box hidden={false}><Counter /></Box>);
    fireEvent.click(screen.getByRole('button'));
    rerender(<Box hidden><Counter /></Box>);
    rerender(<Box hidden={false}><Counter /></Box>);
    expect(screen.getByRole('button')).toHaveTextContent('1');
  });

  it('is no child for the rule of a `divided` box', () => {
    render(<Box divided><Box hidden /><Box dataTestId="a" /><Box hidden /><Box dataTestId="b" /></Box>);
    expect(screen.getByTestId('a')).not.toHaveStyle({ borderTopStyle: 'solid' });
    expect(screen.getByTestId('b')).toHaveStyle({ borderTopStyle: 'solid' });
  });
});
