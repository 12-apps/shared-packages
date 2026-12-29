# useScrolledSinceTap on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The reader's DRAG is what counts, of any of the library's vertical scrollers. The web compares where the page stands, so there a scroll the code asked for counts too, and one scrolled back to its place does not.
- Touches are heard in `Screen`, `AppFrame`, the overlays and the library's scrollers. A host with a root of its own, around plain `ScrollView`s, is not heard.
- A screen reader's activation sends no touch, so it does not count as a tap.
