# Autocomplete on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app must mount `PortalHost` (`@12-apps/ui/utility/Portal`) at its root, inside `UiProvider`: it draws the list over the page. With no host the list opens in the page, under the field, pushing what follows down, and development logs a warning.
- Inside a `ScrollView` of the app, that `ScrollView` needs `keyboardShouldPersistTaps="handled"`, or the first tap on an option only puts the keyboard away. `Screen` has it already.
- Inside a `DropdownMenu` or `PickerSheet`, or React Native's own `Modal`, mount a `PortalHost` in it: the app's host is under them. `feedback/Modal`, `Dialog`, `Drawer`, `UsableModal`, `StackedModal`, `Popover` and `TopLayer` have their own, which covers the whole window, so inside one the list needs nothing added; a `nonModal` `Popover` opens no `Modal` and uses the host around it. A host is only as big as what holds it: one added inside a `feedback/Modal`'s panel, which is as tall as its content, cuts the list to the panel, so take it out (FUT-8858).
- The `*ClassName` props and `portal` do not exist here; `style` reaches the outer view.
- `renderSuggestion` draws under the host, so of the React contexts around the field only the ui theme reaches it.
- `countLabel` is native only: a screen reader is told how many suggestions there are, and it words the count (the bare number without it).
- `removeLabel` is native only: it names a chip's remove button (the English "delete" without it).
- With a hardware keyboard on a device, React Native reports typed characters, Enter and Backspace; arrows, Tab and Escape are only heard on react-native-web. Back closes the list on Android, once the system has put the keyboard away.
- While a newer text waits out `debounceMs`, a `value` that comes back older does not replace it; the web lets it.
- A list with no option and no message to show is not drawn; the web draws an empty paper.
- An option is at least 40 px high, for a finger; the web's one-line row is 36.
- While a `ScrollView` scrolls, an open list trails its field: the field is measured once a frame and the answer comes later. On react-native-web that is 40 to 60 px for a frame, up to about 90 px over 8 to 16 frames of a smooth Page Down; it then stands exactly on the field. The web's list has no such delay, and neither has a scroll of the whole document.
- Any touch that starts outside the field and the list closes the list, a swipe included; the web keeps it open on a swipe.
