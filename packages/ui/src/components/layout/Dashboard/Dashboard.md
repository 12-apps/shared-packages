# Dashboard

A **composable page shell** for list/detail admin pages. `<Dashboard>` is a
context provider and layout; every sub-component is **opt-in**. Compose only the
parts a page needs — omit `<Dashboard.Filters>` and there is no filter UI at all.
Authoring order does not matter: recognised parts always render in the slot order
**Breadcrumb → Header → Filters → Body**.

## Why

Every data page (products, inventory, suppliers, …) shares the same chrome: a
breadcrumb, a title with contextual controls (info, filter toggle, settings,
export), a collapsible filter region, and a body. `Dashboard` captures that shape
once so pages stay consistent and new pages are a composition, not a rebuild.
It is framework-agnostic (pure MUI, no app coupling) so other projects can reuse it.

## Composition

```tsx
import { Dashboard } from '@12-apps/ui/layout/Dashboard';

<Dashboard activeFilterCount={activeCount}>
  <Dashboard.Breadcrumb items={[{ label: 'Admin', href: '/admin' }, { label: 'Products' }]} />
  <Dashboard.Header title="Products">
    <Dashboard.Info title="About Products">What this page does…</Dashboard.Info>
    <Dashboard.FilterToggle />
    <Dashboard.Settings title="Product settings">In development</Dashboard.Settings>
    <Dashboard.Spacer />
    <Dashboard.Export onExport={(id) => exportAs(id)} />
    <Dashboard.Actions
      moreLabel={copy.moreActions}
      actions={[
        { id: 'new-product', text: 'New product', icon: <AddIcon fontSize="small" />, onClick: onCreate },
        { id: 'import', text: 'Import sheet', icon: <UploadIcon fontSize="small" />, onClick: onImport },
      ]}
    />
  </Dashboard.Header>
  <Dashboard.Filters>
    <SearchInput />
    <Dashboard.MoreFilters>
      <MinMaxRange field="price" />
    </Dashboard.MoreFilters>
  </Dashboard.Filters>
  <Dashboard.Body>{table}</Dashboard.Body>
</Dashboard>
```

## Parts

| Part | Slot | Purpose |
| --- | --- | --- |
| `Dashboard` | — | Provider + layout. Owns `filtersVisible` / `moreFiltersOpen` via context. |
| `Dashboard.Breadcrumb` | breadcrumb | Breadcrumb trail. `renderLink` lets you inject a router link. |
| `Dashboard.Header` | header | Title row hosting the action parts below. |
| `Dashboard.Info` | (in header) | `[i]` popover summarising the page. |
| `Dashboard.FilterToggle` | (in header) | Funnel icon; toggles the filter region, badges `activeFilterCount`. |
| `Dashboard.Settings` | (in header) | Gear icon. Default: opens a dialog with `children`. With `href` (+ optional `linkComponent`): renders as a link to a settings route (e.g. the page's Configuração section) — no dialog. |
| `Dashboard.Export` | (in header) | Export dropdown (CSV/Excel/JSON by default); calls `onExport(id)`; `disabled` holds it while its rows are not read yet. |
| `Dashboard.Spacer` | (in header) | Pushes following controls to the right edge. |
| `Dashboard.Action` | (in header) | Slot for ONE header control that is not an action — a link, a toggle, a status pill. |
| `Dashboard.Actions` | (in header) | The header's actions declared as a list. 0 renders nothing, 1 renders a button, n renders the first as a button and the other n−1 in a dropdown. See [HeaderActions](../../form/HeaderActions/HeaderActions.md). |
| `Dashboard.Filters` | filters | Collapsible search/filter region; visibility driven by `FilterToggle`. |
| `Dashboard.MoreFilters` | (in filters) | Expandable advanced panel for ranges/dates. |
| `Dashboard.Body` | body | Main content area (the table/grid). |

`Dashboard.Breadcrumb` takes `ariaLabel?: string`, the trail's landmark name
(default `"breadcrumb"`); a host passes `UI_LABELS[locale].dashboard.breadcrumb`.

## State

`Dashboard` owns only **UI** state (which regions are open) through
`DashboardContext`. Search text and filter values stay owned by the page and are
passed to whatever controls you compose inside `Dashboard.Filters`. Read the
context directly with `useDashboardContext()` when building custom parts.

## Accessibility

- Icon triggers have tooltips + `aria-label`; `FilterToggle` exposes `aria-pressed`.
- `Info`/`Settings` triggers declare `aria-haspopup`; the settings dialog and info
  popover are focus-trapped by MUI and closable via the close button / `Esc`.
- Breadcrumb marks the current page with `aria-current="page"`.

## React Native

`@12-apps/ui/layout/Dashboard` has a native build of the root,
`Dashboard.Breadcrumb`, `Dashboard.Header`, `Dashboard.Body`, `Dashboard.Info`,
`Dashboard.Export`, `Dashboard.Spacer` and `Dashboard.Action`, with `testIdPrefix` (`<prefix>`, `<prefix>-header`,
`<prefix>-body`), `markDashboardSlot` and the same slot order
(`Dashboard.slots.ts`). The props are `Dashboard.base.ts`, with `style` instead
of `className`. The header's string title is the page's `h1`-level heading. The
other parts are web-only; see `NATIVE-NOTES.md`.
