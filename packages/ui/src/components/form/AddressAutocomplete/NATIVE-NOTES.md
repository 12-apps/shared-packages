# AddressAutocomplete on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The app binds its own address provider with `AddressServicesProvider`: four calls that answer by a promise (`AddressServices`). With none bound the field stands off and says that the map could not be loaded. There is no built-in provider and no test one.
- `googleMapsApiKey` does not exist here: it loads a script, which only a browser runs.
- The permission for the location is the app's to ask, inside `getCurrentPosition`. The field gives up after ten seconds without an answer; that time starts again each time the app returns to the front, so the system's question does not count.
- Of the copy, `loadingMaps`, `mapsServicesInitFailed`, `geolocationUnsupported`, `geocoderUnavailable`, `noMockLocation` and `mockLocationNotFound` are not used: there is no script to wait for, and a call that fails is worded by what was asked.
- Every suggestion the provider gives is listed. The web lists only those that hold the typed text.
- Spaces around the text do not count for the three letters a search needs, and picking a suggestion does not search again for it. On the web both do.
- There is no clear button.
- The label sits above the box, as the native `Input` draws it: there is no floating label. `floating` still hides it, and here it stays the field's accessible name.
- `variant="glass"` paints the native `Input`'s flat wash: there is no backdrop blur.
- With no provider bound, the field's label and the line under it are the grey of a disabled field; the red alert under them has the full words. On the web both are red.
- A long value or placeholder is clipped at the edge of the box, with no "...".
- The location button has no hover wash and no tooltip. Its name is `copy.useCurrentLocation`.
- The location button moves the focus to the field only when it held the focus itself, as after Tab and Enter. A touch or a mouse press leaves the focus where it is, so no keyboard comes up. The web moves it to the field on every press.
- The list touches the field: no gap, no border and no blur. The web leaves 8px and draws a 1px border. In the dark theme its paper is lighter than the web's.
- In the list, the messages are 14px (web 16px), the street line is medium weight (web regular), and the loading row has a spinner.
- A device has no `aria-describedby`: the error, or the helper text, is read as the field's accessibility hint, before the hint a `Tooltip` around the field hands it.
- The app must mount `PortalHost` (`@12-apps/ui/utility/Portal`) at its root, inside `UiProvider`: it draws the list over the page. With no host the list opens in the page, under the field, pushing what follows down, and development logs a warning.
- Inside a `ScrollView` of the app, that `ScrollView` needs `keyboardShouldPersistTaps="handled"`, or the first tap on a suggestion only puts the keyboard away. `Screen` has it already.
- Inside a `feedback/Modal`, `DropdownMenu` or `PickerSheet`, or React Native's own `Modal`, mount a `PortalHost` in it: the app's host is under them.
- With a hardware keyboard on a device, React Native reports typed characters, Enter and Backspace; arrows and Escape are only heard on react-native-web. Back closes the list on Android, once the system has put the keyboard away.
- Any touch that starts outside the field and the list closes the list, a swipe included; the web keeps it open on a swipe.
