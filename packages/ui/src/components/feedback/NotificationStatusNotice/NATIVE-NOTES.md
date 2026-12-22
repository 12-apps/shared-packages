# NotificationStatusNotice on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` and `sx` are web-only and left out of the native props; `style` takes their place on the root.
- The numbered steps are drawn, not a browser's `<ol>` marker: each number is a hidden-from-assistive-tech label in the indent, beside a `listitem` that holds the step alone (`role="list"` / `role="listitem"`; react-native-web renders `<ul>`/`<li>`, and a device's screen reader reads no list position).
- `aria-controls` from the toggle to the steps reaches the DOM only under react-native-web (`webAria`); a device has no such relation and reads `aria-expanded` alone.
- `data-status` is written through `dataSet`, so it exists only under react-native-web.
- The enable action, while `pending`, is natively disabled as well as `aria-disabled` (the native `Button`'s `loading`), where the web keeps it focusable; see `form/Button/NATIVE-NOTES.md`.
- A long enable label ends in an ellipsis at the width of the message, where the web wraps it onto a second line: a native `Button` label is one line (`form/Button/NATIVE-NOTES.md`).
- The steps are MUI's default `body2` numbers (`src/tokens/mui-type.ts`); a host that re-themes MUI's typography moves the web only.
