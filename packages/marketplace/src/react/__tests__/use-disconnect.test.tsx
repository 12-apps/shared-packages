// @vitest-environment jsdom
/**
 * Desconectar archives at once (it asks nothing first) and offers Desfazer,
 * which unarchives; a failure on either side changed nothing and says so in
 * the error toast, never as an unhandled rejection.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { host } from './harness';

describe('useDisconnect', () => {
  it('archives, re-reads, then offers Desfazer, which unarchives and re-reads again', async () => {
    const { web, api, toasts } = host();
    const refresh = vi.fn(async () => undefined);
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('RAPPI');
    expect(api.archive).toHaveBeenCalledWith('cantina', 'RAPPI', 'archive');
    expect(refresh).toHaveBeenCalledOnce();
    expect(toasts).toHaveLength(1);
    const toast = toasts[0]!;
    expect(toast.message).toBe('Rappi desconectado. Os pedidos dele param de entrar.');
    expect(toast.variant).toBe('default');
    expect(toast.dataTestId).toBe('marketplace-disconnected-toast');
    expect(toast.action?.label).toBe('Desfazer');
    toast.action?.onClick();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
    expect(api.archive).toHaveBeenLastCalledWith('cantina', 'RAPPI', 'unarchive');
  });

  it('says nothing changed when the archive fails, reports the error, and re-reads nothing', async () => {
    const boom = new Error('500');
    const { web, toasts, reported } = host(async () => {
      throw boom;
    });
    const refresh = vi.fn(async () => undefined);
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('IFOOD');
    expect(refresh).not.toHaveBeenCalled();
    expect(toasts).toEqual([
      { message: 'Não foi possível mudar a conexão. Nada mudou: tente de novo.', variant: 'error', dataTestId: 'marketplace-connection-failed' },
    ]);
    expect(reported).toEqual([boom]);
  });

  it('says nothing changed when Desfazer fails, and reports the error', async () => {
    const boom = new Error('500');
    // The archive succeeds, then Desfazer's unarchive fails.
    const archive = vi.fn<(tenantSlug: string, provider: string, operation: 'archive' | 'unarchive') => Promise<unknown>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(boom);
    const { web, toasts, reported } = host(archive);
    const refresh = vi.fn(async () => undefined);
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('KEETA');
    toasts[0]!.action?.onClick();
    await vi.waitFor(() => expect(toasts).toHaveLength(2));
    expect(toasts[1]!.dataTestId).toBe('marketplace-connection-failed');
    expect(reported).toEqual([boom]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('moves focus to the row Conectar once it is drawn', async () => {
    const { web } = host();
    const button = document.createElement('button');
    button.dataset.testid = 'marketplace-connection-IFOOD-connect';
    const { result } = renderHook(() => web.useDisconnect('cantina', async () => {
      document.body.append(button);
    }));
    await result.current('IFOOD');
    await waitFor(() => expect(document.activeElement).toBe(button));
    button.remove();
  });
  it('moves focus back to the row ⋮ once Desfazer drew it again', async () => {
    const { web, toasts } = host();
    const menu = document.createElement('button');
    menu.dataset.testid = 'marketplace-connection-IFOOD-menu';
    const refresh = vi.fn<() => Promise<void>>().mockResolvedValueOnce(undefined).mockImplementationOnce(async () => {
      document.body.append(menu);
    });
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('IFOOD');
    toasts[0]!.action?.onClick();
    await waitFor(() => expect(document.activeElement).toBe(menu));
    menu.remove();
  });

  it('reports a re-read that fails after the archive, and still offers Desfazer', async () => {
    const stale = new Error('re-read 500');
    const { web, api, toasts, reported } = host();
    const refresh = vi.fn<() => Promise<void>>().mockRejectedValueOnce(stale);
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('RAPPI');
    expect(api.archive).toHaveBeenCalledWith('cantina', 'RAPPI', 'archive');
    expect(reported).toEqual([stale]);
    expect(toasts).toHaveLength(1);
    expect(toasts[0]!.dataTestId).toBe('marketplace-disconnected-toast');
    expect(toasts[0]!.action?.label).toBe('Desfazer');
  });

  it('reports a re-read that fails after Desfazer, and says nothing failed to change', async () => {
    const stale = new Error('re-read 500');
    const { web, api, toasts, reported } = host();
    const refresh = vi.fn<() => Promise<void>>().mockResolvedValueOnce(undefined).mockRejectedValueOnce(stale);
    const { result } = renderHook(() => web.useDisconnect('cantina', refresh));
    await result.current('RAPPI');
    toasts[0]!.action?.onClick();
    await waitFor(() => expect(reported).toEqual([stale]));
    expect(api.archive).toHaveBeenLastCalledWith('cantina', 'RAPPI', 'unarchive');
    expect(toasts).toHaveLength(1);
  });
});
