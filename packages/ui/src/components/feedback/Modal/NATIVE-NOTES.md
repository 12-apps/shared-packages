# Modal on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `backdrop={false}` does not remove the scrim on EITHER renderer: the web hands MUI's `Modal` an undefined `BackdropComponent`, which falls back to MUI's own backdrop with the same `sx`, so native draws its scrim always too. Honouring the flag is a web change (`Modal.tsx`), made once, for both.
- `glass` paints its 0.1 paper wash and primary hairline without the 20px backdrop blur, and the scrim behind it is a flat `alpha(black, 0.2)` without its 8px blur — React Native has no backdrop filter.
- `gradient` paints a flat 0.1 wash of the primary hue where the web paints a 135° primary-into-secondary `linear-gradient` with a 10px backdrop blur: React Native core has neither a gradient fill nor a backdrop filter.
- The panel mounts and unmounts without a transition where the web fades it in (and slides `top` and `bottom` in from their edge) over 500ms. React Native's own `animationType` is forwarded, so a consumer who wants `"fade"` or `"slide"` passes it.
- `role="dialog"`, `aria-modal` and `aria-labelledby` sit on React Native's `Modal`, which is the dialog on this side; the web puts them on MUI's modal root. react-native-web gives the dialog role to the TOP-MOST modal only, so two stacked modals announce one. It also gives that role only once the modal is shown (`onShow`, one commit after mount, and never under jsdom with an `animationType`), so until then the panel carries the dialog role and its name itself: the dialog is there from the first render, and there is only ever one.
- The panel comes before the backdrop in the tree (and is lifted over it with `zIndex`), because react-native-web's focus trap focuses the first focusable view on open: the panel takes the focus, as MUI's modal root does on the web, so Enter right after opening does not press the backdrop.
- The window fractions (`90vw`, `90vh`, `80vh`, `10%`) are taken of `useWindowDimensions()`, so a modal drawn in a host smaller than the window (a split screen, an embedded view) sizes against the window, as the web's `vw`/`vh` do. While the soft keyboard is up the panel's ceiling also gives up the part of the window the keyboard covers.
- The panel's children sit in a `ScrollView` — React Native's `overflow-y: auto` — so a child that sets `overflowY` itself is the one scroller on the web and a scroller inside a scroller here.
- A `glow`ing or `pulse`ing panel stops clipping its children to its corners: a view's own shadow, and the pulse ring, are clipped by its own overflow on a device. The web keeps its clip and shows both.
- Raw text children are set in MUI's `body1` numbers and the body ink; a host that re-themes MUI's typography moves the web only.
