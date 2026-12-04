import { describe, expect, it, vi } from 'vitest';

// undici keeps the process-wide dispatcher under this registered symbol;
// `apiFactory` replaces it at import, the integration client must not.
const UNDICI_DISPATCHER = Symbol.for('undici.globalDispatcher.1');

describe('importing the integration client', () => {
  it('changes no global: fetch and undici dispatcher stay as they were', async () => {
    vi.resetModules();
    const globals = globalThis as Record<symbol, unknown>;
    const fetchBefore = globalThis.fetch;
    const dispatcherBefore = globals[UNDICI_DISPATCHER];
    const keysBefore = Object.getOwnPropertyNames(globalThis).length;

    const module = await import('./index');

    expect(typeof module.createIntegrationClient).toBe('function');
    expect(globalThis.fetch).toBe(fetchBefore);
    expect(globals[UNDICI_DISPATCHER]).toBe(dispatcherBefore);
    expect(Object.getOwnPropertyNames(globalThis)).toHaveLength(keysBefore);
  });
});
