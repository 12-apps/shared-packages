import { lazy } from 'react';

/**
 * `lazyComponent` on React Native: React's own `lazy`, and nothing else, as
 * `lazyRoute`'s native build is.
 *
 * The web build wraps the loader in the stale-chunk recovery because a deploy
 * replaces the hashed chunks an open tab still names. Metro bundles one file:
 * the loader resolves a module already in the bundle, no chunk can go stale
 * under a running app, and there is no document to reload. So a loader's
 * failure is a real failure, and it reaches the nearest error boundary as
 * `lazy` reports it.
 *
 * Same signature as the web build (`typeof lazy`), so a screen imports
 * `@12-apps/ui/utility/lazyComponent` once and each renderer resolves its own
 * file through the `react-native` export condition.
 */
export const lazyComponent: typeof lazy = (loader) => lazy(loader);
