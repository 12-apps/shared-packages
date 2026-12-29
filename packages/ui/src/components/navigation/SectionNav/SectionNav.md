# SectionNav

A section's own navigation: the handful of screens one kind of work moves
between, drawn as a **bottom bar** on a phone or a **rail** on a wide screen.

It knows no product. The host decides every destination, label, icon, count,
which destination is current, and how links navigate. The component decides
only how they are drawn: the order of the bar's slots, the raised primary
action, the sheets, and the rail's sections.

## When to use it

- A work area a person moves around many times an hour, where a menu behind a
  ☰ costs a tap and a scroll every time.
- Use `Tabs` instead when the screens are views of ONE thing on one page, and
  `NavigationMenu` for a whole app's menu.

## Layouts

| `layout` | draws | menus |
|---|---|---|
| `bar` | a bottom row: the destinations, `more` last, `primary` raised in the middle | open as bottom sheets over the page, stopping above the bar — and above the raised `primary` when there is one, so it never draws over a sheet |
| `rail` | a vertical list: `back`, `heading`, a `primary` menu as one button, the destinations, then `more` | `primary` opens as a menu anchored to its button (named by `title`); `more` is listed under its `title` |

Which layout to use is the HOST's call. A bar beside a sidebar is two
navigations competing for one glance, and only the host knows what else is on
screen.

## Props

- **layout**: `'bar' | 'rail'`.
- **label**: the navigation landmark's accessible name.
- **destinations**: `SectionNavDestination[]`, each with `id`, `label`, `icon`,
  `href` OR `onSelect`, `badge?`, `quietBadge?`, `quietBadgeLabel?`, `active?`, `disabled?`, `dimmed?`,
  `loading?` and `dataTestId?`.
- **primary**: a `SectionNavMenu` (`label`, `icon`, `title`, `groups`) or a
  `SectionNavAction` (`label`, `icon`, `onSelect`, `disabled?`, `dimmed?`, `loading?`). In
  the bar it is the raised button. A menu opens its sheet, and the button's name
  becomes `copy.close` while it is open. An action runs on tap and its label is
  drawn under the button.
- **more**: a `SectionNavMenu`. In the bar it is the last slot, and its badge
  is the sum of its entries' badges, and its quiet badge the sum of their
  `quietBadge`s.
- **back**, **heading**: the rail only.
- **linkComponent**: the element every `href` renders through, for example a
  router adapter taking `href`. It defaults to a plain `<a>`. The adapter must
  pass on `className` (the styling), `onClick` (a sheet entry closes its sheet
  through it), `aria-current` and `data-testid`; one that drops `onClick`
  leaves the sheet open after the navigation.
- **copy**: `SectionNavCopy` (`close`, `badge(count)`, `attention?`, `quietBadge?(count)`), REQUIRED. The component
  carries no words. `PT_BR_SECTION_NAV_COPY` and `EN_US_SECTION_NAV_COPY` are
  named packs; `SECTION_NAV_COPY` is the locale pack.
- **dataTestId**: the prefix for every test id (`section-nav`).
- **compact**: `boolean`, default `false`. Icons only, a size down, for a host
  that folds its chrome so the content gets the screen. See *Compact*.

## Compact

`compact` draws the same navigation as icons only. Nothing is removed: every
label stays its control's accessible name (out of sight) and its `title`
tooltip, every count stays on its icon, every menu still opens.

| `layout` | compact draws |
|---|---|
| `bar` | 48px instead of 60; each slot its icon, its label folding away (shrinking and fading) as the bar shrinks; the raised button 40px instead of 52, lifted less, with its label as a tooltip and no caption under an action. Height and labels animate (200ms) unless the reader asked for reduced motion. |
| `rail` | each row, the way back (an arrow when it brings no icon) and a `primary` menu's button as their icon, centred; the heading, `more`'s title and its group titles out of sight. Made for a column 64px wide; the host sets the width. |

`sectionNavBarInset(theme, { compact: true })` is the compact bar's full
height, so a host's reserved foot follows the bar as it folds.

A slot's name includes its count ("Board, 3 pending") while its tooltip is the
label alone, so a screen reader may read the label a second time as the
description; the tooltip is there for a pointer, which sees no words otherwise.

## A bar of verbs

The same bar pins a SCREEN's actions at its foot: give destinations an
`onSelect` instead of an `href`, and `primary` a `SectionNavAction`. A bar of
places and a bar of verbs are one component, so they cannot drift into two
looks one tap apart.

- `disabled` draws the slot dimmed and makes it a native disabled button, even
  when it carries an `href`: a link cannot be disabled, and one that looks
  dimmed but still navigates is a lie. A tap does nothing; `onSelect` is not
  called.
- A slot that is not live (`disabled`, `dimmed`, `loading`) carries TWO cues,
  because a theme's disabled ink is darkened to stay readable and may then sit a
  hair from the live ink (4.54:1 against 4.75:1 on the fechar bar): the
  `text.disabled` colour, and a lighter label (weight 400, against a live slot's
  600) over a fainter icon (opacity 0.6 on the icon only; the label text is never
  faded, so it keeps its contrast). Under a `dimmed` control, which still
  answers a tap, that colour is held at the theme's `contrast` (see below).
  The raised primary does the same when `disabled` or `loading`: a caption of
  weight 400 and a fainter icon. A live caption keeps the theme's own weight,
  usually 400 too, so for the raised primary the icon is the cue that counts.
- `dimmed` is for an act the screen cannot do now but should EXPLAIN when
  tapped. It is drawn like `disabled` (a lighter label and a fainter icon) with
  one difference: its words are text one acts on, so the `text.disabled` colour
  is kept only where it reads at the theme's `contrast.text` on what it is drawn
  over, and is moved until it does where it does not (the default light theme).
  `disabled` and `loading` keep the plain `text.disabled`. It reports
  `aria-disabled="true"`, but it is NOT natively disabled: it stays focusable,
  its `onSelect` still fires, and the host answers with a message (why not, and
  what would make it possible). It is never lit. An action `primary` takes
  `dimmed` too: the raised button is drawn as a disabled one (its fill, a
  lighter caption in that same readable ink, a fainter icon) and its `onSelect`
  still runs; in the rail its row is dimmed the same way, readable at rest and
  hovered.
- `loading` replaces the icon with a spinner and reports `aria-busy` and
  `aria-disabled="true"` until the write it started answers. It stays
  focusable, so the keyboard keeps its place, and a tap is ignored. The same
  holds for a loading action `primary`. Native `disabled` is used only for
  `disabled`.
- `active` on an action slot marks a TOGGLE that is on: it lights the slot and
  reports `aria-pressed="true"` (`false` when `active: false`). Only a link
  reports `aria-current="page"`; an action is not a page.
- A menu entry, and a whole menu, can be `disabled` too. In the bar a disabled
  menu's trigger is inert and opens no sheet. In the rail a disabled `primary`
  is a disabled button, and a disabled `more`, listed rather than behind a
  trigger, has every row inert.
- `dataTestId` on a destination, entry, action or menu replaces the id the nav
  would derive, for a host whose suites already drive their own.

A menu's **groups** carry `entries`. Each entry has an `href` (a link) or an
`onSelect` (an action). `layout: 'grid'` draws three tiles across in the sheet;
`list` (the default) draws one row per entry with its `description`. Choosing
an entry closes the sheet.

## Counts

`badge` is how many things behind a destination wait on the viewer. `0` and
`undefined` draw nothing, because "nothing waiting" and "not known yet" are not
numbers. The count's accessible name is `copy.badge(n)`, and it is quiet
(`aria-live="off"`) because it moves on a poll.

`badge: '!'` says something waits that is not a count — money still owed, a
state to resolve. It is named by `copy.attention` (optional on a host's own
copy, falling back to `copy.badge(1)`) and never adds to a menu's roll-up.

`quietBadge: n` is a SECOND count beside `badge`, for work that waits but asks
nothing of the viewer (a queue, a backlog). It is a neutral grey pill
(`text.secondary` on `action.selected`, 4.5:1 in light and dark) at the icon's
top-left, while `badge` keeps the top-right, so the two never overlap, even in
a 320px bar of five slots. It is never summed into `badge`; `0` and `undefined`
draw nothing, and it works alone. A destination or entry names it with
`quietBadgeLabel(n)` (the host knows what its queue is); otherwise
`copy.quietBadge(n)` ("3 queued"), else `copy.badge(n)`. The slot's accessible
name then carries both counts. On `more`, the quiet badge is the sum of its
entries' `quietBadge`s, and `more.quietBadgeLabel` names it.

The bar's current slot wears a tinted pill behind its icon and a bolder label;
every label is semibold.

The last slot's count is always whole inside the bar. A count hangs over its
icon's right shoulder, and past the last slot there is no neighbour to hang
over, so that slot is never narrower than its icon and count need (about 91px
for "99+"). In a bar short of room the caption under the raised button gives way
first, ending in an ellipsis; the other slots keep 50px or more while the bar
has it. At 320px that holds for FOUR slots and the raised button, the most to
give a bar there: with a fifth and a "99+" on the last, the other four are 42px,
under the 44px of a comfortable target. Where the count already fits, and in a bar whose last slot has none,
every slot is as wide as the others.

## Docking the bar

Dock the bar at the foot of a flex column. `sectionNavBarInset(theme)` (with
`{ compact: true }` for the compact bar) is its full height, the phone's safe area included. Reserve it at the foot of the
content, so nothing the page floats (a toast, a receipt) lands under the bar.

The bar rises above a modal backdrop only while one of its OWN sheets is open,
so a pointer can close the sheet from the button that opened it. The rest of
the time a dialog the page opens sits above it. The sheet is a modal dialog
named by the menu's `title`: while it is open, focus stays inside it, and
Escape or the sheet's own close button is the way out for a keyboard or a
screen reader.

`aria-current="page"` stays on the destination the viewer is on, sheet open or
not. While a sheet is open only the LOOK moves to its slot (`data-lit`), and
the slot reports the sheet through `aria-expanded`.

## RaisedActionButton

The raised round button on its own, for a host that already draws its own bar:
drop it between two tabs in a flex row. Without `open` it is a plain action.
It is never squeezed by that row, so its caption is always whole there.
With `captioned` its label is drawn under it, hidden from assistive tech so
the button is named once. `compact` draws it 40px rather than 52, with no
caption. `disabled` is native; `loading` keeps it focusable
with `aria-busy` and `aria-disabled`, and drops the click.
With `open` it reports `aria-expanded`, takes `closeLabel` as its name, and its
icon turns 45° while open.

## React Native

The native build draws the `bar` with an action as its `primary`. The rail, the
`more` slot, menus and `RaisedActionButton` are the web's alone, and the native
types refuse them. Two things differ for a host:

- A slot acts through `onSelect`. `href` and `linkComponent` are accepted, so
  one call serves both builds, and are not followed.
- `sectionNavBarInset(theme, { compact, bottomInset })` returns a NUMBER of
  design px, where the web returns a CSS length. `bottomInset` is the device's
  bottom safe area. It defaults to the inset at launch, so a host that rotates
  or splits its window passes the live `useSafeAreaInsets().bottom`. The web
  accepts `bottomInset` and ignores it: the browser supplies its own.

The bar itself always reads the live inset. The rest of the differences are in
[NATIVE-NOTES](./NATIVE-NOTES.md).

## Test ids

`<prefix>-dest-<id>`, `<prefix>-primary`, `<prefix>-more`,
`<prefix>-{primary,more}-sheet`, `<prefix>-{primary,more}-sheet-entry-<id>` (bar),
`<prefix>-{primary,more}-entry-<id>` (rail; a `primary` entry exists once its
menu is open), `<prefix>-primary-menu` (the rail's open `primary` menu), and
`<prefix>-back`.
