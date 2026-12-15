import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Dashboard, markDashboardSlot } from './Dashboard.native';
import { useDashboardContext } from './DashboardContext';

/** THE NATIVE `Dashboard`: the root, Header and Body under the web's test ids and slot order. */
describe('Dashboard (native)', () => {
  it('names each part from testIdPrefix, with the title as the page heading', () => {
    render(
      <Dashboard testIdPrefix="devices-hub">
        <Dashboard.Header title="Aparelhos">
          <Dashboard.Spacer />
          <Dashboard.Action>
            <button type="button">Instalar</button>
          </Dashboard.Action>
        </Dashboard.Header>
        <Dashboard.Body>lista</Dashboard.Body>
      </Dashboard>,
    );
    expect(screen.getByTestId('devices-hub')).toBeTruthy();
    const header = screen.getByTestId('devices-hub-header');
    expect(screen.getByRole('heading', { level: 1, name: 'Aparelhos' })).toBeTruthy();
    expect(header.contains(screen.getByRole('button', { name: 'Instalar' }))).toBe(true);
    expect(screen.getByTestId('devices-hub-body').textContent).toBe('lista');
  });

  it('defaults the prefix to "dashboard"', () => {
    render(
      <Dashboard>
        <Dashboard.Body>x</Dashboard.Body>
      </Dashboard>,
    );
    expect(screen.getByTestId('dashboard-body')).toBeTruthy();
  });

  it('draws the header above the body whatever the order they are written in, a marked wrapper included', () => {
    function HubHeader(): React.JSX.Element {
      return <Dashboard.Header title={<span>Aparelhos</span>} />;
    }
    markDashboardSlot(HubHeader, 'header');
    render(
      <Dashboard testIdPrefix="hub">
        <span>solto</span>
        <Dashboard.Body>corpo</Dashboard.Body>
        <HubHeader />
      </Dashboard>,
    );
    const root = screen.getByTestId('hub');
    const order = Array.from(root.children).map((node) => node.getAttribute('data-testid') ?? node.textContent);
    expect(order).toEqual(['hub-header', 'hub-body', 'solto']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aparelhos');
  });

  it('shares its context with the parts it holds', () => {
    function Reader(): React.JSX.Element {
      const { testIdPrefix, activeFilterCount, filtersVisible } = useDashboardContext();
      return <span>{`${testIdPrefix}:${activeFilterCount}:${String(filtersVisible)}`}</span>;
    }
    render(
      <Dashboard testIdPrefix="p" activeFilterCount={2} defaultFiltersVisible={false}>
        <Dashboard.Body>
          <Reader />
        </Dashboard.Body>
      </Dashboard>,
    );
    expect(screen.getByTestId('p-body').textContent).toBe('p:2:false');
  });
});
