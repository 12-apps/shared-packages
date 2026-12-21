# Breadcrumbs on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A crumb with an `href` moves through the host's `NavigationProvider`, as `Link` does, and an address outside the app goes to the host's opener or the OS; the web draws a plain anchor and the browser follows it. A trail whose crumbs have only `onClick` needs no provider. `onClick` runs first, and `event.preventDefault()` cancels the move.
- An `href` a link may not open (`javascript:`, an app's own scheme) runs `onClick` and moves nowhere; the web hands it to the browser as given.
- The hidden crumbs open in the native `DropdownMenu` (a `Modal`), named "show more" from `copy`, instead of the web's floating box; Escape, the Android Back button and a press outside close it.
- One separator follows the collapse button. The web draws two there: its own and MUI's.
- `collapseBehavior="menu"` loses a crumb on both renderers: the button takes the second place of the trail, and the crumb that was there is neither drawn nor in the menu. With the default `mobileMaxItems` of 3 the lost crumb on a phone is the current page. The rule is shared (`Breadcrumbs.collapse.ts`), so its fix reaches both.
- A crumb's own `icon` is drawn as given. The web tints it through CSS `color`; React Native has no inheritance, so pass an `<Icon size color>` in the ink you want. The built-in home icon follows the crumb.
- `variant="glass"` is a translucent bar with its border and shadow and no blur, and the current crumb's gradient is one flat wash.
- A crumb's `tooltip` is left out of the native types: a touch screen has no hover to show it on.
- There is no hover, slide-in or pulse. The ellipsis carries its tooltip's text as its accessible name.
- The ellipsis is drawn in `text.secondary`. The web's `text.disabled` is 2.68:1 on white, under the 4.5:1 a text needs.
- Under react-native-web, Enter does nothing on a crumb that has only `onClick`: with no `href` it is not an anchor, and react-native-web leaves Enter on a link to the browser. The web gives that crumb `href="#"`.
- The list is a `View` with `role="list"`, not an `<ol>`, so there is no ordinal markup.
- MUI's own `Breadcrumbs` props (`sx`, `classes`, `itemsBeforeCollapse`, `expandText`) are web-only; the native bar takes `style`.
