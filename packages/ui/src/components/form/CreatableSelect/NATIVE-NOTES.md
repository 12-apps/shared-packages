# CreatableSelect on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app must mount `PortalHost` (`@12-apps/ui/utility/Portal`) at its root, inside `UiProvider`: it draws the list over the page. With no host the list opens in the page, under the field, pushing what follows down, and development logs a warning.
- Inside a `ScrollView` of the app, that `ScrollView` needs `keyboardShouldPersistTaps="handled"`, or the first tap on an option only puts the keyboard away. `Screen` has it already.
- Inside a `DropdownMenu` or `PickerSheet`, or React Native's own `Modal`, mount a `PortalHost` in it: the app's host is under them. `feedback/Modal`, `Dialog`, `Drawer`, `UsableModal`, `StackedModal`, `Popover` and `TopLayer` have their own, which covers the whole window, so inside one the list needs nothing added; a `nonModal` `Popover` opens no `Modal` and uses the host around it. A host is only as big as what holds it: one added inside a `feedback/Modal`'s panel, which is as tall as its content, cuts the list to the panel, so take it out (FUT-8858).
- `clearLabel`, `countLabel`, `loadingLabel` and `accessibilityHint` are native only: the clear button's name (the English "delete" without it), what a screen reader is told of the number of rows (the bare number), the spinner's name (the English "loading"), and what is read after the error.
- With no `noOptionsText`, or while `loading` with no option and no `loadingLabel`, no list is drawn: the web falls back to MUI's English "No options" and "Loading…".
- On a device the focus alone opens the list. On both, a press on a field whose list is open keeps it open, where the web's closes it while the text is empty; the arrow closes it.
- Picking the create row leaves the typed text in the field, where the web shows the row's own words until the value changes. While the create is on its way, or once it was refused, the text also outlives a blur, and the web drops it.
- One create at a time: until `onCreate` settles the create row is drawn off and picks nothing. The web starts one per pick.
- A create that is refused is not caught, as on the web: the rejection reaches the host's unhandled-rejection handler, so the caller shows it, through `error` for instance.
- Spaces round the typed text are ignored by the search, since a phone's keyboard ends a suggested word with one. The web's search counts them.
- With a hardware keyboard on a device, React Native reports typed characters, Enter and Backspace; arrows, Tab and Escape are only heard on react-native-web. Back closes the list on Android, once the system has put the keyboard away.
- An option is at least 40 px high, for a finger.
- Any touch that starts outside the field and the list closes the list, a swipe included; the web keeps it open on a swipe.
- A chosen value or a placeholder longer than the field is cut at its edge, with no "…"; the web ends it with one.
- An empty field that is disabled keeps the placeholder of an enabled one; the web fades it.
- The border does not change under a mouse; the web's darkens.
- The line said with no option, and the one while loading, are 14 px where the web's are 16, and the loading one has a spinner of its own beside the field's.
