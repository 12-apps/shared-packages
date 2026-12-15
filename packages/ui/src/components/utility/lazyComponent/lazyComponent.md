# lazyComponent

A component fetched on first draw, on both renderers: `lazyRoute`'s contract
(`@12-apps/app-shell/react`) from `@12-apps/ui`, so a screen made of
`@12-apps/ui` alone can defer a part and still run on a device.

```tsx
import { lazyComponent } from '@12-apps/ui/utility/lazyComponent';

const TvMirror = lazyComponent(async () => ({ default: (await import('./tv-mirror')).TvMirror }));

<Suspense fallback={<LoadingState />}>
  <TvMirror read={read} />
</Suspense>
```

- **The contract** is `lazyRoute`'s: a loader returning `{ default }`, typed
  `typeof lazy` (React infers the loaded component's props), rendered under
  `Suspense`. Declare it once, at module scope: a lazy component loads once.
- **Web**: the loader's dynamic `import()` runs through the same stale-chunk
  recovery as `lazyRoute`. A chunk a deploy removed reloads the page ONCE onto
  the current build (the address gets a `_fresh` parameter and is `replace`d,
  so no cache answers with the old document), and the Suspense fallback stays
  up meanwhile. A chunk still missing within 15 s of that reload, or any
  ordinary error (a module that throws, a missing export), reaches the nearest
  error boundary. The guard (`sessionStorage['spa:chunk-reload-at']`) and the
  parameter are `lazyRoute`'s own: a tab that mixes both spends one reload
  between them, and the host's shell (`createWebAppShell`) takes `_fresh` back
  off at boot.
- **Native**: React's `lazy` alone. Metro bundles one file, so the loader
  resolves a module already in the bundle: nothing can go stale and there is no
  document to reload. A failure reaches the error boundary as `lazy` reports it.

Why a mirror rather than an import of `lazyRoute`: `@12-apps/app-shell`
depends on `@12-apps/ui`, so `@12-apps/ui` cannot depend on it back
(FUT-7026). `chunk-recovery.ts` restates `loadRouteChunk`; a change to one is
made to both.
