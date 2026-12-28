import * as React from 'react';

import type { SonnerContextBase, SonnerPromiseOptions } from './Sonner.base';

const NO_PROVIDER_ID = 'no-provider';

/** Quiet where there is no `window`: a server render has no screen to raise a toast on. */
const warnNoProvider = (): void => {
  const { window: host } = globalThis as { window?: { console?: { warn?: (message: string) => void } } };
  host?.console?.warn?.('Sonner: No SonnerProvider found. Please wrap your app with SonnerProvider.');
};

/**
 * The imperative api — `toast.success('Salvo')` from outside React — and the
 * hook a provider answers it with. Each renderer makes its own, so one never
 * raises a toast in the other's provider.
 */
export function createSonnerInstance<Options>(): {
  toast: SonnerContextBase<Options>;
  useRegisterGlobalToast: (context: SonnerContextBase<Options>) => void;
} {
  let provider: SonnerContextBase<Options> | null = null;

  /** The registered provider; warns, and answers `null`, when there is none. */
  const mounted = (): SonnerContextBase<Options> | null => {
    if (!provider) warnNoProvider();
    return provider;
  };

  const useRegisterGlobalToast = (context: SonnerContextBase<Options>): void => {
    React.useEffect(() => {
      provider = context;
      return () => {
        provider = null;
      };
    }, [context]);
  };

  return {
    useRegisterGlobalToast,
    toast: {
      toast: (message, options) => mounted()?.toast(message, options) ?? NO_PROVIDER_ID,
      success: (message, options) => mounted()?.success(message, options) ?? NO_PROVIDER_ID,
      error: (message, options) => mounted()?.error(message, options) ?? NO_PROVIDER_ID,
      warning: (message, options) => mounted()?.warning(message, options) ?? NO_PROVIDER_ID,
      info: (message, options) => mounted()?.info(message, options) ?? NO_PROVIDER_ID,
      loading: (message, options) => mounted()?.loading(message, options) ?? NO_PROVIDER_ID,
      dismiss: (id) => mounted()?.dismiss(id),
      promise: async <T,>(promise: Promise<T>, options: SonnerPromiseOptions<T>): Promise<T> => {
        const context = mounted();
        if (!context) throw new Error('No SonnerProvider found');
        return context.promise(promise, options);
      },
    },
  };
}
