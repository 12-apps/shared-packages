import { lazy } from 'react';

/**
 * `lazyRoute` on React Native: React's own `lazy`, and nothing else.
 *
 * The web build (`./lazy-route.ts`) wraps the loader in the stale-chunk
 * recovery, because a deploy replaces the hashed chunks a tab opened before it
 * still names, and the answer there is one reload onto the current build. A
 * native bundle has neither half of that: Metro bundles one file, so no chunk
 * can go stale under a running app, and there is no document to reload. So a
 * loader's failure is a real failure, and it reaches the nearest error
 * boundary as `lazy` reports it.
 *
 * Same signature as the web build (`typeof lazy`), so a screen imports
 * `@12-apps/app-shell/react/lazy-route` once and each renderer resolves its own
 * file through the `react-native` export condition.
 */
export const lazyRoute: typeof lazy = (loader) => lazy(loader);
