# Component Development Guidelines

## Component Categories Reference

- `data-display`: Tables, Lists, Cards, etc.
- `feedback`: Alerts, Toasts, Modals, etc.
- `form`: Inputs, Selects, Checkboxes, etc.
- `layout`: Grid, Container, Stack, etc.
- `navigation`: Menu, Breadcrumbs, Tabs, etc.
- `utility`: AspectRatio, Portal, Transitions, etc.

## Component Structure

### Path Pattern

`packages/ui/src/components/{category}/{ComponentName}/`

Where:

- `{category}` is **kebab-case** (e.g., `form`, `navigation`)
- `ComponentName` is **PascalCase**

### Required Files

- `{ComponentName}.tsx` - Main component implementation
- `{ComponentName}.types.ts` - TypeScript type definitions
- `{ComponentName}.stories.tsx` - Storybook stories
- `{ComponentName}.test.stories.tsx` - Test stories
- `index.ts` or `index.tsx` - Export file
- `{ComponentName}.md` - Component documentation
- `tests.md` - Test status tracking
- `track.md` - Development tracking

## Implementation Requirements

### Core Implementation Checklist

- [ ] Required props implemented
- [ ] Optional props have defaults
- [ ] Forwards refs where needed
- [ ] Proper TS typing with exported interfaces
- [ ] Accessibility attributes (aria-\*, role, etc.)
- [ ] Theme integration via MUI (web) / `useUiTheme()` (native, when ported)
- [ ] Responsive design considerations
- [ ] A field's corner comes from the field radius — never a literal (see below)

### Field Radius

Every **field** — a text input, select, textarea, OTP slot, date or filter
trigger, toggle, and the buttons that share their rows — is drawn with ONE
corner: the theme's field radius (default `8`, `DEFAULT_FIELD_RADIUS`). A row
that mixed MUI's 4px text field, an 8px button and 999px filter pills read as
three kits glued together; this is the rule that stops it recurring.

| where | read it with |
|---|---|
| `styled()` / a `CSSObject` | `fieldRadius(theme)` — a number, in px |
| `sx` | `fieldRadiusPx` — `sx` multiplies a bare number by `shape.borderRadius` |
| a composite on MUI's own `TextField` | `fieldRootStyles` — as `styled()` styles or an `sx` entry |
| native | `theme.radius.field` from `useUiTheme()` |

All are exported from `@12-apps/ui/tokens`, and every field in this package
reads one of them itself, so it is right under any theme. A host sets the value
with `createAppTheme(mode, { fieldRadius })` (`@12-apps/app-shell/react`), with
`createUiTheme({ fieldRadius })`, or with `fieldRadius` on MUI's `createTheme`.
The two factories also apply `fieldRadiusOverrides(radius)`, which rounds MUI's
own `OutlinedInput`, `FilledInput`, `Button` and `ToggleButton` — the HOST's bare
MUI controls. A hand-built `createTheme` wants `components:
fieldRadiusOverrides(radius)` too, or those keep `shape.borderRadius`.

A wrapper around fields (a segment track, a glass group frame) is not itself a
field: its corner is the field radius PLUS its inset, so the two stay concentric.

It is NOT `shape.borderRadius`, which is the general radius cards, menus and
papers multiply. Badges, counters, chips, menus and cards keep that scale.

### Field Height and Border

A field also has ONE height and ONE resting border (FUT-2555).

**Height** is a multiple of the default font size — `rem` on the web, the 16dp
body size on native — so it grows with the type: `fieldHeight` (default `2.5`,
40px). `sm` and `md` are that standard; `xs` is `0.8×`, `lg` `1.2×`, `xl` `1.4×`.

| where | read it with |
|---|---|
| `sx` / `styled()` | `fieldHeight` (`fieldHeight(theme, size)` for a step) — a `rem` string |
| a MUI `TextField` / `Select` | `fieldControlStyles(theme, size)`, or `fieldTextFieldStyles` for radius + height + border together |
| native | `fieldHeightPx(theme.fieldHeight, size)` |

A one-line field is the height; a button is AT LEAST the height with its label
centred (a label that wraps still grows it); an icon-only button is that square.
Multiline fields grow with their rows; `filled` and `underline` are not drawn AT
the field height (their label sits inside the box) but use MUI's small density
alongside the outlined `md`, so they got shorter with it.

**Border** at rest is `fieldBorder(theme)` — 1px in `fieldEdge`'s colour, never
`divider` (a row hairline, not a control boundary). Hover, focus and error keep
their own. A variant that draws a different edge on purpose (`glass`,
`gradient`, `underline`, a coloured outline button) keeps it; a NEUTRAL outline
button is a field-row control and rests on the field border.

Hosts set the height with `createAppTheme(mode, { fieldHeight })`,
`createUiTheme({ fieldHeight })` or `fieldHeight` on MUI's `createTheme`; the
factories' `fieldOverrides(radius, height)` also put MUI's own outlined fields on
it.

### Brand colours — solve the palette once

A host with two brand colours solves its whole palette before it makes the theme
(FUT-9367). Components read the theme and calculate nothing:

```ts
import { checkThemeDefinition, solveBrandPalette } from '@12-apps/ui/tokens/brand-palette';
import { createUiTheme } from '@12-apps/ui/tokens';

const brandPalette = solveBrandPalette({
  primary: '#1B263B',
  secondary: '#F8D7A8',
  mode: 'light',
  contrast: { text: 4.5, nonText: 3 }, // left out: these numbers
});
const theme = createUiTheme({ brandPalette });
```

- `primary` and `secondary` are painted as typed, always. The page and the card
  move where that makes both stand out; every word, mark, line and status is
  solved on them. The entry has no renderer behind it (a server or a service
  worker can call it), and a page that passes no brand colours does not load it.
- `solveBrandColors`, from the same entry, gives the same colours without
  `belowDeclared`, the list of the pairs that read under their number: call it on
  a page that only paints them, which then loads neither the list nor what
  measures it. Where the colours are chosen or saved, use `solveBrandPalette`.
- The colour as a WORD is `ink`, as an icon or a line `mark`, on a selected row
  `selectedText` and `selectedMark`. `main` is only a fill. Where a fill does not
  stand out, `outline` is the edge to draw round it, else `null`; on another
  ground than the page and the card, read `solidRole(theme, role).outline`.
- A role stated in `palette` wins over the solved one. A `palette.background`,
  another `mode` or another `contrast` beside `brandPalette` throws: the inks were
  solved for these.

`checkThemeDefinition({ primary, secondary, mode, contrast, palette })` returns
every pair that reads under its number: `{ role, ground, ratio, declared }`. It
changes nothing. Run it in a test over the host's themes and where a brand's
colours are saved. What to do with a pair it reports:

- a role the host stated itself in `palette`: state another colour, or leave the
  role out and take the solved one;
- `primary.contrastText` or `secondary.contrastText`: no ink reaches the number
  on that fill. Declare a lower `brand` if large, bold labels are enough, ask for
  another brand colour, or accept it knowingly: the best ink is already in use.

### Density — no raw values

Every size and colour a component draws is RELATIVE to the theme, so that a
density mode is one decision in the theme rather than a hunt through every
component (FUT-2585). `pnpm quality:ui-tokens` enforces it on every pull request.

| you want | write | not |
|---|---|---|
| any length — font size, height, width, padding, gap, offset, radius, shadow offset, blur, keyframe distance | `rem(theme, 14)`, `sxRem(14)` in `sx`, `rems(theme, 0, 8, 32)` for a list | `'14px'`, `'0.875rem'`, `fontSize: 14`, `px(14)` |
| a container width equal to a breakpoint | `rem(theme, theme.breakpoints.values.md)` | `900` |
| a length JavaScript computes with (row height, overflow cost, cell size) | `remPx(theme, 52)` | `const ROW_HEIGHT = 52` |
| spacing in `sx` | `p: 2`, `gap: 1` (spacing units are already relative) | — |
| a colour | a palette role (`text.secondary`, `divider`, `action.hover`, `primary.contrastText`) or a named token from `@12-apps/ui/tokens` | `'#fff'`, `'rgba(0,0,0,.5)'`, `'white'`, `palette.grey[300]` |
| a length that must BE px (`IntersectionObserver.rootMargin`, a virtualiser's inline offset) | `` `${remPx(theme, 150)}px` `` | `` `${150}px` `` |

`rem(theme, px)` is `theme.typography.pxToRem(px)`: at MUI's defaults it is
exactly `px / 16` rem, so converting a literal changes nothing on screen, and a
host that moves `typography.fontSize` scales every size written through it
(`htmlFontSize` only declares what the root already is). Spacing units in `sx` (`p: 2`) and `theme.spacing()` follow
`theme.spacing` instead, so a density mode sets BOTH the type scale and the
spacing unit (and `fieldHeight`). The one literal left is the `1px` hairline
border (`FIELD_BORDER_WIDTH`).

A number that comes from the layout itself — a pointer-dragged width, a
virtualiser spacer computed from `remPx` pitches — is already right in px; wrap
it in `rem()` and it would scale twice. Those are `exempt` ledger entries, each
with its argument.

`*.metrics.ts` keeps its numbers in px — they are the native renderer's dp —
and the web reads them through `rem(theme, n)`. Colours are in scope there too.

A raw value that is right and always will be (a CSS mask's opaque stop, a
gesture's physical swipe distance) goes in `.ui-tokens-exceptions.json` as an
`exempt` entry WITH a written argument; everything else in that ledger is debt
that only shrinks.

#### Colours — the theme calculates, a component reads

The same check refuses a colour a component decides for itself, in web, native
and story files. A refusal names its rule and the token to read.

| rule | refused | read instead |
|---|---|---|
| `contrast-math` | a ratio, a luminance, a contrast floor | the solved token, or a floor in `theme.contrast` |
| `contrast-call` | `inkFor`, `holdContrast`, `brandPaint`… on a ground the theme states | `palette.<role>.ink`, `mark`, `washInk` |
| `colour-mix` | `alpha`, `darken`, `lighten`, `blend`, `color-mix()` | `wash`, `bannerWash`, `hover`, `scrim`, `shadow` |
| `fixed-ink` | black, white or a literal as an ink | `text.*`, `<role>.ink` |
| `role-ink` | a role's `main`, `dark` or `light` as an ink, status roles included; MUI's `<Typography color="primary">` | `<role>.ink` for words, `mark` for an icon |
| `brand-ink-ground` | `contrastText` on anything but that role's solid fill | `washInk` on a wash, `ink` on the page |
| `ground-not-token` | a background that is a literal, a mix or a gradient | `background.*`, `action.*`, `<role>.main`, `wash` |
| `text-opacity` | `opacity` on words, except disabled | `text.secondary` |
| `passed-colour` | a colour in `sx`, `className` or `style` given to a ui component, story `args` included | its `color` or `variant` prop |
| `no-story` | an exported component that draws and has no story | a story that names it |

When a state chooses both colours, write the same condition on both, or one
style per state:

```tsx
{ bgcolor: on ? 'primary.main' : 'action.selected', color: on ? 'primary.contrastText' : 'text.secondary' }
```

A ground the theme cannot know (a photo, a colour that is data) may call
`inkFor`, from the files listed in `scripts/lib/ui-tokens-data-grounds.mjs`.

Code with no theme and no framework (a server, a package's core) that has to
measure a contrast imports the formula from `@12-apps/ui/tokens/color`
(`getContrastRatio`, or `exactLuminance` and `ratioOf` for the unrounded ratio),
and the ratio to hold from the same entry (`resolveContrast().text`).
That entry imports nothing, on the web and on a device; never write the formula
again (FUT-8227).

#### Surface and soft-signal roles (FUT-3098)

Three colours the palette has no role for have one in `@12-apps/ui/tokens`.
Read them instead of computing a tint in the component:

| role | accessor | default (a host that sets nothing is unchanged) |
|---|---|---|
| a ground BELOW the page — a board, a floor plan, a lane that holds cards | `surfaces(theme).sunken` | `background.default` (no step) |
| a card lifted above that ground | `surfaces(theme).raised` | `background.paper` |
| the border of a raised card on the sunken ground | `surfaces(theme).borderOnSunken` | `divider` |
| the soft background of a signal (`'success' \| 'warning' \| 'error' \| 'info'`) | `softSignal(theme, signal)` | `palette[signal].main` at 8% (`SOFT_SIGNAL_OPACITY`) composited OPAQUE over `background.paper` |

```ts
import { softSignal, surfaces } from '@12-apps/ui/tokens';

const Board = styled('div')(({ theme }) => ({ backgroundColor: surfaces(theme).sunken }));
const Tile = styled('div')(({ theme }) => ({
  backgroundColor: surfaces(theme).raised,
  border: `1px solid ${surfaces(theme).borderOnSunken}`,
}));
const Notice = styled('div')(({ theme }) => ({
  backgroundColor: softSignal(theme, 'warning'),
  // Measure the pair your palette makes: stock `warning.main` on its own soft
  // ground is 2.85:1 and even `warning.dark` is 3.47:1 — both fail AA for
  // body text. Pick (or state) an ink that clears 4.5:1.
  color: theme.palette.text.primary,
}));
```

A host states its own values on the theme, per key, in the shape `uiInk`
uses — **`theme.uiSurfaces`** and **`theme.uiSoftSignal`**. A key left out keeps
its default. One theme is one mode, so each mode's theme carries that mode's
values, and the defaults already resolve against the mode's own palette.
The two keys are declared on MUI's `ThemeOptions` by `@12-apps/ui/tokens`, so
the theme file imports from it — importing only `@mui/material/styles` or the
package root fails with TS2353:

```ts
import '@12-apps/ui/tokens';

createTheme(base, {
  uiSurfaces: { sunken: '#D7DDD5', raised: '#FAFBF9', borderOnSunken: '#A5AEA3' },
  uiSoftSignal: { success: '#EAF1EB', warning: '#F1EFE6' },
});
```

- **A soft value is opaque.** The default is composited with `blend` (in
  `@12-apps/ui/tokens`, MUI's `blend`), so it is the same colour on any
  surface and its contrast with the signal's own text can be measured once. A
  host override must be opaque too: a translucent wash takes on whatever sits
  under it (FUT-854).
- **A default needs a palette it can read.** Hex, `rgb()` and `hsl()` are
  composited here; anything else (`white`, `var(--…)`, `color(…)`) comes back
  as a CSS `color-mix()` the browser resolves: a CSS value for `sx`, `styled`
  or `style`, NOT an input to colour arithmetic (`alpha`, `getContrastRatio`
  throw on it; canvas and SVG attributes cannot resolve `var()`), and opaque
  only if both inputs are. It needs Chrome 111+ / Safari 16.2+. One theme is one
  mode: with MUI's CSS-variable colour schemes the palette stays the light one,
  so state each mode's values.
- **`surfaces().raised` is not `neutralTones().raised`.** The latter is a fixed
  step on the grey ramp (800) for a dark panel on a light UI; the former is the
  mode's own card surface, the one that reads as nearer than `sunken`.
- The existing hand tints (`alpha(theme.palette.error.main, 0.05)` and the
  like) are not migrated yet; that is a follow-up under FUT-2585, one component
  family per PR. New code reads `softSignal`.

#### The `density` theme knob (FUT-2764/2765)

Because every size above is already RELATIVE to the theme, a single theme-level
factor is enough to make the whole package denser or roomier — no component is
touched, and `size` is untouched too (density SCALES; `size` is HIERARCHY).
`UiThemeOptions.density?: 'compact' | 'normal' | 'comfortable' | number` — a
named level, or a raw factor for a repository the three names don't fit (a
kiosk app, say). `UiThemeOptions.densityFactors?: Partial<Record<'compact' |
'normal' | 'comfortable', number>>` lets a repository redefine what a named
level itself means.

Precedence, highest first, and it differs by WHICH path sets the explicit
option (`UiThemeOptions` itself carries no `typography.fontSize` — only
`fontFamily`/`monospaceFontFamily` — so "an explicit `fontSize` wins" is never
a `createUiTheme` rule):

- On the `createUiTheme` path: an explicit `spacingUnit` / `fieldHeight` option
  (unchanged — these already win over everything below).
- On the MUI-native path (`densityThemeOptions`'s output, or a host's own
  `createTheme()` options merged around it): whichever `typography.fontSize` /
  `spacing` a host's own object literal states LAST wins — ordinary
  JavaScript object-spread order, not a rule this package enforces. See the
  worked example below for where that actually has to go.

Below that: a numeric `density` (used as the factor directly, no table
lookup) > `densityFactors[level]` (a repository's own override) > the
built-in table:

| level | factor | `typography.fontSize` (base 14) | `spacingUnit` (base 8) | `fieldHeight` (base 2.5, 40px `md`) |
| --- | --- | --- | --- | --- |
| `compact` | `0.9` | `12.6` | `7.2` | `2.25` (36px `md`) |
| `normal` | `1` (no-op) | `14` | `8` | `2.5` (40px `md`, unchanged) |
| `comfortable` | `1.1` | `15.4` | `8.8` | `2.75` (44px `md`) |

No `density` at all resolves to `'normal'`, factor `1` — today's numbers,
byte-for-byte; this is why an app that sets nothing sees no visual change. A
numeric `density` that is not a positive, finite number (`0`, a negative
number, `NaN`, `Infinity`) falls back to `'normal'` the same way, rather than
baking a broken factor into every size; a `densityFactors` entry that isn't
falls back to the BUILT-IN table's value for that same level instead (the
level itself is still the one asked for — only its factor was unusable).

**Three worked examples, one per repository shape:**

```ts
// A named level — e.g. a backoffice app that wants everything a size denser.
createUiTheme({ density: 'compact' });

// No `density` at all — e.g. a customer-facing storefront. Identical to today.
createUiTheme();

// A raw factor — e.g. a kiosk app whose own hardware needs a value none of
// the three names fit.
createUiTheme({ density: 1.15 });

// A repository redefining what "compact" itself means.
createUiTheme({ density: 'compact', densityFactors: { compact: 0.8 } });
```

A host that builds MUI's `createTheme()` directly — never calling
`createUiTheme`/`UiProvider` — uses the standalone entry point instead, which
gives the same numbers: `typography.fontSize`, `spacing`, `fieldHeight` (the
key `Input`/`Select`/`Button` all read directly for their own height) and
`components` (the matching `MuiOutlinedInput`/`MuiInputLabel` override for a
host's own bare fields — an optional 3rd argument names a non-default field
radius for that override; density never touches the corner, so it defaults to
the same one `createUiTheme` itself falls back to).

**Where it goes matters.** `createTheme(options, ...args)` only reprocesses
`spacing`/`typography` on its FIRST argument — every later argument is
deep-merged onto the theme those two already built, with no such
reprocessing. A host with a base theme and a SECOND theme layered on top of it
(`createTheme(outer, { palette: { ... } })` — the shape a two-theme host, such
as a backoffice app layering its own palette over a shared base, already
uses) must apply density where the BASE is built, not spread onto `outer`:

```ts
import { densityThemeOptions } from '@12-apps/ui/tokens';

// RIGHT — density goes into the base's own construction. A second, layering
// call on top of it is unaffected: it never restates spacing/typography/
// fieldHeight/components itself, so they carry over from `base` unchanged,
// already correctly scaled.
const base = createTheme({ palette: { primary: { main } }, ...densityThemeOptions('compact') });
const themed = createTheme(base, { palette: { primary: { main: brand } } });

// WRONG — a second, layering argument onto an ALREADY-BUILT theme does not
// get reprocessed: `spacing`/`typography.fontSize` overwrite the
// already-resolved `theme.spacing` function/`pxToRem` ratio instead of
// rescaling them.
createTheme(outer, { ...densityThemeOptions('compact') });
```

A host with its OWN overrides for components density's `fieldOverrides`
doesn't know about merges them in with `mergeMuiComponents` (also exported
from `@12-apps/ui/tokens`), which leaves a component only one side touches
untouched — but replaces a SHARED inner key (e.g. both sides styling
`MuiOutlinedInput`'s `root`) wholesale with whichever source is passed last,
rather than deep-merging it.

A `styleOverrides` callback already gets `{ theme }` and can read
`theme.density` directly; `useDensity()` is for a component that needs the
level in its own render logic instead — no table component sources its own
discrete density from it any more (`Table`, `DataViews` and `DataGrid` alike,
FUT-2886, reverting FUT-2769's default-from-theme half for all three): a
theme density scales their geometry exactly once, through `rem()`, so their
own discrete density stays `'normal'`/`'cozy'`/`'comfortable'` unless the
caller passes one or a viewer has one stored.

**Not yet scaled**: MUI's own fixed-px primitives (`IconButton`, `Chip`,
`Checkbox`, `Radio`, `Switch`, `ToggleButton`, `Tabs`, `TableCell`,
`Pagination`, `Slider`, `Avatar`) do not move with `density` yet — that is
FUT-2766–2768, tracked separately.

### Contrast: read the theme's number

The host states how strongly its app must read: `createUiTheme({ contrast })` on
web and native, `theme.contrast` on a bare MUI theme. `text` (4.5) is for words,
`large` (3) for large words, `nonText` (3) for marks and edges, and `brand` for a
control's label on a primary or secondary fill (unset, it equals `text`). A number
outside 1 to 21 is ignored and the default stands.

`disabledLabel: { min: 2.8, aim: 3, max: 3.2 }` is a range, for the label of a
control that is off: quiet, and still read. It follows none of the numbers above.
`disabledInk` (`@12-apps/ui/tokens`) calculates the ink from it, on
`action.disabledBackground`, on the bare surfaces or on the ground it is told:
the first time a label that is off is drawn, once per theme. A host that wants its
own states `action.disabledOnFill` and `action.disabledOnPage`; one that reads out
of the range is calculated past. `action.disabled` and `text.disabled` stay as they were.

- Never write a ratio in a component: ask the token that holds the ink.
- The `main` a host types for `primary` and `secondary` is painted as typed. When
  a label does not read on it, the ink changes, never the fill.
- A colour used as a WORD is `palette.<role>.ink`, never `palette.<role>.main`.

### Stacked buttons

A pair of actions that does not fit side by side STACKS — whole buttons, never
a label broken inside one — and a stack has ONE order across the package
(FUT-3831):

- **The primary on top, the dismissive one (Cancel) at the bottom.** It is the
  slot the primary holds on the right when the row fits, carried over, and it
  is the platforms' own convention: Material stacks a dialog's confirming
  action above its dismissive one, and Apple puts Cancel at the bottom of a
  stacked alert. On a phone the bottom is where a thumb lands first, so on a
  destructive question the near tap is the safe one.
- **The DOM keeps the dismissive one first**, so it is also first in the tab
  order; the visual order comes from `flex-wrap: wrap-reverse`, not from
  reordering the markup.
- **Stacked buttons span the row** where the container is narrow (a phone), so
  the stack reads as one column rather than two ragged widths.
- When the question steers toward keeping (`AlertDialog`'s
  `emphasis="cancel"`), the PRIMARY is the cancel, and it takes the top slot
  by the same rule.

`AlertDialog` (and so `ConfirmAction`) is the reference implementation.

**One exception: `InlineConfirm`.** Its pair sits inside a list row, not in a
dialog's footer, and there the VERB LEADS at the start edge with the cancel
after it — a row is read from its start, and the owner's approved frames for
the first host (FUT-5615, Mesas › Fila) draw it that way. Everything else here
holds: the cancel stays first in the DOM and the tab order (`row-reverse`
draws the order), whole buttons wrap, and stacked the verb is on top.

### Narrow layouts read the container

A component that lays out differently when it is narrow answers to the space it
is GIVEN — a container query on a named container — never to the viewport: a
media query cannot tell a phone from a narrow pane on a computer (`DayRuler`'s
`day-ruler`, `AlertDialog`'s `alert-dialog`).

### TypeScript Requirements

- All props properly typed
- No `any` without justification
- Correct generics/constraints
- Exported types available for external use
- Prop types exported alongside components

### Accessibility Requirements

- ARIA attributes present
- Keyboard navigation support
- Screen reader compatibility
- Focus management
- WCAG compliance

### Labels: every word is the host's (FUT-3860)

A component never writes a word a reader sees or hears. Sentences come from the
copy packs (`CHROME_COPY`, `DATA_GRID_COPY`, …); the small accessible names and
captions a component adds on its own (a close glyph's name, a spinner's, a sort
button's) come from the **labels pack**, and each is an OPTIONAL prop:

- **`labels?: Partial<XLabels>`** where the component adds several words
  (`Stepper`, `Timeline`, `Table`, `RichTextEditor`, `WorkflowStep`,
  `LoadingState`). The families are typed in `src/copy/labels.ts` (`UiLabels`,
  exported from `@12-apps/ui/copy`).
- **One `…Label` prop** where it adds one word (`closeLabel`, `deleteLabel`,
  `loadingLabel`, `copyLabel`, `collapseLabel`, …).

Omitted, each falls back to the English pack, `EN_US_UI_LABELS`
(`src/en-US.labels.ts`), which keeps the wording these components always
rendered — including the lower-case `close` / `loading` names tests query by —
so a new key is never breaking. A component resolves its `labels` with
`resolveLabels(defaults, overrides)` (`src/utils/resolve-labels.ts`): the
caller's keys laid over the English pack one by one, a key left `undefined`
ignored.

A host passes its own language from the pack:

```tsx
import { UI_LABELS } from '@12-apps/ui/locales';   // or PT_BR_UI_LABELS from '@12-apps/ui/pt-BR'

<Stepper steps={steps} activeId={current} labels={UI_LABELS['pt-BR'].stepper} />
<Dialog open={open} onClose={close} closeLabel={UI_LABELS['pt-BR'].common.close}>…</Dialog>
```

When you add a word to a component: add the key to its family in
`copy/labels.ts`, fill it in BOTH `en-US.labels.ts` and `pt-BR.labels.ts`, take
it as an optional prop defaulting to the English pack, and list the prop in the
component's `.md`. In this repository, `scripts/literal-copy-gate.mjs` (at the
repository root, not in the published package) refuses a bare literal in a copy
prop.

## React Native

A component can render on React Native from the same import path. The switch
is a `react-native` export condition, and the rules for porting one — the
`X.base.ts` / `X.types.native.ts` split, the shared `X.metrics.ts`, the native
Storybook that runs the SAME stories, the `native-skip` tag, the parity ledger
(printed by `pnpm native:ledger`) — are in [NATIVE.md](./NATIVE.md). Two rules matter while building any component,
ported or not:

- **Numbers live in `X.metrics.ts`**, in px, and the web derives its `rem` from
  them with `rem(theme, n)` (see "Density — no raw values"). A size written
  straight into a `styled()` call is a number the native renderer cannot find.
- **A `*.native.tsx` imports no MUI, emotion or react-dom.** The lint rule and the
  native tsup build both refuse it.

## Story Requirements

### Story Template Structure

```ts
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ComponentName } from './ComponentName';

const meta: Meta<typeof ComponentName> = {
  title: 'Category/ComponentName',
  component: ComponentName,
  parameters: {
    layout: 'centered',
    docs: { description: { component: 'Component description from documentation' } },
  },
  tags: ['autodocs'],
  argTypes: {
    // Define controls for each prop
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: {} };
```

### Required Story Scenarios

- Default (minimal props)
- All variants/types
- Interactive states (hover, focus, active, disabled)
- Size variations
- Content variations (empty/min/max)
- Edge cases (long text, overflow)
- Accessibility (keyboard, screen reader)
- Responsive (mobile/tablet/desktop)
- Theme (light/dark) if applicable
- Glass effect variant (if applicable)
- Loading state (if applicable)
- Error state (if applicable)
- Empty state (if applicable)

## Test Requirements

### Test File Structure

```ts
import type { Meta, StoryObj } from '@storybook/react-vite';;
import { userEvent, within, expect, waitFor, fn } from '@storybook/test';
import { ComponentName } from './ComponentName';

const meta: Meta<typeof ComponentName> = {
  title: 'Category/ComponentName/Tests',
  component: ComponentName,
  parameters: { layout: 'centered', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test'],
};
export default meta;
export type Story = StoryObj<typeof meta>;
```

### Test Categories

1. **Interaction Tests** - User interactions and state changes
2. **Form Interaction Tests** - Form-specific behaviors
3. **Keyboard Navigation Tests** - Keyboard accessibility
4. **Screen Reader Tests** - Screen reader compatibility
5. **Focus Management Tests** - Focus handling
6. **Responsive Design Tests** - Different viewport sizes
7. **Theme Variation Tests** - Light/dark theme support
8. **Visual State Tests** - All visual states
9. **Performance Tests** - Rendering performance
10. **Edge Cases Tests** - Boundary conditions
11. **Integration Tests** - Component composition

### Test Pass Criteria

- **PASS**: Element with `aria-label="Status of the test run"` contains `PASS` in textContent
- **RUNS**: textContent contains `RUNS`
- **FAIL**: textContent contains `FAIL`

## Documentation Requirements

### Component Documentation (`{ComponentName}.md`)

- Component purpose and use cases
- Props documentation with examples
- Usage examples
- Accessibility notes
- Best practices

### Test Tracking (`tests.md`)

```markdown
# {ComponentName} Test Status Tracking

## Test Files Status

- [ ] {ComponentName}.test.stories.tsx created
- [ ] All test categories implemented

## Storybook Tests Status

### Direct Links (quick access)

- Basic Interaction: <paste URL from UI>
- Form Interaction: <paste URL from UI>
- Keyboard Navigation: <paste URL from UI>
- Screen Reader: <paste URL from UI>
- Focus Management: <paste URL from UI>
- Responsive Design: <paste URL from UI>
- Theme Variations: <paste URL from UI>
- Visual States: <paste URL from UI>
- Performance: <paste URL from UI>
- Edge Cases: <paste URL from UI>
- Integration: <paste URL from UI>

### Test Results

| Test Name            | Status  | Pass/Fail | Notes       |
| -------------------- | ------- | --------- | ----------- |
| Basic Interaction    | Pending | -         | Not started |
| Form Interaction     | Pending | -         | Not started |
| Keyboard Navigation  | Pending | -         | Not started |
| Screen Reader        | Pending | -         | Not started |
| Focus Management     | Pending | -         | Not started |
| Responsive Design    | Pending | -         | Not started |
| Theme Variations     | Pending | -         | Not started |
| Visual States        | Pending | -         | Not started |
| Performance          | Pending | -         | Not started |
| Edge Cases           | Pending | -         | Not started |
| Integration          | Pending | -         | Not started |
| [add more if needed] | Pending | -         | Not started |

Legend: Pending | Running | PASS | FAIL

## Static Stories Status

- [ ] Default story
- [ ] All variants covered
- [ ] Glass effect variant (if applicable)
- [ ] Hover state story
- [ ] Disabled state story
- [ ] Loading state story (if applicable)
- [ ] Error state story (if applicable)
- [ ] Empty state story (if applicable)

## Lint Status

- [ ] No lint errors
- [ ] No warnings

## TypeCheck Status

- [ ] No type errors
- [ ] All props properly typed

## Overall Component Status

- [ ] All tests passing
- [ ] Lint clean
- [ ] TypeCheck clean
- [ ] Stories working
- [ ] Ready for production
```

### Development Tracking (`track.md`)

- Component title and one-paragraph description
- Each prop and one-line description of its effect
- Sections: **Lint**, **Type Errors**, **Testing Scenarios**, **Storybook Tests List**, **Current** plan
- Session tracking with BRL date/time and remaining TODOs

### Component Task Assignment (`components.tasks.md`)

Located at `packages/ui/components.tasks.md`, this file tracks:

- Component work assignment status
- Agent assignments (omega-[number] format)
- Work progress states:
  - `(working)` - Currently being implemented
  - `(completed)` - Implementation finished
  - `(verified)` - Human confirmed production-ready
  - `(rechecking)` - Quality assurance in progress
  - `(needs-fixes: reason)` - Issues found during QA
  - `(blocked: reason)` - Work cannot proceed
  - `(partial: phase X)` - Partially completed

Format example:

```
14. Slider (completed) [omega-1] - 2025-09-06 21:30 - All 11 test stories PASS; lint clean; TypeScript clean
```

**Important**: Always check and update this file before starting work on any component to avoid conflicts with other agents.

## Code Quality Standards

### Code Quality

All code quality checks are handled by `pnpm check:component`:

- TypeScript compilation
- ESLint compliance (auto-fix then verify)
- Build validation
- Import/export structure

**Note**: Never run individual linting or type-checking commands. The check:component script handles everything.

## Build and Bundle Requirements

### Export Requirements

- Component must be properly exported from index file
- Types must be exported for external use
- All public APIs documented

### Build Verification

- Component builds without errors
- No missing imports/dependencies
- Build output generated as configured
- All exports bundled correctly

## Package Management

- **Package manager**: pnpm (enforced by `"preinstall": "npx only-allow pnpm"`)
- **Dependencies**: Check existing libraries before adding new ones
- **Framework**: MUI integration required for theming
- **Testing**: Storybook test framework

## Component Validation Command

### Usage

```bash
cd packages/ui
pnpm check:component <category> <ComponentName>
```

### What It Validates

The `check:component` script (`packages/ui/scripts/check-component.js`) performs 14 comprehensive checks:

1. **Documentation catalog** - Component listed in docs
2. **Task tracking** - Entry in components.tasks.md
3. **Change scope** - Only allowed files modified
4. **Test patterns** - No bypass patterns used
5. **Storybook** - Server is reachable
6. **TypeScript** - Component compiles without errors
7. **ESLint fix** - Auto-fixes formatting issues
8. **Build** - Component builds with tsup
9. **ESLint verify** - No remaining lint issues
10. **Folder structure** - Required files present
11. **Barrel exports** - Proper index exports
12. **Stories coverage** - All required stories exist
13. **Design tokens** - Using theme tokens correctly
14. **Accessibility** - A11y stories and tests present

The command must complete successfully before considering a component ready.

## Conventions

### Naming Conventions

- Components: PascalCase (e.g., `ButtonGroup`)
- Props: camelCase (e.g., `isDisabled`)
- Files: Match component name
- Categories: kebab-case (e.g., `data-display`)

### Code Style

- Follow existing patterns in codebase
- Use existing utilities and libraries
- Maintain consistent indentation
- Prefer composition over inheritance
- Use discriminated unions for type safety

### Security Best Practices

- Never expose or log secrets/keys
- Validate all user input
- Sanitize rendered content
- Follow OWASP guidelines
- Implement proper CSP compliance
