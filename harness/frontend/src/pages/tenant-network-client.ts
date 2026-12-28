import type { TenantNetworkAnswer, TenantNetworkClient } from '@12-apps/tenant/network/react';

/**
 * The network client a HOST writes over the package's routes, here over
 * `harness/backend` (the preview server proxies `/api`): the success body is
 * `{ data }`, a refusal carries `problems`, and a request with no answer
 * rejects.
 */
const BASE = '/api/admin/harness/network';

async function call<T>(path: string, init?: { method: string; body?: unknown }): Promise<TenantNetworkAnswer<T>> {
  const response = await fetch(`${BASE}${path}`, {
    method: init?.method ?? 'GET',
    credentials: 'same-origin',
    ...(init?.body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) }),
  });
  const body = (await response.json()) as { data?: T; problems?: Extract<TenantNetworkAnswer<T>, { ok: false }>['problems'] };
  if (response.ok) return { ok: true, data: body.data as T };
  return { ok: false, status: response.status, problems: body.problems ?? [] };
}

export function httpClient(): TenantNetworkClient {
  return {
    readTree: () => call('/tree'),
    writePlaces: (body) => call('/places/bulk', { method: 'POST', body }),
    deletePlace: (id) => call(`/places/${encodeURIComponent(id)}?confirm=true`, { method: 'DELETE' }),
    checkAddress: ({ parentId, address, exceptId }) =>
      call(`/address?${new URLSearchParams({ parentId, address, ...(exceptId ? { exceptId } : {}) })}`),
  };
}
