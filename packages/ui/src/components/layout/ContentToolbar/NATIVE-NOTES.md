# ContentToolbar on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `ContentToolbar`, `FilterTrigger` and `MultiSelectDropdown` are built, with the types `ContentToolbarProps`, `FilterTriggerProps` and `MultiSelectOption`. `ViewSelector`, `SortByDropdown`, `ColumnsMenu` and `SavedViewsMenu` are web-only, so a screen that composes one does not compile for native.
- `ContentToolbar` reads the `md` breakpoint from the window's width, as the web's media query does, not from its own box: below it the select-all is the checkbox, from it the text button.
- `ContentToolbar`'s leading group scrolls sideways in a `ScrollView` with no scrollbar; the web's shows a thin one.
- `ContentToolbar`'s Select All and Clear All are the native `Button` at `sm` in the neutral ink, weight 500, where the web's are 12 px at 600 in `text.primary`.
- `ContentToolbar`'s count wraps by whole words when its line is too narrow, where the web's keeps one line (`nowrap`, no shrink) and runs past its cluster. Yoga has no `min-content`, so the count and Clear All each draw their words alone in a hidden copy and keep its width as their floor: squeezed beside `leadingControls`, they never break inside a word, and the scrolling leading group gives way instead.
- `ContentToolbar`'s right-hand controls keep their own width as React Native's flex items do; the web sets `flex-shrink: 0` on each.
- `FilterTrigger` open is the native text `Button`'s `active` wash (its colour at low alpha), not the web's `action.selected` grey, and its label is weight 500, not 600.
- `FilterTrigger` and the toolbar's buttons have no hover tint; the pressed tint is the native `Button`'s.
- `aria-disabled` is not in the props on either renderer: both drop it, so a caller's pending state does not reach the trigger.
- Every ink the component paints is held at 4.5:1 on its own ground, in light and dark, so a muted or a pill label can be darker (lighter at night) than the web's. The "no results" line is not faded as the web's disabled menu item is.
- A disabled "Clear" keeps the native `Button`'s faded paint.
- The triggers have no hover tint, and the outlined and pill triggers show no pressed tint.
- The pill's clear cross is a button beside the trigger, the left end of the chip, 40 wide for a finger, not an element inside it.
- Beside a long label the inline value keeps 80 px, and a long value shortens before the label does.
- A trigger stays one line: a value or a pill label longer than its room ends in an ellipsis. Menu rows wrap.
- While the keyboard is up the menu moves above it and its list scrolls; the web has no soft keyboard to make room for.
- The menu is a `dialog` holding `checkbox` rows, where the web's is a `menu` of `menuitem`, while the trigger still says `aria-haspopup="menu"`.
- No arrow, Home, End or type-ahead movement between rows. Without a search field, the web moves between rows with these keys and Tab closes the menu; with one, the web keeps the arrows in the field, and Tab neither closes the menu nor moves the focus.
- A stacked menu is never narrower than 180 px; the web's takes the trigger's width, even a smaller one.
- On a device the focus is not given back to the trigger when the menu closes: React Native's `focus()` on a view does nothing unless a feature flag is on.
- The menu is placed with a percentage translate, so it needs the New Architecture.
- "Clear" changes size on the first tick: 14 px at weight 500 while disabled, 12 px at 400 once enabled. The web's is 12 px at 400 in both.
- `data-testid` names the trigger, `-clear`, `-search`, `-no-results`, and on native also `-paper` and `-backdrop`.
