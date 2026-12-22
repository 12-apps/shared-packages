# ContentToolbar on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Only `MultiSelectDropdown` and the type `MultiSelectOption` are built. `ContentToolbar`, `ViewSelector`, `SortByDropdown`, `FilterTrigger`, `ColumnsMenu` and `SavedViewsMenu` are web-only, so a screen that composes one does not compile for native.
- `aria-disabled` is not in the props on either renderer: both drop it, so a caller's pending state does not reach the trigger.
- Every ink the component paints is held at 4.5:1 on its own ground, in light and dark, so a muted or a pill label can be darker (lighter at night) than the web's. The "no results" line is not faded as the web's disabled menu item is.
- A disabled "Clear" keeps the native `Button`'s faded paint.
- The triggers have no hover tint, and the outlined and pill triggers show no pressed tint.
- The pill's clear cross is a button beside the trigger, the left end of the chip, 40 wide for a finger, not an element inside it.
- Beside a long label the inline value keeps 80 px, and a long value shortens before the label does.
- A trigger stays one line: a value or a pill label longer than its room ends in an ellipsis. Menu rows wrap.
- While the keyboard is up the menu moves above it and its list scrolls; the web has no soft keyboard to make room for.
- `data-testid` names the trigger, `-clear`, `-search`, `-no-results`, and on native also `-paper` and `-backdrop`.
