import { lazy } from 'react';

import { loadChunk } from './chunk-recovery';

/**
 * React's `lazy` for a component fetched on first draw, with `lazyRoute`'s
 * stale-chunk recovery (`./chunk-recovery`): the portable replacement for
 * `lazyRoute` from `@12-apps/app-shell/react` in a screen that must also run
 * on React Native, where this subpath resolves to `./lazyComponent.native`.
 *
 * ```tsx
 * const Panel = lazyComponent(async () => ({ default: (await import('./panel')).Panel }));
 * <Suspense fallback={<LoadingState />}><Panel /></Suspense>
 * ```
 *
 * Typed as `typeof lazy`, as `lazyRoute` is: React's own signature infers the
 * loaded component's props, prop-less or not.
 */
export const lazyComponent: typeof lazy = (loader) => lazy(() => loadChunk(loader));
