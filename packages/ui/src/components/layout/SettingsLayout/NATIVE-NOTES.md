# SettingsLayout on React Native — known gaps

- One form of the navigation is mounted at a time, the one the window's width calls for; the web mounts them all and lets CSS choose. What must survive a rotation does: the open screen stays mounted (out of sight at the narrow index), and the search text is kept.
- In a browser, the focus follows the part the shell takes away. Below the breakpoint, choosing a section in either list takes it to the panel, and the `drilldown`'s way back takes it to the row that opened the section. A width that takes the rail away hands its focus to the disclosure, to the way back, or to the panel; one that takes the disclosure, the way back or the chips away hands it to the open section's row, or to the panel. A focus on a control outside the shell stays there. The page does not scroll for any of these, except to bring into view a control that shows a keyboard focus. On a device the shell moves no focus and sends its screen reader nowhere.
- The width is the window's, as in the web's media queries, not the box's: a layout in a narrow box on a wide window keeps its wide shape. Give `railBreakpoint` a number to move that.
- There is no `linkComponent`. An `href` alone makes a row or a chip a link, and `indexHref` alone draws the way back; both go through the navigator bound to `NavigationProvider`, which they need.
- The hardware back button and the back gesture are the host navigator's: a section is a route, so the component does not listen for them.
- A row's label, the disclosure's label, and the section's title and description take up to two lines; the web cuts them at one.
- A group's description is in the secondary ink, on purpose: it is text to read, and the web's disabled ink is too faint for it.
- When a label and its status word do not fit on one line, the word goes on its own line under the label, and may take two; the web keeps it beside the label, on one.
- The disclosure's arrow turns at once, with no animation.
- A row's `icon` takes the row's colour only when it is the house `Icon`: React Native has no `currentColor`, so any other element brings its own.
- With `fillHeight`, below the breakpoint the rail and the panel are scroll views that are as tall as their content and do not move, so that crossing the breakpoint does not remount the open screen. The host's page scrolls there.
- The section strip keeps the open chip in view in a left-to-right layout only. In a right-to-left one, tried in a browser, the chip stays out of view until the visitor scrolls to it.
