# TutorialOverlay on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- **A step names its target by a key or a ref, not a CSS selector.** Native has no document to query: `target` is the key a `<TutorialTarget target="…">` wrapper registers, and `targetRef` (a ref to any view) wins over it. The web's `target` stays a selector. The shared stories point at `#id` selectors, so in the native Storybook their cards stay hidden, as the web's do for a selector that finds nothing; `TutorialOverlay.native.stories.tsx` drives the native tour with `TutorialTarget`.
- The target and the overlay's layer are measured in the window with `measureInWindow` on every frame while a step is shown (`useFollowedBoxes`), so the ring and the card follow a scroll, a rotation or a resize; the web reads `getBoundingClientRect` once per step and again on `resize`. Until the target and the card have both answered, the card is drawn hidden in place.
- The overlay is drawn at the nearest `PortalHost`, above the app; with no host it is drawn in place, with a warning, as every native `Portal` is.
- The device's Back skips the tour while it is shown. The arrows and Escape step and skip only in a browser (react-native-web), as on the web; a device has no keys for them. The tour has no field, so the on-screen keyboard never opens for it.
- The web's gradients are drawn flat: the action button in the first stop of the violet celebration gradient, the finish button in the first stop of the mint one. The card has no `backdrop-filter` blur behind it.
- The close button beside the title is the shared 40px `CloseButton`; the web's is MUI's small 30px one.
- The navigation row always wraps (Back and Next go under Skip and Start over when they do not fit); the web wraps it only below its `sm` breakpoint.
- Next's "complete the required action first" is its accessibility hint; the web shows it as a `title` tooltip on hover.
- The step dots change size and colour at once; the web eases them over 0.3s.
- The card stands still, with no float, when the device asks for less motion; the web floats it whatever the setting.
