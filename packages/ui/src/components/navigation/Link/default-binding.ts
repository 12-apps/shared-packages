import type { NavigationBinding } from './Link.base';

/**
 * The binding the hooks read when no `NavigationProvider` is above them.
 *
 * It lives on the global object, not in this module: a test that calls
 * `vi.resetModules()` loads a second copy of the package, and that copy must
 * see what the setup file installed in the first.
 */
const DEFAULT_BINDING = Symbol.for('@12-apps/ui/navigation/Link/default-binding');

type BindingHolder = { [DEFAULT_BINDING]?: NavigationBinding | null };

/**
 * Installs the binding every hook here, and `Link`, falls back to when no
 * `NavigationProvider` is mounted, for an app's TEST SETUP: a component test
 * then renders with no wrapper. A mounted provider always wins over it. `null`
 * removes it, and with no provider a hook throws again and a web `Link` is a
 * plain anchor. An app itself mounts `NavigationProvider`.
 *
 * Install or remove it between tests, never while a tree that reads it is
 * mounted: the swap would change which hooks run.
 */
export function setDefaultNavigationBinding(binding: NavigationBinding | null): void {
  (globalThis as BindingHolder)[DEFAULT_BINDING] = binding;
}

/** The installed default, or `null`. Internal: not exported from the entry. */
export function defaultNavigationBinding(): NavigationBinding | null {
  return (globalThis as BindingHolder)[DEFAULT_BINDING] ?? null;
}
