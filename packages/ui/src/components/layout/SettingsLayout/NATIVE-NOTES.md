# SettingsLayout on React Native — known gaps

- One form of the navigation is mounted at a time, the one the window's width calls for; the web mounts them all and lets CSS choose. What must survive a rotation does: the open screen stays mounted (out of sight at the narrow index), and the search text is kept.
- The width is the window's, as in the web's media queries, not the box's: a layout in a narrow box on a wide window keeps its wide shape. Give `railBreakpoint` a number to move that.
- There is no `linkComponent`. An `href` alone makes a row or a chip a link, and `indexHref` alone draws the way back; both go through the navigator bound to `NavigationProvider`, which they need.
- The hardware back button and the back gesture are the host navigator's: a section is a route, so the component does not listen for them.
- A row's label, the disclosure's label, and the section's title and description take up to two lines; the web cuts them at one.
- Whether a status word fits beside its label is estimated from the letters of the label's longest word, since a device has no `min-content`; the web measures it. A label that only just fits ("Dados fiscais" in the card, with no icon) may give the word its own line here and not on the web.
- The disclosure's arrow turns at once, with no animation.
- A row's `icon` takes the row's colour only when it is the house `Icon`: React Native has no `currentColor`, so any other element brings its own.
- With `fillHeight`, below the breakpoint the rail and the panel are scroll views that are as tall as their content and do not move, so that crossing the breakpoint does not remount the open screen. The host's page scrolls there.
- The section strip keeps the open chip in view in a left-to-right layout only. In a right-to-left one, tried in a browser, the chip stays out of view until the visitor scrolls to it.
