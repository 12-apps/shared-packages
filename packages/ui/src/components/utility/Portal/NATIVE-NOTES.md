# Portal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app must mount `PortalHost` at its root, inside `UiProvider`; with no host the children render in place and development logs a warning.
- `container` (an `HTMLElement`) has no native meaning: it is ignored and the children go to the host.
- The children render under the host, so only the ui theme is carried over: any other React context between the host and the `Portal` is not seen by them.
- `Dialog`, `Drawer`, `UsableModal`, `StackedModal`, `Popover` and `TopLayer` mount a host of their own inside their `Modal`; a `nonModal` `Popover` opens no `Modal` and uses the host around it. Any other `Modal` draws above the app's host, that of `feedback/Modal`, `DropdownMenu` (a `Menubar`'s menus too), `ContextMenu` and `PickerSheet` included: a portal opened inside one needs a `PortalHost` inside it, or `disablePortal`. That host is only as big as what holds it: in a `feedback/Modal`, whose panel is as tall as its content, the list of an `Autocomplete` or a `CreatableSelect` needs about 320 px of height round its field, or use a `Dialog`.
