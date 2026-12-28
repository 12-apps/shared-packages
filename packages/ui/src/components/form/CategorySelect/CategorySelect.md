# CategorySelect

A hierarchical picker: **the categories are the frame, whatever is filed at the
bottom is what you pick.** Two levels by default; as many as the payload has.

```tsx
import { CategorySelect } from '@12-apps/ui/form/CategorySelect';
```

## Why it exists

A flat select over a two-level catalogue forces an ambiguity on the user: ticking
"Bebidas" might mean the category itself or everything under it, and there is no
way to tell which from looking. This component removes the question by making the
category a heading and the subcategory the selectable thing — and, where a caller
genuinely needs "the whole category" as a value, by making that an explicit opt-in
(`allowParentSelection`) with a tri-state checkbox that says so.

## Options

Pass the catalogue **flat, carrying `parentId`** — the shape the API already
returns. The component nests it internally, memoised.

```tsx
const options = [
  { id: 'beb', name: 'Bebidas', count: 214 },
  { id: 'beb.agua', name: 'Águas', parentId: 'beb', count: 38 },
  { id: 'beb.refri', name: 'Refrigerantes', parentId: 'beb', count: 52 },
];
```

Never pre-indent `name` (`"— Águas"`). The row draws the nesting; a baked-in dash
travels everywhere the label goes, including the closed trigger.

An option whose `parentId` matches nothing is promoted to top level rather than
dropped, so a partial payload never makes a category invisible. So is an option
on a `parentId` RING — two rows naming each other would otherwise build a loop
every walk of the tree follows until the stack gives out.

### Depth

**Nothing caps it at two.** Point a `parentId` at a subcategory and you get a
third storey; the row indents one more step, folds, searches and reports its
path like every level above it.

```tsx
const options = [
  { id: 'beb', name: 'Bebidas' },
  { id: 'beb.refri', name: 'Refrigerantes', parentId: 'beb' },
  { id: 'p.coca', name: 'Coca-Cola', parentId: 'beb.refri' }, // an ITEM
];
```

Two things follow from a deeper tree, and both are the component's own doing:

- **A category stands for the leaves at the BOTTOM of it**, never for the
  subcategories in between. `Bebidas` ticked means every drink under every one of
  its subcategories, so the value a caller receives is uniformly leaves.
- **The section-heading treatment switches off** (see below), because a heading
  has no chevron and a three-level tree drawn flat is the list this component is
  adopted to replace.

## Which rows are selectable

`allowParentSelection` is the switch, and it gates exactly one thing: whether a
parent that HAS children can be ticked in its own right.

| `allowParentSelection` | has children | the row |
| --- | --- | --- |
| `false` (default) | yes | a **frame** — no control; what is filed under it is what you tick |
| `false` | no | **selectable** — it is itself the leaf |
| `true` | yes | **selectable** — ticking it selects **every leaf under it** |
| `true` | no | **selectable** |

Two of those deserve their reasons written down.

**A parent with children, flag on, selects its LEAVES** — not an id of its own.
That is what makes the value a caller receives uniform: always leaves, never a
mix of leaves and groups that every consumer would have to re-expand. The chip
tray collapses a fully-selected category back to one chip bearing the category's
name, so the user still sees "Bebidas" rather than six drinks.

**A childless category is selectable whatever the flag says.** The leaf-only
reading makes the category a heading and the subcategory the thing you pick — but
a childless category has no subcategory to offer instead, so that reading leaves
the row inert: no control, and a disclosure that opens onto nothing. It IS the
leaf, so it carries the control and draws no chevron. The rest of the component
always agreed: `leavesOf` returns its own id, `Marcar tudo` ticks it, and a chip
appears for it. The flag has nothing to gate there.

## The two modes

### `multi` — the filter

Ticks accumulate in a **draft**; `onChange` fires only when Apply is pressed. This
is the point of the mode: the list behind the panel does not refetch on every
click, and dismissing the panel discards.

```tsx
const [categories, setCategories] = useState<string[]>([]);

<CategorySelect options={options} value={categories} onChange={setCategories} />;
```

### `single` — the "move to…" picker

Choosing a row commits immediately; there is nothing to batch. The trigger then
reads the whole path — `Pai › Filha`, or `Pai › Filha › Item` on a deeper tree —
so the chosen leaf keeps its context once the panel has closed over it.

```tsx
<CategorySelect
  mode="single"
  label="Categoria"
  options={options}
  value={categoryId}
  onChange={setCategoryId}
/>
```

## Behaviour worth knowing

- **Opens with the top level unfolded.** On a two-level tree that is everything.
  On a deeper one the items stay one click away, which is the whole point of
  filing them under something. A **search reveals every hit regardless** — folded
  or not — and clearing it restores exactly what you had folded.
- **A frame you cannot tick is still a foldable ROW in a deep tree.** In a
  two-level tree, single-select draws it as an inert uppercase heading with its
  subcategories always on show: there is nothing to fold to, since everything
  under it is already the thing you came for. Add a third level and that reading
  breaks twice over — the heading has no chevron, so the panel opens onto the
  whole catalogue — so the treatment is dropped and every frame gets a chevron.
- **Selected categories pin above the list.** They survive scrolling and
  searching — a tick made at the bottom of a ten-category tree does not vanish
  the moment you look for the next one.
- **Search is accent-insensitive, both directions.** `agua` finds `Águas`;
  `graos` finds `Grãos e farináceos`. The hit is marked, and it always renders
  under its parent, which is what tells `Massas` (mercearia) from `Massas`
  (pratos principais).
- **A fully selected category collapses to one chip** bearing the category name,
  rather than one chip per child.
- **Below 480px the panel becomes a bottom sheet.**

## Keyboard

| Key | Does |
| --- | --- |
| `↑` `↓` | Move the cursor |
| `→` | Expand the row, at any depth |
| `←` | Collapse it, or jump from a leaf to its parent |
| `Space` | Mark the row (single-select: pick it) — a frame expands instead |
| `Enter` | Apply (single-select: pick, and expand on a heading, as `Space` does) |
| `Esc` | Cancel, returning focus to the trigger |

`Space`, `←` and `→` belong to the search field **only while it holds text**. The
panel opens focused on an empty field, so yielding them unconditionally would
leave the tree undrivable from the keyboard; type one character and they revert to
the field.

## Styling

Geometry is the design's absolute pixels — 38px trigger, 340px panel, 36px rows,
14px of indent per level, 1.5px checkbox borders. Those are deliberately not derived from `theme.spacing`,
which is an 8px grid and would round the design away.

**Colours come from the theme.** A tenant can white-label the palette, and the
library ships a dark mode; a hard-coded indigo would survive the rebrand while the
rest of the screen changed. On the default light theme the tokens resolve to the
design's own values.

**The selected trigger's ink follows the mode** (`accent-ink.ts`). Its label, its
clear × and the panel's picked chips are written in `primary.dark` in light mode and
`primary.light` in dark mode: `primary.dark` on the dark field read 3.1:1 for the label
and about 1.8:1 for the × (FUT-9251). The × rests at 0.8 opacity, which keeps it at 3:1
or more in both modes; `__tests__/accent-ink-contrast.test.ts` holds both floors.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `options` | `CategorySelectOption[]` | — | Flat, with `parentId` |
| `mode` | `'multi' \| 'single'` | `'multi'` | |
| `value` | `string[]` / `string \| null` | — | Shape follows `mode` |
| `onChange` | `(next) => void` | — | Fires on Apply / on pick |
| `label` | `string` | — | Rendered above the trigger |
| `placeholder` | `string` | `'Categoria'` / `'Mover para…'` | |
| `error` | `string` | — | Message + errored styling |
| `disabled` | `boolean` | `false` | |
| `loading` | `boolean` | `false` | Skeleton rows |
| `fullWidth` | `boolean` | `false` | |
| `showCounts` | `boolean` | `false` | Trailing `count` per row |
| `allowParentSelection` | `boolean` | `false` | Lets a parent **with children** be ticked (selecting all of them); see the table above |
| `clearable` | `boolean` | `true` | Whether the trigger shows its "×" to clear; `false` for a field that must always hold a value |
| `onCreateCategory` | `() => void` | — | CTA on the empty catalogue |
| `dataTestId` | `string` | `'category-select'` | |

## Test ids

Derived from `dataTestId`: `-trigger`, `-count`, `-clear-trigger`, `-panel`,
`-search`, `-search-clear`, `-select-all`, `-expand-all`, `-pinned`,
`-unpin-<id>`, `-list`, `-category-<id>`, `-expand-<id>`, `-option-<id>`,
`-footer`, `-clear`, `-apply`, `-cancel`, `-no-results`, `-empty-catalogue`.
