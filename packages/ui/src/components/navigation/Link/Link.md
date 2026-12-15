# Link and the router port

A screen moves between screens and reads where it is through this entry, never
through its host's router, so the same screen runs on the web and on a device.

```tsx
import { Link, useLocation, useNavigate, useParams, useSearchParams } from '@12-apps/ui/navigation/Link';

const { pathname } = useLocation();
const { tenantSlug = '' } = useParams();
const navigate = useNavigate();

<Link to={`/loja/${tenantSlug}/impressoras`}>Impressoras</Link>
<Link to="/loja/a/produtos" appearance="button" variant="solid">Ir para Produtos</Link>
<Link to="/loja/a/config/caixa" appearance="button" weight="bold" minTapHeight={40}>Ativar o caixa</Link>
navigate('/loja/a', { replace: true });
```

## The host binds it once

`NavigationProvider` takes four hooks. react-router's own have these shapes,
so a web host passes them unchanged, inside its router:

```tsx
import { useHref, useLocation, useNavigate, useParams } from 'react-router-dom';
import { NavigationProvider } from '@12-apps/ui/navigation/Link';

const ROUTER = { useNavigate, useLocation, useParams, useHref }; // a module constant

<BrowserRouter>
  <NavigationProvider binding={ROUTER}>…</NavigationProvider>
</BrowserRouter>
```

A native host binds its navigator the same way. `useHref` is optional; without
it a link's `href` is its `to`. A hook read with no provider above throws and
names the provider.

## Link

| prop | |
|---|---|
| `to` | the target, as the host's router spells it; a path unless `external` |
| `external` | `to` is an address outside the app; see below |
| `replace`, `state` | passed to `navigate` |
| `appearance` | `text` (default), an inline link; `button`, the house `Button` (`variant`, `color`, `size`, `icon`, `iconPosition`, `weight`, `minTapHeight`) |
| `disabled` | muted, no `href`, goes nowhere |
| `onClick` | runs before the move; on the web, `preventDefault()` in it cancels the move |
| `aria-label`, `dataTestId` | default test id `link` |

On the web it is a real anchor with the bound `href`: a plain click is the
router's move, and a modified or middle click (new tab, new window) stays the
browser's. On native a press calls the bound `navigate`.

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

A set moves to the same path with the new query; `replace` and `state` go to
`navigate`. As with react-router, the hash is dropped. The params object stays
the same while the query does not change, so it can sit in a dependency list.
Both builds parse the query with the same code (`search-params.ts`), not the
platform's string parser: React Native's splits a value on every `=`.
