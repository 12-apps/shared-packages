/**
 * `<Dashboard.Export>` held: a screen whose rows are not read yet holds the
 * button, so no menu opens and nothing is exported (FUT-8315).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Dashboard } from '../Dashboard';

function mount(disabled: boolean, onExport: (id: string) => void): void {
  render(
    <Dashboard testIdPrefix="equipe">
      <Dashboard.Header title="Equipe">
        <Dashboard.Export label="Exportar" disabled={disabled} onExport={onExport} />
      </Dashboard.Header>
    </Dashboard>,
  );
}

describe('Dashboard.Export', () => {
  it('opens no menu and exports nothing while held', async () => {
    const onExport = vi.fn();
    mount(true, onExport);
    const trigger = screen.getByTestId('equipe-export-trigger');
    expect((trigger as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.queryByTestId('equipe-export-csv')).toBeNull());
    expect(onExport).not.toHaveBeenCalled();
  });

  it('exports the picked format when not held', () => {
    const onExport = vi.fn();
    mount(false, onExport);
    fireEvent.click(screen.getByTestId('equipe-export-trigger'));
    fireEvent.click(screen.getByTestId('equipe-export-csv'));
    expect(onExport).toHaveBeenCalledWith('csv');
  });
});
