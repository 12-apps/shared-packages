# Storage on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- With no `StorageProvider`, values last as long as the process, where the web keeps them in `localStorage` across reloads: React Native has no synchronous store of its own, so a host that needs them to outlive a restart binds one (an MMKV instance, or a map it fills before mounting).
