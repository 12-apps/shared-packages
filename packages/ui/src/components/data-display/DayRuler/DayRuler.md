# DayRuler

One day as an **hour ruler per row** — who is on the escala when (blocks), who is really on
shift (a thin bar under them), "agora" (a line across every track) and how many people are on
each hour (a row of counts above the axis) (FUT-3825, Turnos prototype D). The ruler reports
gestures; hours, limits and refusals are the host's.

```
Na escala, por hora   [  ][  ][5][5][5] … [1][1][1][  ][  ]
                      06:00     10:00     …     22:00     02:00
ENTREGAS
Luiz entrega          |··········[↻ 20:39–00:00]···|
atrasado · era 20:39  |                     ┃ agora|
[Iniciar agora]
Anderson Paiva        |  sem escala · desde 08:26  |
[Encerrar turno]      |  ━━━━━━━━━━━━━━━━━━━━━━━━━┃|
```

Times are **hours from the day's midnight**, fractions included: `20.75` is 20:45 and a value past
24 is the next morning (`26` is 02:00).

## Gestures

| gesture | pointer (mouse, pen) | keyboard | reports |
|---|---|---|---|
| create | drag on an empty stretch of a row's track; **a click alone is `createHours`** (4h) | Enter on the focused track: `createHours` from `createStart(rowId)` (default: `now` snapped up, else `from`) | `onCreate(rowId, start, end)` |
| move | drag a block's middle — its length is kept, it stays on the ruler | Alt+← / Alt+→ | `onMove(blockId, start, end)` |
| change the end / start | drag the block's right / left handle — never shorter than 30 min | Shift+← / Shift+→ (end), Shift+Alt+← / Shift+Alt+→ (start) | `onResize(blockId, start, end)` |
| open | click or tap a block | Enter | `onBlockClick(blockId)` |

- Every hour snaps to `snapMinutes` (15) and is kept within `from…to`.
- While a drag runs the block is redrawn live with its hours.
- **Touch never drags and a tap on the track creates nothing** (the phone schedules with the host's
  "+ Agendar ⟨dia⟩"); a tap on a block opens it.
- A release anywhere commits the drag. **Escape**, the window losing focus, or a move with no
  button down abandons it: nothing is reported, the block goes back to its hours (a create's
  preview goes), and only the click that release leaves behind is ignored.
  So does a ruler that turns read-only, starts loading, shows an error, or no longer has the block
  or the row while the drag runs.
- Keyboard moves, resizes and refusals (past the ruler; `labels.notMovable` on a block that is
  not `movable` / `resizable`) are read by a polite live region that stays mounted; the same sentence twice is
  read twice.

## Props

| Prop | Type | Description |
|---|---|---|
| `rows` | `DayRulerRow[]` | `id`, `label`, `meta?`, `metaTone?`, `nameAdornment?` (node beside the name — a "Freela" tag; it moves under the name when there is no room for both), `chips?` (node — one line, a chip that does not fit shrinks and cuts its label), `actions?` (node — "Encerrar turno", "Iniciar agora"; under the name on a computer, beside it when stacked — never a column of their own), `blocks` (`id`, `start`, `end`, `label` (drawn whole or not at all — see Layout), `shortLabel?`, `tone`, `movable?`, `resizable?`, `selected?`, `title?`, `breakSpan?` — `{ start, end }` in ruler hours, a meal break drawn as a hatched gap inside the block: it travels with a moved block and is cut to its ends while one is dragged; a span that falls outside the block, is empty or is reversed (`end <= start`) draws nothing; its words are the host's, in `label` / `title`), `actual?` (`start`, `end`), `actualLabel?`, `group?` (a new value starts a new heading), `onLabelClick?`, `labelAccessible?`. |
| `from` / `to` | `number` (default 6 / 26) | The ruler's span. |
| `now` | `number?` | The "agora" line, when on the ruler. |
| `coverage` | `number[]?` | People per hour, index 0 = `from…from+1`. |
| `coverageLabel` | `string?` | Beside the counts ("Na escala, por hora"). |
| `groupFooter` | `(group) => DayRulerFooterRow[]?` | Lines under a group's rows, on the tracks' columns (FUT-3882), for the group titled `group` (`undefined` for rows with no group). A row is `{ id, label, cells }` — one `{ text, marked?, title? }` per hour from `from`, a `marked` hour drawn in the warning ink (deepened to read at 4.5:1 on the page) inside a `warning.main` outline ("O movimento pede", an hour short of people). A marked hour's `title` is also said as visually hidden text; without one, it reads "20:00 · 2 · " + `labels.footerMarked`. An unmarked hour's default title is "20:00 · 2", or just the hour when it says nothing — or `{ id, label, trend }`, one value (or `null`) per hour drawn as a line in the primary colour, the highest near the top ("Média de pedidos/hora"; the drawing is `aria-hidden` and its figures are said as visually hidden text, "11:00 4 · 12:00 6"). A row `{ id, label, note, marked? }` says a sentence across the track instead ("Pouco histórico: menos de 4 semanas com pedidos na cozinha."); `marked` draws it in the readable warning ink behind a warning bar (a shape, not colour alone) and flags it `data-marked` ("Faltam 2, 20h–22h"). Not drawn in a phone-sized pane, like the coverage row. Called for every group on each render: keep it cheap (derive the rows once, outside, and look them up). A host drawing these usually leaves out `coverage`: the same counts would show twice. |
| `tickHours` | `number` (default 4) | An axis label every this many hours (HH:MM). |
| `snapMinutes` | `number` (default 15) | |
| `createHours` | `number` (default 4) | What a click alone creates. |
| `createStart` | `(rowId) => number` | Where Enter creates. |
| `readOnly` | `boolean?` | Nothing creates, moves or resizes; blocks still open. |
| `onCreate` / `onMove` / `onResize` / `onBlockClick` | see Gestures | Each is offered only when its handler is given. |
| `loading` / `error` / `empty` | `boolean` / node / node | Skeleton rows with `aria-busy`; the host's error; the host's empty sentence. |
| `aria-label` | `string?` | The region's name. |
| `labels` | `Partial<DayRulerLabels>` | `createTrack(row)`, `moved(block, range)`, `resized(block, range)`, `refused`, `loading`, `footerMarked`. Default: the English pack; pt-BR: `DAY_RULER_LABELS['pt-BR']` from `@12-apps/ui/data-display/DayRuler`. |
| `dataTestId` | `string?` (default `day-ruler`) | Parts: `-coverage`, `-axis`, `-footer-${footerRowId}`, `-row-${rowId}`, `-actions-${rowId}` (only on a row with actions), `-track-${rowId}`, `-block-${blockId}`, `-handle-l/-r-${blockId}`, `-break-${blockId}`, `-actual-${rowId}`, `-now`, `-preview`, `-live`, `-loading`. |

Tones are `ScheduleGrid`'s; on the ruler a `plan` block is a dashed outline over a faint ground.

## Layout

- **Computer:** name 220px · track (`minmax(0, 1fr)`), 16px gap; a hairline between rows. A
  row's `actions` sit in the name's column, under the name, meta and chips (8px above them) —
  **never a column of their own** (FUT-3831). A column reserved for the one row with an "Iniciar
  agora" used to leave every other row a blank 236px band; a column per row (or per group) would
  have given those rows a wider track and put their hours out of line with the axis. So every
  track, with actions or without, is the same width and the hours line up down the whole ruler.
  Track 40px tall with a line every hour; blocks 24px at +4px; the actual bar 6px at +31px; the
  now line the track's full height.
- **The now line is drawn UNDER the blocks** (FUT-3831): it shows above and below each bar, where
  it overhangs the track, and never through a block's label — it used to run through a late
  block's "07:30–1|3:00". On a block whose fill is not opaque (the dashed `plan`, the `away` /
  `uncovered` outline) the label takes an opaque ground of its own (the fill flattened over the
  cell's ground), so the line may show through the bar but not through its text.
- **Stacked (a container under 800px: a phone, a tablet in portrait)** — a container query, not a
  media query: name, meta, chips and the actions on top, the track under them at full width, 30px
  tall with a line every `tickHours`; the coverage row (its label above the counts) and the hour
  axis span the same full width. **Under 600px** (a phone-sized pane) there is no coverage row and
  no axis. Every bound is "from that width up". The queries read the ruler's own named container
  (`day-ruler`).
- **A block's text is drawn whole or not at all, at every width** (FUT-3831). By pixels: the
  `label` when it fits the bar; else the `shortLabel` (its start, "20:39"); else **nothing** — the
  bar stays empty rather than showing a cut "20:" or "20:39–00:". 12px is the type's floor, so a
  text is never drawn smaller to squeeze in. Whatever the bar shows, its tooltip (`title`, default
  `label`) and its accessible name still carry the whole `label`.
- **Hit band (stacked):** the 20px bars and the 24px name buttons answer a 40px finger, the look
  unchanged. A bar's invisible band is 40px tall and **at least 40px wide, centred on the bar** —
  a 1-hour turno at 320 is a 16px bar (FUT-3831). Where two bars are closer than that, each band
  stops at the **midpoint of the gap** between them, so neither takes a tap meant for the other;
  bars that touch or overlap give each other nothing past their own edges, and no band reaches
  past the track's ends. A press in the band is a press on the block: a tap opens it, a mouse drag
  moves it (a drag-create starts only on track the bands leave free). The end handles sit above
  the band, so a press on a bar's end still resizes it; on a bar too thin for both, each takes a third, so the
  middle still opens and moves it.

The native build has the same props and one of its own, `touchDrag` (`false`, `'wide'` or `'always'`),
which lets a long press drag; its `labels` also name the screen reader's actions. See `NATIVE-NOTES.md`.

## Accessibility

Rows are a `list` per group. Blocks are native buttons with `aria-keyshortcuts`; the `selected`
block is `aria-current="true"`. A block that shows less than its `label` (its start, or nothing)
is named by the whole `label` (`aria-label`). An interactive
track is a focusable `group` named `labels.createTrack(row)`; Enter or Space creates.

## Related

`ScheduleGrid` (the week), `SequenceResolver` (the problems a late block opens).
