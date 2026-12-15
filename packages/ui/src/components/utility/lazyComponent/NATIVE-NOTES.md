# lazyComponent on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- There is no stale-chunk recovery: Metro bundles one file, so the loader resolves a module already in the bundle and no chunk can go stale; a loader that rejects reaches the nearest error boundary as React's `lazy` reports it, with no reload and nothing written to storage.
