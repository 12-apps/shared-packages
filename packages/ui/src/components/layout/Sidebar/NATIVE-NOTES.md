# Sidebar on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- The sidebar is as tall as its parent, where the web is `100vh`: give the parent a height (a full-screen view, or a fixed one). In a parent with no height it is as tall as its content.
- `floating` is placed inside its parent, 16px from the top, the bottom and its side, where the web is `position: fixed` in the window. To float over a screen it must be a direct child of the view that fills it.
- `floating` paints the theme's paper, on purpose: the web paints no ground, so the page shows through it. A background in `style` wins.
- `fixed` with `position="right"` draws its line on the left edge, the one facing the content, on purpose: the web draws it on the right edge whatever the side.
- `glass` has no backdrop blur: the 0.1 wash, the hairline and the shadow are drawn, and what is behind stays sharp.
- `collapsible` paints no ground, as on the web: pass one in `style` where the page would show through.
- `className` and `onToggle` are absent from the native types: there are no classes, and the web accepts `onToggle` without ever calling it. `style` is the override; the host's own control changes `open`.
- `collapsible` jumps to or from a width given as a fraction (1 or less), where the web glides; two px widths glide on both. It also jumps when the device asks for less motion, where the web always glides.
- A sidebar 0 wide (`collapsedWidth={0}`) draws no box once it is there, so its line and shadow go too and nothing in it can be reached by Tab or by a screen reader. The web clips it: its links are still in reach.
- Beside a wide sibling the sidebar keeps its width, where the web's can be squeezed by its row.
- There is no backdrop and no dismissal on either renderer, so the hardware back button has nothing to close here.
- `SidebarContent` is a `ScrollView`: it takes that component's props, and its `ref` is one.
