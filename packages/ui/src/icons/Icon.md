# Icon

One glyph, both renderers.

```tsx
import { Icon } from '@12-apps/ui/icons';
import LockOpenOutlined from '@12-apps/ui/icons/glyphs/LockOpenOutlined';

<Icon name="Close" size="sm" color="neutral" label="Fechar" />
<Icon glyph={LockOpenOutlined} size="sm" color="neutral" label="Aberto" />
```

## `name` or `glyph`

- **`name`** draws one of the 84 built-in glyphs. They are one table that every
  importer of `Icon` loads, so the table does not grow.
- **`glyph`** draws an imported one. `@12-apps/ui/icons/glyphs/<Name>` is a
  module per glyph, where `<Name>` is the `@mui/icons-material` name; a screen
  loads only the ones it imports. The file is plain data and is the same on web
  and native, so Metro, which does not tree-shake, loads only those too. All 356
  glyphs can be imported, the 84 included. One name is not MUI's: `ForkKnife` is
  the drawing of `@mui/icons-material/Restaurant`, whose name the vocabulary gate
  refuses in shipped source.

Coming from `@mui/icons-material`, the import changes its path and keeps its
local name, and the element becomes an `Icon`:

```tsx
import LockOpenIcon from '@mui/icons-material/LockOpenOutlined';      // <LockOpenIcon />
import LockOpenIcon from '@12-apps/ui/icons/glyphs/LockOpenOutlined'; // <Icon glyph={LockOpenIcon} />
```

A package or a page that draws only its own glyphs imports `GlyphIcon` from
`@12-apps/ui/icons/GlyphIcon`: `Icon` with `glyph` alone, without the table of
built-in names in the web bundle. On a device it is `Icon` itself.

There is no barrel of glyphs on purpose: on native it would load all of them.

The web `Icon` is MUI's `SvgIcon` drawing a path; the native `Icon` is
`react-native-svg` drawing the same path in the same 24-unit box. The path data
is **generated** from the installed `@mui/icons-material` by
`scripts/generate-icon-paths.mjs`: `src/icons/glyphs.json` lists the built-in
names (`paths.generated.ts`), `src/icons/importable-glyphs.json` the ones that
exist only as `glyphs/<Name>.ts`. **A new glyph is one line in
`importable-glyphs.json`** and `pnpm icons:generate`. `pnpm icons:check` fails CI
when a generated file drifts, and `pnpm icons:bundle` when, in the built
package, one glyph brings another or `Icon` brings any of them.

## A line glyph

A glyph whose data has a `strokeWidth` is a line drawing: its paths are stroked
that wide, with round caps and joins and no fill, on both renderers. The width is
in units of the 24 box, so it grows with `size`. `<Icon strokeWidth>` draws the
same glyph thinner or heavier; on a filled glyph it does nothing.

```tsx
import { Icon, type IconGlyph } from '@12-apps/ui/icons';

const LINE_CHECK: IconGlyph = { name: 'LineCheck', paths: ['M5 12l5 5 9-10'], strokeWidth: 2 };

<Icon glyph={LINE_CHECK} />
<Icon glyph={LINE_CHECK} strokeWidth={3} />
```

## A ring

`circles` are drawn round the middle of the glyph's box, and `box` is that box's
side when it is not 24. With a `strokeWidth` a circle is a line: `strength` draws
it faint, `share` draws that part of its lap, clockwise from the top. With no
`label` the whole glyph lets a press through, so a ring can lie over a button.

```tsx
const RING: IconGlyph = {
  name: 'Ring',
  box: 64,
  paths: [],
  strokeWidth: 4,
  circles: [{ r: 29, strength: 0.32 }, { r: 29, share: 0.4 }],
};

<Icon glyph={RING} size="px(64)" color="success" ink="onFill" />
```

## Props

| prop | type | notes |
|---|---|---|
| `name` | `IconName` | one of `glyphs.json`; this or `glyph`, never both |
| `glyph` | `IconGlyph` | the default export of `@12-apps/ui/icons/glyphs/<Name>` |
| `strokeWidth` | `number` | only with a line `glyph` (below): its stroke, in units of the 24 box; omit for the glyph's own |
| `size` | `xs` `sm` `md` `lg` `xl`, a px number, `px(N)`, or `text` | 16, 20, 24 (MUI's default), 32, 40; steps and numbers grow with the reader's text size on the web, `size="px(20)"` stays 20 px (a glyph in a ring of a fixed size) and is 20 dp on a device; `text` is a glyph inside a sentence: 1.1 times the size of the text around it, sitting on its line; on a device, only inside a ui `Text` (below) |
| `inline` | `boolean` | for a glyph of its own `size` inside a sentence: it sits under the line by 0.15 of the size of the text around it, as the letters do, whatever its own size. `size="text"` needs no `inline`. On a device, only inside a ui `Text`. Default `false` |
| `color` | a house colour, `inherit`, or any CSS colour | `inherit` is the surrounding text on the web and the theme's primary text on native, which has no `currentColor` |
| `ink` | `main` `onWash` `onFill` `onWhite` | `main` (the default) draws a house colour's `main`. `onWash` holds that `main` at 3:1, the non-text floor (WCAG 1.4.11), on the page, the paper and a popover's raised paper, bare and under the hover, selected and pressed washes, through `Text ink="onWash"`'s solver: the glyph of a checked chip or a pressed row. `onFill` is the role's `contrastText`, for a mark over a control filled with that role. `onWhite` is for a glyph on `Box bg="white"`, white by night too: the role darkened at night or, with no role, the day's body ink, as `Text ink="onWhite"`. With the others `neutral`, `inherit` and a CSS colour are drawn as they are. The same fill on both renderers |
| `label` | `string` | the accessible name, written as `aria-label` on both sides; omit for a decorative glyph, which is then `aria-hidden` on both sides |
| `hoverTitle` | `boolean` | whether the web glyph also carries `label` as an SVG `<title>`, which a browser shows as a tooltip while the mouse rests on it. `false` for a glyph whose words are already beside it, or under a `Tooltip`; the name stays. Either way a screen reader gets the label once, as the name. A device draws none either way. Default `true` |
| `testID` / `dataTestId` | `string` | defaults to `icon-<name>`, the glyph's own name when it is imported |

A device has no inherited font size to read, so `size="text"` follows the nearest
ui `Text` there, the reader's text scale included. Outside a `Text` (a `Heading`,
a `Paragraph`, a bare `Box`) it takes the `md` body size and is not lowered to
the line, so in a sentence it rides a little high, and in a large heading it is
smaller than the words. For a glyph in a sentence on a device, write the sentence
in a ui `Text`. The web has no such limit.

`IconProps` types the `name` form and `IconGlyphProps` the `glyph` form; both can
be extended. `ComponentProps<typeof Icon>` is the `name` form, so its `name` is a
plain `IconName`.

An icon a component is handed as a node takes its colour from `InkedIcon`:
`<InkedIcon color="danger">{icon}</InkedIcon>` draws the role's `main` on any
icon inside that states no colour, and `disabled` the theme's disabled ink. On a
device it reaches the house `Icon` handed to it directly. `ink` picks the step of
the colour as `Icon`'s does (`ink="onFill"` on a control filled with the role),
and `size="px(22)"` holds the icon at that size whatever size it came with.

Inside the package, a ported component draws its own glyphs through this
component rather than importing `@mui/icons-material` directly, so its native
twin can draw the same one.

The shared glyph catalog includes `VolumeUp` and `VolumeOff` for sound controls,
using the same generated Material paths on web and native. Name the enclosing
control with its action; leave the icon decorative when that control owns the label.

The terminal tile glyphs (`Pause`, `PlayArrow`, `Print`, `QrCode`, `Group`, `Cake`,
`SwapHoriz`, `Link`, `MergeType`, `CallSplit`, `ListAlt`, `EditNote`, `LockOpen`,
`Receipt`, `NotificationsActive`, `RoomService`, `ReceiptLong`, `LocalDining`,
`DeliveryDining`) let a native screen draw the same tile icons as a web admin, from the
same generated paths.

The device app glyphs (`PointOfSaleOutlined`, `PrintOutlined`, `ScaleOutlined`,
`SoupKitchenOutlined`, `TvOutlined`, `DeliveryDiningOutlined`, `CreditCardOutlined`)
are the outlined Material icons a host's install pages draw for the Caixa, the printer
program, the scale, the kitchen screen, the TV, the courier app and the card terminal;
each draws the same paths as the `@mui/icons-material` icon it replaces.
