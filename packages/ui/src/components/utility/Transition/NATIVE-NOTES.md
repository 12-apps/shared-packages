# Transition on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The durations and curves are MUI's defaults (`Transition.metrics.ts`): the native theme has no `transitions`, so a web theme that changes them is not followed here.
- `appear` does not animate: a Transition mounted with `in` shows its end state at once. Holding the first frame until the device answers about less motion, as `platform/entrance.native.ts` does, would let it run.
- A slide travels the window's width or height, not the exact distance to the screen edge MUI measures from the element's position.
- Every variant runs on the JavaScript driver, because a collapse animates a height, which the native driver cannot.
- The `onEnter`, `onEntered`, `onExit` and `onExited` callbacks take no DOM node, and the other react-transition-group props (`addEndListener`, `nodeRef`, `timeout`, `onEntering`, `onExiting`) are web-only.
- An `easing` other than `cubic-bezier(…)`, `linear` or the `ease` keywords (such as `steps()`) runs as MUI's `easeInOut`.
