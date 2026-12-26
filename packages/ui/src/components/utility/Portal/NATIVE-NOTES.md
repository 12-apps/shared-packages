# Portal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app must mount `PortalHost` at its root, inside `UiProvider`; with no host the children render in place and development logs a warning.
- `container` (an `HTMLElement`) has no native meaning: it is ignored and the children go to the host.
- The children render under the host, so only the ui theme is carried over: any other React context between the host and the `Portal` is not seen by them.
- `feedback/Modal`, `Dialog`, `Drawer`, `UsableModal`, `StackedModal`, `Popover` and `TopLayer` mount a host of their own inside their `Modal`, over the whole window, and Back and Escape close what it holds before the modal; a `nonModal` `Popover` opens no `Modal` and has no host: written inside one of these it is drawn by that modal's host by itself, with no `Portal` around it, and anywhere else, a `PortalHost` of the app's included, it is drawn in its place. The toasts of a `ToastContainer` or a `SonnerProvider` go the same way. Any other `Modal` draws above the app's host, that of `DropdownMenu` (a `Menubar`'s menus too), `ContextMenu` and `PickerSheet` included: a portal opened inside one needs a `PortalHost` inside it, or `disablePortal`. That host is only as big as what holds it: one added inside a `feedback/Modal`'s panel, which is as tall as its content, cuts the list of an `Autocomplete` or a `CreatableSelect` to the panel, so it is not added there (FUT-8858).
