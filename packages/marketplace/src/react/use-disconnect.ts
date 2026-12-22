import type { MarketplaceWebConfig } from './web-config';
import { providerName } from './connection-state';

/**
 * Focus a connection row's control once the list re-rendered it: the ⋮ that
 * held focus is gone once the row turns into Conectar (and back), so focus is
 * placed, never left to fall to the body. Tries for about a second of frames.
 */
function focusRow(provider: string, suffix: 'connect' | 'menu', framesLeft = 60): void {
  const target = document.querySelector<HTMLElement>(`[data-testid="marketplace-connection-${provider}-${suffix}"]`);
  if (target !== null) {
    target.focus();
    return;
  }
  if (framesLeft > 0) window.requestAnimationFrame(() => focusRow(provider, suffix, framesLeft - 1));
}

/**
 * Desconectar: the connection is archived (reversible and audited), so it
 * asks nothing first and offers Desfazer (unarchive) in its toast. A
 * Desconectar or a Desfazer that fails changed nothing, and says so in the
 * host's error toast, never as an unhandled rejection. Focus follows the row:
 * the new Conectar after Desconectar (the toast's Desfazer stays a tab away),
 * the ⋮ again after Desfazer.
 */
export function useBoundDisconnect(
  config: MarketplaceWebConfig,
  tenantSlug: string,
  refresh: () => Promise<void>,
): (provider: string) => Promise<void> {
  const copy = config.useCopy().connections;
  const notify = config.useNotify();
  const failed = (error: unknown): void => {
    config.reportError(error);
    notify({ message: copy.failed, variant: 'error', dataTestId: 'marketplace-connection-failed' });
  };
  // The change already happened: a re-read that fails is reported, and never hides the
  // Desfazer that undoes it nor becomes an unhandled rejection.
  const reread = async (): Promise<void> => {
    try {
      await refresh();
    } catch (error) {
      config.reportError(error);
    }
  };
  return async (provider) => {
    try {
      await config.api.archive(tenantSlug, provider, 'archive');
    } catch (error) {
      failed(error);
      return;
    }
    await reread();
    focusRow(provider, 'connect');
    notify({
      message: copy.disconnected(providerName(config.providers, provider)),
      variant: 'default',
      action: {
        label: copy.undo,
        onClick: () =>
          void config.api.archive(tenantSlug, provider, 'unarchive').then(async () => {
            await reread();
            focusRow(provider, 'menu');
          }, failed),
      },
      dataTestId: 'marketplace-disconnected-toast',
    });
  };
}
