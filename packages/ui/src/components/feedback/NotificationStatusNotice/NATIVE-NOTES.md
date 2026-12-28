# NotificationStatusNotice on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` and `sx` are web-only and left out of the native props; `style` takes their place on the root.
- The numbered steps are drawn, not a browser's `<ol>` marker: each number is a hidden-from-assistive-tech label in the indent, beside a `listitem` that holds the step alone (`role="list"` / `role="listitem"`; react-native-web renders `<ul>`/`<li>`, and a device's screen reader reads no list position).
- `aria-controls` from the toggle to the steps reaches the DOM only under react-native-web (`webAria`); a device has no such relation and reads `aria-expanded` alone.
- `data-status` is written through `dataSet`, so it exists only under react-native-web.
- The enable action, while `pending`, is `disabled` on a device (the native `Button`'s `loading`); under react-native-web it stays focusable with `aria-disabled` alone, as on the web; see `form/Button/NATIVE-NOTES.md`.
- The enable action and the steps toggle are capped at the width of the message and ask the native `Button` for `wrapLabel`, so a long label breaks onto more lines as the web's does, instead of the native button's one line and ellipsis (`form/Button/NATIVE-NOTES.md`).
- The steps are MUI's default `body2` numbers (`src/tokens/mui-type.ts`); a host that re-themes MUI's typography moves the web only.
