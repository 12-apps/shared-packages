import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { List } from './List.native';

describe('List (native)', () => {
  it('is a column of list items, gap in spacing units', () => {
    render(
      <List gap={1.5} dataTestId="l" aria-label="Pré-requisitos">
        <List.Item testID="a">Caixa</List.Item>
        <List.Item>Balança</List.Item>
      </List>,
    );
    const list = screen.getByTestId('l');
    expect(list).toHaveAttribute('role', 'list');
    expect(list).toHaveAttribute('aria-label', 'Pré-requisitos');
    expect(list).toHaveStyle({ flexDirection: 'column', gap: '12px' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe(screen.getByTestId('a'));
  });

  it('answers to the default test id', () => {
    render(<List />);
    expect(screen.getByTestId('list')).toBeInTheDocument();
  });
});
