/** The web half as a React Native app renders it: the same words and ids, and what only a device does its own way. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { JSX } from 'react';
import { Clipboard, Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from '@12-apps/ui/layout/Box';
import { UiProvider } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import { createWebMarketplace } from '../create-web-marketplace';
import type { MarketplaceFactsWire } from '../order-types';
import { PT_BR_MARKETPLACE_WEB_COPY as COPY } from '../pt-BR';
import type { MarketplaceConnectionView, MarketplaceFrameProps, MarketplaceToast } from '../web-config';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const IDS = { notice: 'notice', open: 'open', reason: 'reason', facts: 'facts', note: 'note', cutlery: 'cutlery', locator: 'locator', pickupCode: 'pickup' };

const FACTS: MarketplaceFactsWire = {
  provider: 'NINETY_NINE_FOOD',
  name: '99Food',
  status: 'ACCEPTED',
  cancellation: null,
  cancellationReasonCode: null,
  confirmFailed: false,
  code: '7020',
  appUrl: 'https://merchant.99app.test/',
  reasons: [
    { code: '501', label: 'Problemas de sistema', itemUnavailable: false },
    { code: '503', label: 'Item indisponível', itemUnavailable: true },
  ],
  suggestedReason: '501',
};

const CONNECTION: MarketplaceConnectionView = {
  provider: 'IFOOD',
  status: 'VERIFIED',
  externalMerchantId: 'cantina01',
  connected: true,
  lastEventAt: '2026-09-01T12:00:00Z',
  archivedAt: null,
};

function DeviceFrame({ title, lede, children, dataTestId }: MarketplaceFrameProps): JSX.Element {
  return (
    <Box dataTestId={dataTestId}>
      <Text>{title}</Text>
      {lede}
      {children}
    </Box>
  );
}

function host() {
  const toasts: MarketplaceToast[] = [];
  const reported: unknown[] = [];
  const archive = vi.fn(async () => undefined);
  const web = createWebMarketplace({
    providers: [
      { id: 'IFOOD', name: 'iFood' },
      { id: 'NINETY_NINE_FOOD', name: '99Food' },
    ],
    useCopy: () => COPY,
    api: { archive, webhookUrl: (slug, provider) => `https://loja.test/${slug}/${provider}` },
    useNotify: () => (toast) => toasts.push(toast),
    Frame: DeviceFrame,
    reportError: (error) => reported.push(error),
    order: { readCopy: () => COPY.order, testIds: IDS },
  });
  return { web, toasts, reported, archive };
}

const draw = (element: JSX.Element) => render(<UiProvider>{element}</UiProvider>);

describe('the order block', () => {
  it('draws the note under its heading, its lines kept, then one row per fact', () => {
    const { Facts } = host().web.order;
    draw(<Facts facts={{ ...FACTS, note: 'Sem cebola\nTocar o interfone', needCutlery: false, locator: '87654321', pickupCode: '4417' }} />);
    const note = screen.getByRole('region', { name: 'Observação do cliente' });
    expect(within(note).getByRole('heading', { level: 3 }).textContent).toBe('Observação do cliente');
    expect(screen.getByTestId('note-text').textContent).toBe('Sem cebola\nTocar o interfone');
    expect(getComputedStyle(screen.getByTestId('note-text')).whiteSpace).toBe('pre-wrap');
    expect(screen.getByTestId('cutlery').textContent).toBe('Talheres: não enviar');
    expect(screen.getByTestId('locator').textContent).toBe('Localizador: 87654321');
    expect(screen.getByTestId('pickup').textContent).toBe('Código de retirada: 4417');
  });

  it('says the acceptance failed and opens the marketplace outside the app', () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const { Notice } = host().web.order;
    draw(<Notice facts={{ ...FACTS, confirmFailed: true }} />);
    expect(screen.getByTestId('notice').textContent).toContain(COPY.order.notConfirmed('99Food'));
    fireEvent.click(screen.getByRole('link', { name: COPY.order.openIn('99Food') }));
    expect(open).toHaveBeenCalledWith('https://merchant.99app.test/');
  });

  it('reports an address the device refuses to open', async () => {
    const refusal = new Error('no app');
    vi.spyOn(Linking, 'openURL').mockRejectedValue(refusal);
    const { web, reported } = host();
    draw(<web.order.Notice facts={{ ...FACTS, confirmFailed: true }} />);
    fireEvent.click(screen.getByTestId('open'));
    await waitFor(() => expect(reported).toEqual([refusal]));
  });

  it('answers the code of the reason chosen', () => {
    const onChange = vi.fn();
    const { ReasonSelect } = host().web.order;
    draw(<ReasonSelect facts={FACTS} value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox', { name: COPY.order.reason('99Food') }));
    fireEvent.click(screen.getByText('Item indisponível'));
    expect(onChange).toHaveBeenCalledWith('503');
  });
});

describe('the connections', () => {
  const card = (web: ReturnType<typeof host>['web'], onCopied: () => void = vi.fn(), onDisconnect: (provider: string) => void = vi.fn()) => (
    <web.ConnectionsCard
      tenantSlug="cantina"
      connections={[CONNECTION]}
      providers={[
        { provider: 'IFOOD', configured: true },
        { provider: 'NINETY_NINE_FOOD', configured: true },
      ]}
      onConnect={vi.fn()}
      onCopied={onCopied}
      onDisconnect={onDisconnect}
    />
  );

  function DisconnectScreen({ web }: { web: ReturnType<typeof host>['web'] }): JSX.Element {
    const disconnect = web.useDisconnect('cantina', async () => undefined);
    return card(web, vi.fn(), (provider: string) => void disconnect(provider));
  }

  it('draws a row per marketplace and copies the integration address', () => {
    const copy = vi.spyOn(Clipboard, 'setString').mockImplementation(() => undefined);
    const onCopied = vi.fn();
    draw(card(host().web, onCopied));
    expect(screen.getByTestId('marketplace-connection-IFOOD').textContent).toContain('última atualização recebida');
    expect(screen.getByTestId('marketplace-connection-NINETY_NINE_FOOD').textContent).toContain('Não conectado');
    // The label wraps in a narrow row, never past the card.
    expect(getComputedStyle(screen.getByText(COPY.connections.copyWebhook)).whiteSpace).toBe('pre-wrap');
    fireEvent.click(screen.getByTestId('marketplace-connection-IFOOD-copy'));
    expect(copy).toHaveBeenCalledWith('https://loja.test/cantina/IFOOD');
    expect(onCopied).toHaveBeenCalledTimes(1);
  });

  it('disconnects and offers Desfazer with no document to read', async () => {
    const { web, toasts, archive } = host();
    draw(<DisconnectScreen web={web} />);
    const query = vi.spyOn(document, 'querySelector');
    fireEvent.click(within(screen.getByTestId('marketplace-connection-IFOOD')).getByRole('button', { name: COPY.connections.menuOf('iFood') }));
    fireEvent.click(await screen.findByText(COPY.connections.disconnect));
    await waitFor(() => expect(toasts).toHaveLength(1));
    expect(archive).toHaveBeenCalledWith('cantina', 'IFOOD', 'archive');
    expect(toasts[0]?.action?.label).toBe(COPY.connections.undo);
    expect(query).not.toHaveBeenCalledWith('[data-testid="marketplace-connection-IFOOD-connect"]');
  });
});
