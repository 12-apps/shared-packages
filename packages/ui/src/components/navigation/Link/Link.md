# Link and the router port

A screen moves between screens and reads where it is through this entry, never
through its host's router, so the same screen runs on the web and on a device.

```tsx
import { Link, matchPath, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from '@12-apps/ui/navigation/Link';

const { pathname } = useLocation();
const { tenantSlug = '' } = useParams();
const navigate = useNavigate();

<Link to={`/loja/${tenantSlug}/impressoras`}>Impressoras</Link>
<Link to="/loja/a/produtos" appearance="button" variant="solid">Ir para Produtos</Link>
<Link to="/loja/a/pedidos/12" underline>Pedido 12</Link>
<Link to="/loja/a/config/caixa" appearance="button" weight="bold" minTapHeight={40}>Ativar o caixa</Link>
navigate('/loja/a', { replace: true });
```

## The host binds it once

`NavigationProvider` takes the router's hooks. react-router's own have these
shapes, so a web host passes them unchanged, inside its router:

```tsx
import { useHref, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { NavigationProvider } from '@12-apps/ui/navigation/Link';

const ROUTER = { useNavigate, useLocation, useParams, useHref, useNavigationType }; // a module constant

<BrowserRouter>
  <NavigationProvider binding={ROUTER}>…</NavigationProvider>
</BrowserRouter>
```

A native host binds its navigator the same way. `useHref` is optional; without
it a link's `href` is its `to`. `useNavigationType` is optional too; see below.
A hook read with no provider above throws and names the provider; a `Link` does
not need one on the web (see [Link](#with-no-provider)).

### In an app's tests

A test setup file installs one binding for every test, so a component renders
with no wrapper:

```tsx
import { setDefaultNavigationBinding } from '@12-apps/ui/navigation/Link';

setDefaultNavigationBinding({ useNavigate, useLocation, useParams, useHref });
```

Every hook here, and `Link`, reads it when no `NavigationProvider` is mounted; a
mounted one always wins. It is kept on the global object, so a copy of the
package loaded after `vi.resetModules()` reads it too. `null` removes it, and a
hook with no provider throws again. Change it between tests, never under a
mounted tree. An app itself mounts `NavigationProvider`.

## useNavigate

`navigate` takes a path, a history delta, or a target in parts:

```tsx
navigate('/loja/a', { replace: true });
navigate(-1);
navigate({ pathname: '/loja/a', search: 'tab=1', hash: 'topo' });
navigate({ search: params.toString() }, { replace: true }); // the current path, a new query
navigate({ hash: '' });                                      // the current path, no query, no hash
```

A target lands where react-router's object form does. `search` and `hash` may
come with or without `?` and `#`. With no `pathname` the move stays on the
current path, and a `search` or `hash` left out or empty is cleared; an empty
`pathname` is the current route. A `?` or `#` inside `pathname`, or a `#` inside
`search`, throws.

The port turns the target into a string before it calls the host (`?` when
nothing is left, `.?` for the current route alone, never an empty string or a
bare `.`), so a host implements `NavigateFunction` as before. `navigate` stays
the same function while the host's does.

The options are `replace`, `state` and `preventScrollReset`, which keeps the
scroll position on a host that resets it after a move (react-router's
`ScrollRestoration`); a host that resets nothing may ignore it.

## useParams

Name the route's segments to have them typed. Each still reads
`string | undefined`, since the route may lack it:

```tsx
const { tenantSlug = '' } = useParams<{ tenantSlug: string }>();
```

## Which entry, and how the screen got there

`useLocation()` returns `{ pathname, search, hash, key, state }`. `key` names the
history entry and stays the same while the entry does, so a screen can keep a
record per entry (what each one was pushed on top of). react-router's location
carries it; a binding whose location has none reads `"default"`, the key
react-router gives a session's first entry.

`useNavigationType()` answers how the screen got to the current entry:
`'PUSH'`, `'REPLACE'` or `'POP'` (Back, Forward, or the first entry). It is the
binding's optional `useNavigationType` hook; a binding without it reads `'POP'`,
react-router's value for the first entry. Existing bindings keep compiling.

`state` is the host state the entry was moved to with (`navigate(to, { state })`
or `<Link state>`), typed `unknown`: check its shape before reading it.
react-router's location carries it, `null` when the move gave none; a binding
whose location has none reads `undefined`. Existing bindings keep compiling.

## matchPath

`matchPath(pattern, pathname)` tells whether a pathname is a route's address,
without a router: a pure function, the same code on both builds. It answers
`{ params, pathname }` or `null`, with react-router 7's semantics: `:name`
takes one segment, `:name?` may be absent, a trailing `/*` takes the rest as
`*`, trailing slashes are ignored, letters match in any case unless
`caseSensitive`, and a param keeps its spelling except `%2F`, read as `/`.

```tsx
matchPath('/:storeSlug/orders/:orderId', '/a/orders/7');             // { params: { storeSlug: 'a', orderId: '7' }, pathname: '/a/orders/7' }
matchPath('/:storeSlug/orders', '/a/orders/7');                      // null: exact by default
matchPath({ path: '/:storeSlug/orders', end: false }, '/a/orders/7'); // { params: { storeSlug: 'a' }, pathname: '/a/orders' }
```

`end: false` matches the start of the pathname on a segment boundary
(`/a/orders-2` does not match). One difference from react-router: an optional
static segment (`/a?/:b`) does not shift the params, where react-router hands
the segment to the next param.

## Link

| prop | |
|---|---|
| `to` | the target, as the host's router spells it; a path unless `external` |
| `external` | `to` is an address outside the app; see below |
| `replace`, `state` | passed to `navigate` |
| `appearance` | `text` (default), an inline link; `button`, the house `Button`, a label that wraps centred on every line (`variant`, `color`, `size`, `icon`, `iconPosition`, `weight`, `minTapHeight`, `fullWidth`) |
| `minTapHeight` | the least height a finger can press, in design px (`40`). On a text link only the anchor's box grows, above and below the words; the text, its line and its neighbours stay put, so leave room where another control is near |
| `underline` | a text link is underlined at rest too, not only under the pointer: for a word that no sentence tells apart as a link (a table's cell). Its ink also holds on the tint a table row takes under the mouse, in dark also where MUI lifts the table's paper |
| `disabled` | muted, no `href`, goes nowhere |
| `wrapLabel` | `appearance="button"` only: a label that does not fit breaks onto more lines, as `Button`'s: nothing changes on the web, where it already does; on native it is otherwise one line with an ellipsis. Needs a capped width (`fullWidth`, a parent's width) |
| `onClick` | runs before the move; on the web, `preventDefault()` in it cancels the move |
| `aria-label`, `dataTestId` | default test id `link` |

On the web it is a real anchor with the bound `href`: a plain click is the
router's move, and a modified or middle click (new tab, new window) stays the
browser's. On native a press calls the bound `navigate`, and a `data-*` mark is
not forwarded: a phone has no attribute to carry it.

### With no provider

On the web a `Link` with no provider above it (an error page, a mail preview, a
page outside the app's router) is a plain anchor: its `href` is `to`, as it is
spelled, and every click is the browser's, a full page load. `onClick`,
`disabled` and a refused address work as they do under a provider. If the app
lives under a base path, spell it in `to`: no router is there to add it.

A device has no address bar to follow a path, so there a path of the app still
throws and names the provider. An `external` address opens through the OS, and a
refused one is inert, with or without a provider.

## Outside addresses

`external` opens `to` outside the app instead of through the router: on the
web an anchor with `target="_blank"` and `rel="noopener noreferrer"`, on a
device the OS. A host that must open it elsewhere (a desktop shell sending it
to the machine's browser) adds `openExternal` to its binding. It is a plain
method, not a hook, and it is called on the binding, so a class's `this` holds:

```tsx
const ROUTER = { useNavigate, useLocation, useParams, useHref, openExternal: (url: string) => shell.open(url) };

<Link to="https://example.com/settings" external appearance="button">Open the settings</Link>
```

An `external` link also works where the provider is mounted above the router: a
terms window or an error screen the app draws before its routes. The router's
hooks throw there; the link still calls them, and does without their answer. A
path of the app needs the router, and throws there. `external` may change while
the link is mounted: it stays the same element and keeps the focus.

A link opens only what `isOpenable` allows, and renders inert (no `href`,
nothing moves) otherwise. In the app, only a path is allowed: a scheme
(`https:`, `javascript:`) or `//host`, `/\host` or `\\host` leaves the app.
`external` allows `http:`, `https:`, `mailto:` and `tel:` and refuses every
other scheme. `isOpenable` is exported for a host that checks an address
before it renders one.

## useSearchParams

The query string, read and written through the same binding: it is built from
the bound `useLocation` and `useNavigate`, so a host binds nothing more.

```tsx
const [params, setParams] = useSearchParams();
const kind = params.get('tipo');                       // a URLSearchParams

setParams({ tipo: 'tv' }, { replace: true });          // a record (an array value repeats the key)
setParams((current) => {                               // or from the current params
  current.delete('pagina');
  return current;
});
setParams('');                                         // clears the query
```

A set moves to the same path with the new query; the options go to
`navigate`. As with react-router, the hash is dropped. The params object stays
the same while the query does not change, so it can sit in a dependency list.
Both builds parse the query with the same code (`search-params.ts`), not the
platform's string parser: React Native's splits a value on every `=`.
