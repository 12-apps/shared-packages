/** The native `Dashboard`'s breadcrumb, info and export, under the web's names and test ids. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Dashboard } from './Dashboard.native';
import { nextFrame } from '../../../platform/focused-field.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import type { NavigationBinding } from '../../navigation/Link/Link.base';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { PortalHost } from '../../utility/Portal/index.native';

const navigate = vi.fn();
const HERE = { pathname: '/', search: '', hash: '' };
const router: NavigationBinding = { useNavigate: () => navigate, useLocation: () => HERE, useParams: () => ({}) };

function mount(children: React.ReactNode): void {
  render(
    <UiProvider>
      <NavigationProvider binding={router}>
        <PortalHost>
          <Dashboard testIdPrefix="equipe">{children}</Dashboard>
        </PortalHost>
      </NavigationProvider>
    </UiProvider>,
  );
}

const TRAIL = ['Início', 'Loja', 'Pessoas', 'Equipe', 'Papéis', 'Administração'].map((label) => ({ label, href: `/${label}` }));

describe('Dashboard.Breadcrumb (native)', () => {
  it('moves through the host by a crumb, says which one is current, and stands above the header', () => {
    mount(
      <>
        <Dashboard.Header title="Ana" />
        <Dashboard.Breadcrumb ariaLabel="Trilha" items={[{ label: 'Equipe', href: '/equipe' }, { label: 'Ana' }]} />
      </>,
    );
    const trail = screen.getByTestId('equipe-breadcrumb');
    expect(screen.getByRole('navigation', { name: 'Trilha' })).toBeTruthy();
    fireEvent.click(within(trail).getByText('Equipe'));
    expect(navigate).toHaveBeenCalledWith('/equipe');
    expect(within(trail).queryAllByRole('link', { name: 'Ana' })).toHaveLength(0);
    expect(within(trail).getByText('Ana')).toBeTruthy();
  });

  it('draws a crumb with no address as text, not as a link', () => {
    mount(<Dashboard.Breadcrumb items={[{ label: 'Loja' }, { label: 'Equipe', href: '/equipe' }, { label: 'Ana' }]} />);
    expect(screen.getByText('Loja')).toBeTruthy();
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Equipe']);
  });

  it("draws the current crumb in the body's ink and the others in the muted one, as on the web", () => {
    mount(<Dashboard.Breadcrumb items={[{ label: 'Equipe', href: '/equipe' }, { label: 'Ana' }]} />);
    const { text } = createUiTheme().palette;
    expect(screen.getByText('Ana')).toHaveStyle({ color: text.primary });
    expect(screen.getByText('Equipe')).toHaveStyle({ color: text.secondary });
  });

  it('is put above the header, as on the web', () => {
    render(
      <UiProvider>
        <NavigationProvider binding={router}>
          <Dashboard testIdPrefix="equipe">
            <Dashboard.Header title="Ana" />
            <Dashboard.Breadcrumb items={[{ label: 'Ana' }]} />
          </Dashboard>
        </NavigationProvider>
      </UiProvider>,
    );
    const [first, second] = [screen.getByTestId('equipe-breadcrumb'), screen.getByTestId('equipe-header')];
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps every crumb of a long trail, whole', () => {
    mount(<Dashboard.Breadcrumb items={TRAIL} />);
    for (const { label } of TRAIL) {
      const crumb = screen.getByText(label);
      expect(crumb).toBeTruthy();
      expect(getComputedStyle(crumb).textOverflow).not.toBe('ellipsis');
    }
  });
});

describe('Dashboard.Info (native)', () => {
  it('opens the summary by its name', async () => {
    mount(
      <Dashboard.Header title="Equipe">
        <Dashboard.Info title="Sobre a equipe" ariaLabel="Informações da página">Quem entra na loja.</Dashboard.Info>
      </Dashboard.Header>,
    );
    expect(screen.queryAllByText('Quem entra na loja.')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Informações da página' }));
    expect(await screen.findByText('Quem entra na loja.')).toBeTruthy();
    expect(screen.getByText('Sobre a equipe')).toBeTruthy();
    expect(screen.getByTestId('equipe-info-popover')).toBeTruthy();
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Quem entra na loja.')).toBeNull());
  });
});

describe('Dashboard.Info focus (native)', () => {
  it('draws a ring round a focused button and takes it away on blur, with no pressed tint', async () => {
    mount(
      <Dashboard.Header title="Equipe">
        <Dashboard.Info title="Sobre" ariaLabel="Informações">Quem entra.</Dashboard.Info>
      </Dashboard.Header>,
    );
    const button = screen.getByRole('button', { name: 'Informações' });
    const ground = getComputedStyle(button).backgroundColor;
    vi.spyOn(button, 'matches').mockReturnValue(true);
    fireEvent.focusIn(button);
    await waitFor(() => expect(getComputedStyle(button).outlineWidth).toBe('2px'));
    expect(getComputedStyle(button).backgroundColor).toBe(ground);
    fireEvent.focusOut(button);
    await waitFor(() => expect(getComputedStyle(button).outlineWidth).toBe('0px'));
  });
});

describe('Dashboard.Export (native)', () => {
  const exportPart = (props: Partial<React.ComponentProps<typeof Dashboard.Export>>): React.ReactNode => (
    <Dashboard.Header title="Equipe">
      <Dashboard.Export label="Exportar" onExport={vi.fn()} {...props} />
    </Dashboard.Header>
  );

  it('exports the picked format, from the web\'s three', async () => {
    const onExport = vi.fn();
    mount(exportPart({ onExport }));
    fireEvent.click(screen.getByTestId('equipe-export-trigger'));
    expect(await screen.findByTestId('equipe-export-csv')).toBeTruthy();
    expect(screen.getByTestId('equipe-export-json')).toBeTruthy();
    fireEvent.click(screen.getByTestId('equipe-export-xlsx'));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport).toHaveBeenCalledWith('xlsx');
  });

  it('opens no menu while held', async () => {
    mount(exportPart({ disabled: true }));
    fireEvent.click(screen.getByTestId('equipe-export-trigger'));
    await nextFrame();
    await nextFrame();
    expect(screen.queryAllByTestId('equipe-export-csv')).toHaveLength(0);
  });
});
