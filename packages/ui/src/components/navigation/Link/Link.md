# Link and the router port

A screen moves between screens and reads where it is through this entry, never
through its host's router, so the same screen runs on the web and on a device.

```tsx
import { Link, useLocation, useNavigate, useParams } from '@12-apps/ui/navigation/Link';

const { pathname } = useLocation();
const { tenantSlug = '' } = useParams();
const navigate = useNavigate();

<Link to={`/loja/${tenantSlug}/impressoras`}>Impressoras</Link>
<Link to="/loja/a/produtos" appearance="button" variant="solid">Ir para Produtos</Link>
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
| `to` | the target, as the host's router spells it |
| `replace`, `state` | passed to `navigate` |
| `appearance` | `text` (default), an inline link; `button`, the house `Button` (`variant`, `color`, `size`, `icon`, `iconPosition`) |
| `disabled` | muted, no `href`, goes nowhere |
| `onClick` | runs before the move; on the web, `preventDefault()` in it cancels the move |
| `aria-label`, `dataTestId` | default test id `link` |

On the web it is a real anchor with the bound `href`: a plain click is the
router's move, and a modified or middle click (new tab, new window) stays the
browser's. On native a press calls the bound `navigate`.
