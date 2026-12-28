// @vitest-environment jsdom
/**
 * The connections row, moved from its first host with its cases: the last
 * event is never called an order, a FAILED connection says the marketplace
 * refused its credentials and where to fix them, and a linked connection whose
 * store is still to choose reads as unfinished, never Conectado.
 */
import { createTheme } from '@12-apps/ui/mui/styles';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_MARKETPLACE_WEB_COPY } from '../pt-BR';
import type { MarketplaceConnectionView } from '../web-config';
import { CONNECTION, host } from './harness';

afterEach(cleanup);

function draw(connections: readonly MarketplaceConnectionView[], configured: readonly string[] = [], onConnect = vi.fn()) {
  const { web } = host();
  render(
    <web.ConnectionsCard
      tenantSlug="cantina"
      connections={connections}
      providers={configured.map((provider) => ({ provider, configured: true }))}
      onConnect={onConnect}
      onCopied={vi.fn()}
      onDisconnect={vi.fn()}
    />,
  );
  return onConnect;
}

it('identifies the last integration event without calling it an order', () => {
  draw([CONNECTION]);
  const row = screen.getByTestId('marketplace-connection-IFOOD');
  expect(row.textContent).toContain('última atualização recebida');
  expect(row.textContent).not.toContain('último pedido');
  expect(row.textContent).toContain('Conectado');
});

it("says, in a sentence, that the marketplace refused a FAILED connection's credentials, never Conectado", () => {
  draw([{ ...CONNECTION, status: 'FAILED' }]);
  const row = screen.getByTestId('marketplace-connection-IFOOD');
  expect(screen.getByTestId('marketplace-connection-IFOOD-refused').textContent).toBe(
    'O iFood recusou as credenciais desta conexão, e os pedidos dele não entram. Corrija em ⋮ › Editar conexão.',
  );
  expect(row.textContent).not.toContain('✓ Conectado');
  expect(row.textContent).toContain('última atualização recebida');
});

it("names Reconectar for a FAILED connection linked through the software's app", () => {
  draw([{ ...CONNECTION, status: 'FAILED', authMode: 'LINKED' }]);
  expect(screen.getByTestId('marketplace-connection-IFOOD-refused').textContent).toContain('Corrija em ⋮ › Reconectar.');
});

it('keeps Conectado and no refusal sentence for a VERIFIED connection', () => {
  draw([CONNECTION]);
  const row = screen.getByTestId('marketplace-connection-IFOOD');
  expect(screen.getByTestId('marketplace-connection-IFOOD-state')).toBeTruthy();
  expect(row.textContent).not.toContain('recusou as credenciais');
});

describe('a linked connection whose store is still to choose', () => {
  it('reads as unfinished, never Conectado, with the one action that finishes it', () => {
    const onConnect = draw([{ ...CONNECTION, authMode: 'LINKED', externalMerchantId: null }], ['IFOOD']);
    const row = screen.getByTestId('marketplace-connection-IFOOD');
    expect(row.dataset.connected).toBe('false');
    expect(row.textContent).not.toContain(PT_BR_MARKETPLACE_WEB_COPY.connections.connected);
    expect(screen.getByTestId('marketplace-connection-IFOOD-awaits-merchant').textContent).toBe('Falta escolher a loja do iFood');
    fireEvent.click(screen.getByTestId('marketplace-connection-IFOOD-choose-merchant'));
    expect(onConnect).toHaveBeenCalledWith('IFOOD');
  });
});

describe('the rows', () => {
  it('draws one row per configured marketplace, in the config order', () => {
    draw([]);
    const rows = within(screen.getByTestId('marketplace-connections')).getAllByTestId(/^marketplace-connection-[A-Z_]+$/u);
    expect(rows.map((row) => row.dataset.testid)).toEqual([
      'marketplace-connection-IFOOD',
      'marketplace-connection-RAPPI',
      'marketplace-connection-NINETY_NINE_FOOD',
      'marketplace-connection-KEETA',
    ]);
  });

  it('with nothing connected: the lede, the first configured Conectar solid, an unconfigured one Em breve and off', () => {
    draw([], ['RAPPI', 'KEETA']);
    expect(screen.getByText(PT_BR_MARKETPLACE_WEB_COPY.connections.noneConnected)).toBeTruthy();
    expect(screen.queryAllByTestId('marketplace-connections-permission')).toHaveLength(0);
    expect(screen.getByTestId('marketplace-connection-IFOOD-soon').textContent).toBe('Em breve');
    expect((screen.getByTestId('marketplace-connection-IFOOD-connect') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('marketplace-connection-RAPPI-connect').className).toMatch(/contained/u);
    expect(screen.getByTestId('marketplace-connection-KEETA-connect').className).toMatch(/outlined/u);
  });

  it('with one live: the store id and the event in its meta, the permission note, and the menu', () => {
    draw([CONNECTION], ['IFOOD']);
    const row = screen.getByTestId('marketplace-connection-IFOOD');
    expect(row.dataset.connected).toBe('true');
    expect(row.textContent).toContain('Loja cantina0');
    expect(screen.queryAllByText(PT_BR_MARKETPLACE_WEB_COPY.connections.noneConnected)).toHaveLength(0);
    expect(screen.getByTestId('marketplace-connections-permission').textContent).toBe(PT_BR_MARKETPLACE_WEB_COPY.connections.permission);
    expect(screen.getByTestId('marketplace-connection-IFOOD-menu').getAttribute('aria-label')).toBe('Mais ações do iFood');
    expect(screen.getByTestId('marketplace-connection-RAPPI').textContent).toContain('Não conectado');
  });

  it('opens the ⋮ with Editar conexão and Desconectar, or Reconectar on a linked one', () => {
    const onConnect = draw([CONNECTION, { ...CONNECTION, provider: 'RAPPI', authMode: 'LINKED' }], ['IFOOD', 'RAPPI']);
    fireEvent.click(screen.getByTestId('marketplace-connection-IFOOD-menu'));
    expect(screen.getByTestId('marketplace-connection-IFOOD-disconnect').textContent).toContain('Desconectar');
    fireEvent.click(screen.getByTestId('marketplace-connection-IFOOD-edit'));
    expect(onConnect).toHaveBeenCalledWith('IFOOD');
    fireEvent.click(screen.getByTestId('marketplace-connection-RAPPI-menu'));
    expect(screen.getByTestId('marketplace-connection-RAPPI-reconnect').textContent).toContain('Reconectar');
    // A linked store has no address of its own: no copy action.
    expect(screen.queryAllByTestId('marketplace-connection-RAPPI-copy')).toHaveLength(0);
  });

  it('copies the row integration address the host builds, then says so', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { web, api } = host();
    const onCopied = vi.fn();
    render(<web.ConnectionsCard tenantSlug="cantina" connections={[CONNECTION]} providers={[]} onConnect={vi.fn()} onCopied={onCopied} onDisconnect={vi.fn()} />);
    fireEvent.click(screen.getByTestId('marketplace-connection-IFOOD-copy'));
    await vi.waitFor(() => expect(onCopied).toHaveBeenCalledOnce());
    expect(api.webhookUrl).toHaveBeenCalledWith('cantina', 'IFOOD');
    expect(writeText).toHaveBeenCalledWith('https://loja.test/api/webhooks/marketplace/cantina/IFOOD');
  });
});

/**
 * On a phone or a touch screen the copy action takes a 40px line of its own and
 * the ` · ` before it leaves; elsewhere both follow the meta as text.
 */
describe('the copy action beside the meta', () => {
  const rulesFor = (element: Element): string => {
    const classes = Array.from(element.classList).filter((c) => c.startsWith('css-'));
    return Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .filter((text) => classes.some((c) => text.includes(`.${c}`)))
      .join('\n');
  };

  it('is an inline action that takes its own 40px line on a phone or a touch screen', () => {
    draw([CONNECTION]);
    const copy = screen.getByTestId('marketplace-connection-IFOOD-copy');
    expect(getComputedStyle(copy).verticalAlign).toBe('baseline');
    expect(rulesFor(copy)).toMatch(/@media \(max-width:899\.95px\), ?\(pointer: coarse\) ?\{[^}]*min-height:\s*2\.5rem/u);
  });

  it('drops the separator on a phone or a touch screen', () => {
    draw([CONNECTION]);
    const separator = screen.getByTestId('marketplace-connection-IFOOD-copy').previousElementSibling;
    expect(separator?.textContent).toBe(' · ');
    expect(rulesFor(separator!)).toMatch(/@media \(max-width:899\.95px\), ?\(pointer: coarse\) ?\{ ?\.[\w-]+ ?\{ ?display:\s*none;/u);
  });
});

/**
 * A caption fades by default: it takes a quieter ink than its colour's own.
 * Each caption here is drawn at full strength, in the theme's ink itself with
 * nothing around it making it fainter.
 */
describe('the captions', () => {
  const { text, error } = createTheme().palette;
  const inkOf = (color: string) => {
    const probe = document.createElement('i');
    probe.style.color = color;
    return probe.style.color;
  };
  function expectFullStrength(caption: HTMLElement, color: string) {
    expect(getComputedStyle(caption).color, caption.textContent ?? '').toBe(inkOf(color));
    for (let at: HTMLElement | null = caption; at; at = at.parentElement) expect(['', '1']).toContain(getComputedStyle(at).opacity);
  }

  it('draw at full strength: the permission line, the meta, Não conectado and the refused sentence', () => {
    draw([{ ...CONNECTION, status: 'FAILED' }], ['IFOOD']);
    const notConnected = within(screen.getByTestId('marketplace-connection-RAPPI')).getByText(PT_BR_MARKETPLACE_WEB_COPY.connections.notConnected);
    expectFullStrength(screen.getByTestId('marketplace-connections-permission'), text.secondary);
    expectFullStrength(screen.getByTestId('marketplace-connection-IFOOD-refused'), error.main);
    expectFullStrength(screen.getByTestId('marketplace-connection-IFOOD-copy').parentElement!, text.secondary);
    expectFullStrength(notConnected, text.secondary);
  });

  it("draw a linked store's meta at full strength too", () => {
    draw([{ ...CONNECTION, authMode: 'LINKED' }], ['IFOOD']);
    const meta = within(screen.getByTestId('marketplace-connection-IFOOD')).getByText(/^Loja cantina0/u);
    expect(screen.queryAllByTestId('marketplace-connection-IFOOD-copy')).toHaveLength(0);
    expectFullStrength(meta, text.secondary);
  });
});

describe('the rule between rows', () => {
  it('draws no rule above the first row and one above each row after it', () => {
    draw([], ['IFOOD', 'RAPPI']);
    const [first, second] = ['IFOOD', 'RAPPI'].map((id) => getComputedStyle(screen.getByTestId(`marketplace-connection-${id}`)));
    expect(first!.borderTopStyle).not.toBe('solid');
    expect(second!.borderTopStyle).toBe('solid');
    expect(second!.borderTopWidth).toBe('1px');
  });
});
