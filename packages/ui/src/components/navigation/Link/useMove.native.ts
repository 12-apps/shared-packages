import { Linking } from 'react-native';

import type { NavigateOptions } from './Link.base';
import { openerOf, useLinkBinding } from './navigation-context';

/** Goes to a path of the app, or, `external`, to an address outside it. `options` reach the navigator only. */
export type Move = (to: string, external: boolean, ...options: [options?: NavigateOptions]) => void;

/**
 * How a native press moves: through the bound navigator, or, `external`, the
 * host's opener when it binds one, else the OS (a refusal is swallowed, never
 * unhandled). With no provider above it throws, unless what it moves does not
 * need a router (`needsRouter`). Internal to the navigation pieces: not exported.
 */
export function useMove(needsRouter = true): Move {
  const binding = useLinkBinding('useNavigate', needsRouter);
  const navigate = binding.useNavigate();
  const openExternal = openerOf(binding);
  return (to, external, ...options) => {
    if (!external) navigate?.(to, ...options);
    else if (openExternal) openExternal(to);
    else Linking.openURL(to).catch(() => undefined);
  };
}
