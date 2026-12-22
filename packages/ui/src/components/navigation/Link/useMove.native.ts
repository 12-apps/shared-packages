import { Linking } from 'react-native';

import type { NavigateOptions } from './Link.base';
import { useExternalOpener, useNavigate } from './navigation-context';

/** Goes to a path of the app, or, `external`, to an address outside it. `options` reach the navigator only. */
export type Move = (to: string, external: boolean, ...options: [options?: NavigateOptions]) => void;

/**
 * How a native press moves: through the bound navigator, or, `external`, the
 * host's opener when it binds one, else the OS (a refusal is swallowed, never
 * unhandled). Internal to the navigation pieces: not exported.
 */
export function useMove(): Move {
  const navigate = useNavigate();
  const openExternal = useExternalOpener();
  return (to, external, ...options) => {
    if (!external) navigate(to, ...options);
    else if (openExternal) openExternal(to);
    else Linking.openURL(to).catch(() => undefined);
  };
}
