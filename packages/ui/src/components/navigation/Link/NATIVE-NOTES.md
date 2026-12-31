# Link on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A device has no address bar and no new tab: a press moves through the bound navigator (an `external` link through the binding's `openExternal`, else `Linking.openURL`), and `href` is set only under react-native-web, where the text is an anchor. `onClick` cannot cancel the move on a device; it runs, then the navigator moves.
- With no `NavigationProvider` above it, a link to a path of the app throws, where the web's is a plain anchor: only a navigator can open that path. An `external` link opens through `Linking.openURL`, and a refused address is inert.
- The text link carries no underline unless `underline` asks for one: the web draws one on hover, which a touch screen does not have.
- `useSearchParams` reads `search` from the bound `useLocation`: a native navigator keeps route params, not a query string, so its binding spells them as `search` (`?tipo=tv`) for the screens that read one.
- `useSearchParams` needs React Native 0.80+: 0.79's `URLSearchParams` takes a record only (pairs become one wrong key), has no `forEach`, and throws "not implemented" from `get`, `has`, `set` and `delete`. The package's peer floor (0.79) still covers every other Link export.
- `useLocation().key` and `useNavigationType()` come from the bound navigator: a native binding that keeps no entry key reads `"default"`, and one without `useNavigationType` reads `'POP'`. `matchPath` is pure and is the same code on both builds.
- `useLocation().state` comes from the bound navigator: a native binding spells the state it carries with a move as `state` on its location, and one that keeps none reads `undefined`.
- `navigate`'s target object (`{ pathname, search, hash }`) reaches the bound navigator as a path string, `?a=1` when it names no pathname (the current path) and `?` when nothing is left. `preventScrollReset` reaches it too; a navigator that never resets the scroll ignores it.
- `minTapHeight` on a text link grows the link's own box. A link nested inside a `Text` has no box on a device (React Native ignores a nested text's padding), so there it changes nothing: place it beside the `Text`.
