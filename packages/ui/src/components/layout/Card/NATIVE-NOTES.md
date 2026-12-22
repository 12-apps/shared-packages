# Card on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `glass` paints its 0.1 paper wash and primary hairline without the 20px backdrop blur — React Native has no backdrop filter.
- `gradient` paints the gradient's first stop flat (`primary.main`, `primary.dark` under a press) — React Native core has no gradient fill.
- Hover has no touch equivalent: what a variant changes on `:hover` (border colour, wash, shadow) is applied while PRESSED, and the 2px lift is not — the web itself returns an interactive card to `translateY(0)` under the pointer, which is where a finger leaves it.
- The pulse ring is an expanding hollow border rather than a `box-shadow` spread behind the paper: React Native cannot paint a child behind its parent's own background, so the ring grows outward from the card's edge instead of from under it, and its corner radius stays the card's rather than widening with the ring.
- A `glow`ing card stops clipping its children to its corners: a view's own shadow is clipped by its own overflow on a device, so the halo the caller asked for would not paint. The web keeps `overflow: hidden` there and shows both.
- `elevated` restates MUI's `shadows[1]`, the elevation every card inherits from `Paper` on the web, because React Native has no Paper to inherit it from; the variant's own `elevation: 4`/`8` are not CSS properties and paint nothing on either renderer.
- The loading spinner is the platform's `ActivityIndicator` at MUI's 40px `CircularProgress` diameter, not MUI's arc; on iOS the built-in `large` stands in for the exact size.
- `CardMedia` draws its image with `resizeMode="cover"` inside the sized box. MUI's `component` and the DOM `title` attribute are web-only — a device names the image through `accessibilityLabel`.
- `CardActions` spaces its children with `gap` where MUI uses `& > :not(style) ~ :not(style) { margin-left: 8px }`: the same 8px, applied by the container rather than by a sibling selector.
- A `gradient` card's `primary.contrastText` reaches its own text children and the house slots (`CardHeader`'s title and subtitle, `CardContent`, `CardActions`) through a context; the web puts one `color` on the card and lets CSS inherit it into everything below. A `Text` or an `Icon` that states no colour reads it too, on the web as well (FUT-8028); one that states a colour, or that sits on a ground of its own inside the card (a `Box` with `bg`, a nested card, a dialog), keeps the theme's ink. The header's subtitle is `text.secondary` elsewhere and takes the same ink here, on both.
- Title, subtitle and raw text children are set in MUI's default `h5`/`body1`/`body2` numbers; a host that re-themes MUI's typography variants moves the web only.
- A `dashed` accent card on the start side draws its solid 4px edge as a strip of its own over a uniform 1px dashed border, where the web draws one border with a solid `border-left`: iOS and Android dash a border only when every side has the same width and colour, and draw it solid otherwise. The start padding grows by 3px so the content sits where it does on the web. The dash length is the platform's own.
- A pressed interactive `outlined` card that is `dashed` keeps its dashed `text.secondary` border; the web's hover turns that border `primary.main` (still dashed). Touch has no hover, and a press is brief.
