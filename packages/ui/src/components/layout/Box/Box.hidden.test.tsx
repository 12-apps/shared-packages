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
    expect(screen.getByTestId('b')).not.toBeVisible();
    expect(screen.getByTestId('b')).toHaveStyle({ display: 'none' });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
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
});
