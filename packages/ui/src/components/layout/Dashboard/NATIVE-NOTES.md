# Dashboard on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The root, `Dashboard.Breadcrumb`, `Dashboard.Header`, `Dashboard.Body`, `Dashboard.Info`, `Dashboard.Export`, `Dashboard.Spacer` and `Dashboard.Action` are built. `FilterToggle`, `Settings`, `Actions`, `Filters` and `MoreFilters` are web-only: they are not on the native `Dashboard`, so a screen that composes one does not compile for native. The context still carries the filter state.
- `Dashboard.Breadcrumb` is the native `Breadcrumbs`: a crumb with an `href` moves through the host's `NavigationProvider` (without one it throws, as `Link` does), so there is no `renderLink`. The current crumb is in the body's ink, as on the web; `Breadcrumbs` on its own keeps the primary. A crumb with no `href` is plain text, as on the web.
- `Dashboard.Info` has no tooltip: a screen reader reads `ariaLabel`, and a press opens the summary.
- A title that is not a string is wrapped in a `View` with `role="heading"` and `aria-level={1}`; the caller's node sets its own type.
- `className` is web-only; the native parts take `style`.
