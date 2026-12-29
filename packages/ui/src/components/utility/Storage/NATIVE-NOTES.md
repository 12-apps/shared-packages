# Storage on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- With no `StorageProvider`, values last as long as the process, where the web keeps them in `localStorage` across reloads: React Native has no synchronous store of its own, so a host that needs them to outlive a restart binds one (an MMKV instance, or a map it fills before mounting).
- `subscribe` tells of the writes made in this process, where the web also tells of another tab's: an app has no other tab, and a store something else writes (a second process, native code) is followed through the binding's own `subscribe`.
