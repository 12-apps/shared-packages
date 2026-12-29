# usePageVisible on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- An app that iOS calls `inactive` (a system question, the notification shade, the app switcher) still counts as on screen, since it is still drawn. The web has no such state.
