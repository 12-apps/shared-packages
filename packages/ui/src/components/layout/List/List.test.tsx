import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { List } from './List';
import { Card } from '../Card/Card';

describe('List (web)', () => {
  it('is a bare <ul> in a column, its rows 12px apart at gap 1.5', () => {
    render(
      <List gap={1.5} dataTestId="install-prerequisites">
        <List.Item dataTestId="a">Caixa</List.Item>
        <List.Item>Balança</List.Item>
      </List>,
    );
    const list = screen.getByTestId('install-prerequisites');
    expect(list.tagName).toBe('UL');
    expect(list).toHaveStyle({
      marginTop: '0px',
      paddingLeft: '0px',
      listStyle: 'none',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
    });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe(screen.getByTestId('a'));
    expect(rows[0]).not.toHaveAttribute('style');
  });

  it('takes an accent card as a row of its own', () => {
    render(
      <List aria-label="Pré-requisitos">
        <Card accent="warning" surface="transparent" as="li" dataTestId="row">
          x
        </Card>
      </List>,
    );
    const list = screen.getByRole('list', { name: 'Pré-requisitos' });
    expect(within(list).getByRole('listitem')).toBe(screen.getByTestId('row'));
    expect(list).toHaveStyle({ gap: '0px' });
  });

  it('draws a disc in a 20px indent with bullets, still a <ul> of <li>', () => {
    render(
      <List bullets gap={0.5} dataTestId="steps">
        <List.Item>
          a
          <List dataTestId="inner">
            <List.Item>b</List.Item>
          </List>
        </List.Item>
      </List>,
    );
    const list = screen.getByTestId('steps');
    expect(list.tagName).toBe('UL');
    expect(list.firstElementChild?.tagName).toBe('LI');
    expect(list).toHaveStyle({ listStyle: 'disc', paddingLeft: '20px', marginTop: '0px', gap: '4px' });
    // A plain list inside it draws none.
    expect(screen.getByTestId('inner')).toHaveStyle({ listStyle: 'none', paddingLeft: '0px' });
  });
});
