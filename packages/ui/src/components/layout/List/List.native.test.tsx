import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { List } from './List.native';
import { Text } from '../../typography/Text/Text.native';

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

  it('draws a bullet in a 20dp indent per row with bullets, hidden from the screen reader', () => {
    render(
      <List bullets dataTestId="steps">
        <List.Item testID="a">
          <Text>Caixa</Text>
          <List dataTestId="inner">
            <List.Item>
              <Text>Gaveta</Text>
            </List.Item>
          </List>
        </List.Item>
        <List.Item>
          <Text>Balança</Text>
        </List.Item>
      </List>,
    );
    expect(screen.getByTestId('steps')).toHaveAttribute('role', 'list');
    expect(screen.getByTestId('a')).toHaveAttribute('role', 'listitem');
    // Two rows, two bullets: the plain list inside the first draws none.
    const bullets = screen.getAllByText('•');
    expect(bullets).toHaveLength(2);
    expect(within(screen.getByTestId('inner')).queryByText('•')).toBeNull();
    for (const bullet of bullets) {
      expect(bullet.parentElement).toHaveAttribute('aria-hidden', 'true');
      expect(bullet.parentElement).toHaveStyle({ width: '20px' });
    }
  });

  it('draws no bullet without the option', () => {
    render(
      <List>
        <List.Item testID="a">
          <Text>Caixa</Text>
        </List.Item>
      </List>,
    );
    expect(screen.queryByText('•')).toBeNull();
    expect(screen.getByTestId('a')).toHaveTextContent(/^Caixa$/);
  });
});
