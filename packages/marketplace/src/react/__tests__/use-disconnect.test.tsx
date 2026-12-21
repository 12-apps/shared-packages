// @vitest-environment jsdom
/**
 * Desconectar archives at once (it asks nothing first) and offers Desfazer,
 * which unarchives; a failure on either side changed nothing and says so in
 * the error toast, never as an unhandled rejection.
 */
import { renderHook } from '@testing-library/react';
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
    let calls = 0;
    const boom = new Error('500');
    const { web, toasts, reported } = host(async () => {
      calls += 1;
      if (calls > 1) throw boom;
    });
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
    expect(document.activeElement).toBe(button);
    button.remove();
  });
});
