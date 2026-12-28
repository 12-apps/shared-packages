# SectionOnboarding on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The configured form opens and closes at once: the web's `Collapse` slides it open, the native view mounts it when opened and unmounts it when closed (`unmountOnExit`), with no height animation.
- The web root takes a `className`; the native one takes `style` instead.
- The summary's row or column follows the WINDOW's width against MUI's `sm`, as the web's `direction={{ xs, sm }}` does; a narrow section inside a wide window stays a row on both.
- The edit toggle is the house outline `Button` at `sm`; MUI's small outlined button uppercases its label, and the house button does not.
- The steps sit in a sideways `ScrollView`; the web's `overflow-x: auto` box shows the browser's scroll bar, a device shows its own indicator.
