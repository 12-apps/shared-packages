# Portal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app must mount `PortalHost` at its root, inside `UiProvider`; with no host the children render in place and development logs a warning.
- `container` (an `HTMLElement`) has no native meaning: it is ignored and the children go to the host.
- The children render under the host, so only the ui theme is carried over: any other React context between the host and the `Portal` is not seen by them.
- A React Native `Modal` (`Dialog`, `TopLayer`) draws above the host: a portal opened inside one needs its own `PortalHost` inside it. In a `Dialog` or a `UsableModal` that host is itself inside the scrolling body or the paper, so a `Portal` does not get a notice (a `nonModal` `Popover`) out: it is still cut at that edge. Until FUT-8189 is delivered, put the message in the dialog's own content.
