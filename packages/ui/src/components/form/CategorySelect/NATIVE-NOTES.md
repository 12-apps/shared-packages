# CategorySelect on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Below 480px it is a bottom sheet of at most 88% of the window, above it a panel under the trigger; as on the web it follows the window while open. Both open and close at once: the web's grow and slide are not drawn.
- The trigger's label is cut with an ellipsis, with no `title` to read the whole: a screen reader is told the label uncut.
- There is no hover highlight; a pressed trigger, row, chevron or × shows a wash instead.
- The caret, search, check, minus, chevron and × marks are the library's filled glyphs at about the web's sizes; the web draws its own strokes.
- The words a search found carry the web's yellow with no rounded corners and no padding: React Native rounds no part of a line of text. In a dark theme they turn dark: the yellow is as light there.
- Weights step to the ones a system font has: the web's 450 is 400, its 550 is 600.
- `size` sets the trigger's height to an `Input`'s of that size. The web takes the prop and draws one height.
- The arrows, Home and End move no cursor over the rows: `category-keyboard` and `useCategoryKeyHandler` stay on the web. Under react-native-web Tab walks the rows, and Space or Enter presses one. The soft keyboard's own key only puts the keyboard away; under react-native-web Enter in the search leaves the caret there, and the web's applies the draft.
- On a device a row that can be picked is a `checkbox` (mixed for a part of a category) or a `radio`: React Native has no `option`. Under react-native-web it is an `option`, as on the web.
- Opening draws the first 12 rows and the rest as the list is scrolled, so a long catalogue does not hold the open back.
- The footer's buttons, and those of the no-results and empty states, are the library's native `Button`, with its own type and pressed look.
- In a room too short for all of it, as over a soft keyboard on its side, the list gives way first, down to one row, and then the tray of chips scrolls in what is left; with no room for the tray's label and one line of a chip there is no tray, and the footer alone counts what is picked. The search and the footer stay whole, and in less than one row's room the list is cut. The web's panel runs out of the window.
- The quick actions stand in a 44px row of their own, so the head is 13px taller than the web's.
- The chevron keeps the web's 22px picture in a 44px press. The × of a chip takes a finger on 44px across and about the chip's own height, so it does not take the press of the chip under it.
- Sizes and type follow the theme's density factor; the web's follow the MUI type scale.
- `inputRef` is native only: its `focus()` goes to the trigger, unless it is disabled. The web's form finds the trigger in the DOM.
