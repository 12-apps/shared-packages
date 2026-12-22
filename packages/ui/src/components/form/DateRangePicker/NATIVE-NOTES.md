# DateRangePicker on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` and `dataTestId` are not in the native types: React Native has no CSS classes, and `testID` (or `data-testid`) names the root. A `style` prop lands on the root, over its own padding, paper and shadow, for a host that already has a surface.
- A quick range is 44 tall at every width; the web's is about 32. The row of pills and the column are taller for it.
- A quick range over the cap is a disabled button. A screen reader on a device still reads it with its reason, but on the web build of this file (React Native Web) it is no tab stop, which the web's own is: React Native Web's button takes no `aria-disabled` of its own.
- React Native has no paste event and hands a paste over as the field's new text, so a pasted `AAAA-MM-DD` is recognised in that text. It replaces the field wherever the caret was, as on the web.
- `aria-describedby` reaches the web build only. On a device a rejected pair is the field's spoken hint, and the line is a live region on Android and an announcement on iOS.
- With `fieldsPlacement="beside"`, the quick ranges' column is taken off the row before the months and the fields are placed. The web leaves it out of that sum, so between about 920 and 1120 wide its fields are squeezed there.
- Each layout is chosen from the picker's own width, read before the first paint. Where it cannot be read that early, the first frame draws the fields under the months.
- It is an inline control, as on the web: the panel it stands in owns Back, the closing and the focus. It was checked inside the native `Dialog`, not on a device. That `Dialog` ends above the soft keyboard, but nothing in it scrolls the day being typed into its shortened body; what the platform does about that was not seen on a phone.
- The paper is the theme's flat paper. The web's `uiSurfaces.raised` has no native counterpart.
- `onChange` is called once for the tap that ends a range. The web calls it twice there, with the same range.
