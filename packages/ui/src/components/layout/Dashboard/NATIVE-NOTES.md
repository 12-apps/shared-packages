# Dashboard on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Only the root, `Dashboard.Header`, `Dashboard.Body`, `Dashboard.Spacer` and `Dashboard.Action` are built. `Breadcrumb`, `Info`, `FilterToggle`, `Settings`, `Export`, `Actions`, `Filters` and `MoreFilters` are web-only: they are not on the native `Dashboard`, so a screen that composes one does not compile for native. The context still carries the filter state.
- A title that is not a string is wrapped in a `View` with `role="heading"` and `aria-level={1}`; the caller's node sets its own type.
- `className` is web-only; the native parts take `style`.
