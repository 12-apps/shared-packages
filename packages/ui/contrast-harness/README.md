# Contrast harness (work in progress, FUT-8226)

Reads every word, icon, border and fill as the browser paints it, on two refs, and prints the pairs that read lower than on the base and under the ratio the theme declares. It was written for FUT-8028 (#1398) and is kept here for FUT-8226, which turns it into a standing check. It is not wired to CI.

## Run

```bash
packages/ui/contrast-harness/run.sh origin/main HEAD /tmp/contrast          # everything, 30 to 60 minutes
SCENES=card-gradient,tip-dark packages/ui/contrast-harness/run.sh origin/main HEAD /tmp/contrast   # only these grounds
```

`CHROMIUM` is the path of a headless shell; unset, Playwright uses its own. `THEMES` picks from `review/themes.ts`: the default six are the stock theme, a green brand and a see-through brand, each at a declared 4.5 and at 7. `git worktree remove` the two `tree-*` folders of the output directory when done.

## What is here

| path | what it does |
|---|---|
| `review/` | the scenes: `cases.tsx`, `r3-cases.tsx`, `r4-cases.tsx`, `mine-shared.tsx` (each component alone and inside a Card), `gr-scenes.tsx`, `new-scenes.tsx`, `gr.web.stories.tsx` (the grounds) |
| `storybook-web/`, `storybook-native/` | two Storybook configs that build only the scenes |
| `read/lib.cjs` | the probe: the ink of a node and the ground painted under it, layers and gradients included |
| `read/matrix.cjs` | every component case, at rest, hovered and pressed |
| `read/tips.cjs` | Buttons in Tooltip and InteractiveTooltip bubbles |
| `read/menubar.cjs` | Buttons and options on a coloured Menubar |
| `read/grounds.cjs` | one set of words and controls on every ground; `SKIP=<log>,<log>` leaves out the scenes those logs show as read, to resume a stopped run |
| `read/calendar-face.cjs <base> <head>` | the Calendar's endpoint day: its fill is on `::before`, which `lib.cjs` does not read |
| `read/compare-grounds.py`, `read/group.py` | compare the refs, group the rows |

## Reading the result

`group.py` prints the component rows in three groups: `a` measuring artefacts, `b` disabled, `c` enabled and lower than the base. Group `a` is a fixed list in `cls()`:

- a lit Switch: the probe reads its thumb, not the track;
- a native Button in progress ignores the pointer, so the probe reads the page behind it;
- the `glass` Badge of the scene lies on its neighbour.

A word drawn on one ref only is listed as one-sided. Known: on refs before #1398 a native `label` Switch draws both ON and OFF; since then it draws only the word that shows.

A colour typed in `className` or `sx` of a Button (`cls-ink`, `sx-ink`) is counted apart: it is not a supported way to colour a Button.

## Grounds

web, 137:

- `adlg-default`, `adlg-destructive`, `adlg-glass`
- `alerts`
- `banners`
- `bar-danger-default`, `bar-danger-gradient`, `bar-info-default`, `bar-info-gradient`, `bar-neutral-default`, `bar-neutral-gradient`, `bar-primary-default`, `bar-primary-gradient`, `bar-secondary-default`, `bar-secondary-gradient`, `bar-success-default`, `bar-success-gradient`, `bar-warning-default`, `bar-warning-gradient`
- `car-cards`, `car-default`, `car-elevated`, `car-glass`, `car-gradient`, `car-minimal`
- `card-default`, `card-elevated`, `card-glass`, `card-gradient`, `card-outlined`
- `cmd-default`, `cmd-elevated`, `cmd-glass`, `cmd-gradient-danger`, `cmd-gradient-info`, `cmd-gradient-neutral`, `cmd-gradient-primary`, `cmd-gradient-secondary`, `cmd-gradient-success`, `cmd-gradient-warning`, `cmd-minimal`
- `code`
- `ctx-dark`, `ctx-default`, `ctx-glass`
- `dlg-bottom-sheet`, `dlg-default`, `dlg-drawer`, `dlg-fullscreen`, `dlg-glass`, `dlg-gradient`, `dlg-side-panel`
- `drop-default`, `drop-glass`, `drop-minimal`
- `drw-glass`, `drw-left`
- `hov-default`, `hov-detailed`, `hov-glass`, `hov-minimal`
- `itip-dark`, `itip-default`, `itip-glass`, `itip-light`
- `lightbox`
- `map-dark`, `map-default`, `map-glass`
- `modal-bottom`, `modal-center`, `modal-glass`, `modal-glassgradient`, `modal-glow`, `modal-gradient`, `modal-pulse`, `modal-top`
- `nav-neutral`, `nav-primary`, `nav-secondary`
- `own-bar-danger-default`, `own-bar-danger-gradient`, `own-bar-info-default`, `own-bar-info-gradient`, `own-bar-neutral-default`, `own-bar-neutral-gradient`, `own-bar-primary-default`, `own-bar-primary-gradient`, `own-bar-secondary-default`, `own-bar-secondary-gradient`, `own-bar-success-default`, `own-bar-success-gradient`, `own-bar-warning-default`, `own-bar-warning-gradient`
- `own-itip-dark`, `own-itip-default`, `own-itip-glass`, `own-itip-light`
- `own-page`
- `own-tip-dark`, `own-tip-default`, `own-tip-glass`, `own-tip-light`
- `page`
- `palette`
- `picker`
- `pop-arrow`, `pop-bare`, `pop-default`, `pop-glass`
- `sheet-default`, `sheet-elevated`, `sheet-glass`, `sheet-gradient-danger`, `sheet-gradient-info`, `sheet-gradient-neutral`, `sheet-gradient-primary`, `sheet-gradient-secondary`, `sheet-gradient-success`, `sheet-gradient-warning`, `sheet-minimal`
- `sonner-default`, `sonner-glass`, `sonner-minimal`
- `stacked`, `stacked-glass`
- `tip-dark`, `tip-default`, `tip-glass`, `tip-light`
- `toasts`
- `tut-highlight`, `tut-modal`, `tut-spotlight`, `tut-tooltip`
- `usable-modal`, `usable-sheet`

native, 51:

- `alerts`
- `banners`
- `car-cards`, `car-default`, `car-elevated`, `car-glass`, `car-gradient`, `car-minimal`
- `card-default`, `card-elevated`, `card-glass`, `card-gradient`, `card-outlined`
- `dlg-bottom-sheet`, `dlg-default`, `dlg-drawer`, `dlg-fullscreen`, `dlg-glass`, `dlg-gradient`, `dlg-side-panel`
- `drop-default`, `drop-glass`, `drop-minimal`
- `drw-glass`, `drw-left`
- `lightbox`
- `map-dark`, `map-default`, `map-glass`
- `modal-bottom`, `modal-center`, `modal-glass`, `modal-glassgradient`, `modal-glow`, `modal-gradient`, `modal-pulse`, `modal-top`
- `page`
- `picker`
- `pop-arrow`, `pop-bare`, `pop-default`, `pop-glass`
- `sonner-default`, `sonner-glass`, `sonner-minimal`
- `stacked`, `stacked-glass`
- `toasts`
- `usable-modal`, `usable-sheet`
