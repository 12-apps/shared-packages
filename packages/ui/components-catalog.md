# UI Components Catalog

> **IMPORTANT FOR AI AGENTS**: Before creating a new component, **ALWAYS check this catalog first** to identify existing components that can be reused or extended. This prevents duplication and maintains consistency.

This document provides a comprehensive inventory of all available UI components in the `@app-services-monitoring/ui` package. Components are organized by functional category.

**Documentation Structure**: Each component includes detailed documentation in `{Location}/{ComponentName}.md` files. For example, the Alert component's documentation is at `packages/ui/src/components/data-display/Alert/Alert.md`.

> **React Native**: a component marked **Native: yes** below renders on React Native from the SAME import path. The rules are in [NATIVE.md](./NATIVE.md), and `pnpm native:ledger` prints the list.

## Table of Contents

- [Data Display Components](#data-display-components)
- [Feedback Components](#feedback-components)
- [Form Components](#form-components)
- [Layout Components](#layout-components)
- [Media Components](#media-components)
- [Navigation Components](#navigation-components)
- [Typography Components](#typography-components)
- [Utility Components](#utility-components)
- [Usage Guidelines](#usage-guidelines)

---

## Data Display Components

Components for displaying data, visualizations, and information to users.

### Alert
**Purpose**: Display important messages and notifications
**Use Cases**: Success messages, error alerts, warnings, informational notices
**Features**: Multiple variants (info, success, warning, danger, glass, gradient), closable, icons, animations, `dense` (12px above and below, the glyph one line tall)
**Location**: `src/components/data-display/Alert`
**Docs**: `src/components/data-display/Alert/Alert.md`

### AlertDialog
**Purpose**: Display critical alerts requiring user acknowledgment
**Use Cases**: Confirmation dialogs, critical warnings, blocking notifications
**Features**: Modal dialog, customizable actions, accessibility support; a container query (never a media query) lays it out for a dialog given under 480px: the icon above the title, and a pair of buttons growing so stacked it spans the row (a lone button keeps its width), primary on top and Cancel at the bottom (Cancel first in the tab order). `ConfirmAction`'s popup is this dialog; ported to React Native
**Location**: `src/components/data-display/AlertDialog`
**Docs**: `src/components/data-display/AlertDialog/AlertDialog.md`

### Avatar
**Purpose**: Display user profile pictures or initials
**Use Cases**: User profiles, comment sections, team member lists
**Features**: Multiple sizes, fallback to initials, image loading, status indicators; `fill` paints an exact background, for a store's own colour, under initials held at 4.5:1, on web and native
**Location**: `src/components/data-display/Avatar`
**Docs**: `src/components/data-display/Avatar/Avatar.md`

### Badge
**Purpose**: Display small count or status indicators
**Use Cases**: Notification counts, status badges, labels
**Features**: Multiple variants, positioning options, customizable colors
**Location**: `src/components/data-display/Badge`
**Docs**: `src/components/data-display/Badge/Badge.md`

### Banner
**Purpose**: Display prominent messages across the top or bottom of the page
**Use Cases**: Important announcements, system-wide alerts, promotional messages
**Features**: Dismissible, sticky positioning, action buttons; below 600px the sentence, then the actions, then the X; every control at least 40px; labels drawn as written
**Native**: yes
**Location**: `src/components/data-display/Banner`
**Docs**: `src/components/data-display/Banner/Banner.md`

### Carousel
**Purpose**: Display multiple items in a slideshow format
**Use Cases**: Image galleries, featured content, product showcases
**Features**: Auto-play, navigation controls, indicators, responsive, touch swipe, Left/Right keys, "n of m" counter, start index, tap reports the item
**Native**: yes
**Location**: `src/components/data-display/Carousel`
**Docs**: `src/components/data-display/Carousel/Carousel.md`

### Chart
**Purpose**: Visualize data with various chart types
**Use Cases**: Analytics dashboards, data visualization, reports
**Features**: Line, bar, pie, area charts using Recharts, responsive, tooltips
**Location**: `src/components/data-display/Chart`
**Docs**: `src/components/data-display/Chart/Chart.md`

### Chip
**Purpose**: Display compact elements representing attributes, tags, or selections
**Use Cases**: Tags, filters, selected items, categories
**Features**: Deletable, clickable, icons, multiple variants, `weight="bold"`/`"extrabold"` label, `labelSize` in px, `inline` (a pill set in a running line of text: 10px gap, raised 4px, an outlined one ringed 2px in the label's ink, a status inside a sentence), `dashed` outlined border (the colour's `main`, `neutral` in `text.secondary`, 3:1), `tapFloor` (an acting chip 40px tall below `sm`), `wrapLabel` (a label that does not fit takes more lines and the pill grows) (web AND React Native); a clickable chip's keyboard focus is a two-tone ring, 3:1 on any ground (web)
**Location**: `src/components/data-display/Chip`
**Docs**: `src/components/data-display/Chip/Chip.md`

### CardKit
**Purpose**: The furniture an admin list's cards and row menus sit in — everything above `BaseCard` that is the same shape for every entity
**Use Cases**: Kind cards and their kebab menus, expanded list-card bodies, confirm-before-deleting from a row or a selection
**Features**: `CardKebab` (accessible name required, never defaulted; `tapSize` draws the trigger as a square of that many px, e.g. 40, on web and native: it is `Button`'s own `tapSize`, and the glyph stays the `sm` size's 14px, as on the plain kebab), `rowActionsToMenuItems` so one `RowAction[]` drives the grid and the card alike, `CardActionsProvider` (tenant + refresh + one shared error snackbar, and it throws outside its provider), the body parts `DetailColumns`/`Fact`/`Ledger`/`BodyHeading`/`TagList`, and the two confirm hooks — `useRowConfirm` for a grid selection, `useRemoveConfirm` for a self-contained menu
**Types**: `KindCardProps`, `KindListCardProps`, `RowConfirmCopy`, `CardWriteResult`, `CardFactProps`, `CardLedgerLine`
**Location**: `src/components/data-display/CardKit`
**Docs**: `src/components/data-display/CardKit/CardKit.md`

### DataGrid
**Purpose**: Advanced data table with sorting, filtering, pagination, and editing
**Use Cases**: Complex data tables, admin panels, data management interfaces
**Features**: Row selection, inline editing, virtual scrolling, server/client modes, column resizing, one pinned row shown first and marked with a primary accent bar and faint fill (`pinnedRowId` + `pinnedRowLabel`, also on `DataViewsTableBase`/`DataViewsGrid` for every layout), `hideSearch` (on both too) draws no search box for a screen that owns the search and drives the grid's through `syncState`, a column's `minChars` keeps room for that many characters at the reader's text size on native only (the web's table widens a column to its longest word by itself and ignores it)
**Types**: `GridSelectionMode`, `GridColumn`, `GridSort`, `GridFilter`
**Location**: `src/components/data-display/DataGrid`
**Docs**: `src/components/data-display/DataGrid/DataGrid.md`

### DataViews
**Purpose**: The admin list machinery — filter bar, saved views, sort, column visibility, selection and bulk actions over the Tabela / Grade / Lista / Quadro layouts
**Use Cases**: Every admin list a user filters, sorts and saves views of
**Features**: `DataViewsTableBase` with injected saved-view persistence and router; a saved view's state has a closed STORED shape (FUT-4867) — `toDataViewStateWire` / `fromDataViewStateWire` turn the `pills` / `ranges` maps into keyed lists `{ field, … }[]`, `readStoredViewState` and `toSavedViewSummary` read legacy and wire rows alike, and `dataViewStateWireSchema` (the `/wire` entry, needs `zod`) validates it with no open place. The component still emits the in-memory shape; a host opts in at its persistence seam
**Types**: `DataViewState`, `DataViewStateWire`, `DataViewPillWire`, `DataViewRangeWire`, `SavedViewSummary`, `DataViewPersistence`
**Location**: `src/components/data-display/DataViews`
**Docs**: `src/components/data-display/DataViews/SAVED-VIEWS-WIRE.md`, `src/components/data-display/DataViews/RESPONSIVE-BEHAVIOUR.md`

### DescriptionItem
**Purpose**: Display label-value pairs for read-only information
**Use Cases**: Metadata display, property lists, detail views, incident information, profile data
**Features**: Uppercase labels, automatic text formatting, custom React node support, responsive layouts
**Location**: `src/components/data-display/DescriptionItem`
**Docs**: `src/components/data-display/DescriptionItem/DescriptionItem.md`

### AsyncStateContainer
**Purpose**: Composition wrapper for handling async data states consistently
**Use Cases**: Loading/error/empty state management, data fetching UI, API response handling
**Features**: Priority-based rendering (loading > error > empty > children), composition pattern, render props, ARIA attributes
**Related**: LoadingState, ErrorState, EmptyState
**Location**: `src/components/data-display/AsyncStateContainer`
**Docs**: `src/components/data-display/AsyncStateContainer/AsyncStateContainer.md`

### EmptyState
**Purpose**: Display when no data or content is available
**Use Cases**: Empty lists, no search results, placeholder states
**Features**: Customizable illustration, title, description, action buttons, onCreate callback, onRefresh callback, help links
**Location**: `src/components/data-display/EmptyState`
**Docs**: `src/components/data-display/EmptyState/EmptyState.md`

### Drawing
**Purpose**: An SVG document drawn from its text, the same on the web and on a device
**Use Cases**: Floor plans, label layouts, diagrams or signatures a host holds as an SVG string
**Features**: `svg` text, `width`/`height` box (the `viewBox` scales), decorative by default, `label` names it; web `<img>` data URI (no script, no injected DOM); broken text leaves the box empty
**Native**: yes
**Location**: `src/components/data-display/Drawing`
**Docs**: `src/components/data-display/Drawing/Drawing.md`

### QRCode
**Purpose**: A QR code a phone scans, drawn the same on the web and on a device
**Use Cases**: Pay links, PIX, pairing a device, a station's ticket; any screen that shows a code instead of importing a QR library
**Features**: `value` (UTF-8), `size` (a number or a fixed `px(N)`), error-correction `level`, `quietZone`, `title` as the accessible name; always black on white; one crisp SVG path; `qrMatrix` exported
**Native**: yes
**Location**: `src/components/data-display/QRCode`
**Docs**: `src/components/data-display/QRCode/QRCode.md`

### SectionOnboarding
**Purpose**: Render a configurable page section three ways by lifecycle so first-time users get a friendly hero + CTA instead of a wall of empty fields
**Use Cases**: Settings/integration sections (payments, AI, location), any "set up once then manage" surface
**Features**: `unconfigured` hero / `in-progress` steps + form / `configured` compact summary with reveal toggle, composes EmptyState + Stepper, server-derivable status, aria-expanded toggle
**Native**: yes
**Location**: `src/components/data-display/SectionOnboarding`
**Docs**: `src/components/data-display/SectionOnboarding/SectionOnboarding.md`

### ErrorState
**Purpose**: Display error messages with optional retry functionality
**Use Cases**: API errors, network failures, validation errors, permission denied
**Features**: Error/warning severity levels, retry button, custom icons (`iconFrame="none"` draws them bare, full opacity), accessible alert role
**Location**: `src/components/data-display/ErrorState`
**Docs**: `src/components/data-display/ErrorState/ErrorState.md`

### LoadingState
**Purpose**: Display loading indicators while content is being fetched
**Use Cases**: Data loading, page transitions, async operations, content placeholders
**Features**: Spinner/skeleton variants, multiple sizes (sm/md/lg), optional message, customizable skeleton rows, ARIA-busy status
**Location**: `src/components/data-display/LoadingState`
**Docs**: `src/components/data-display/LoadingState/LoadingState.md`

### HeatMap
**Purpose**: Show a grid of figures judged against one target, e.g. cost / sales by weekday × hour
**Use Cases**: Where in the week a ratio runs over its target; any two-axis grid of one figure with a threshold. Not a chart of trends (use `Chart`), and not a table of many measures (use `Table`)
**Features**: A real `<table>` (caption, column and row headers) so every cell is named, e.g. "54% acima da meta"; diverging tints from roles (`warning` above, `info` at or under, disabled surface for "—"), bold above, never colour alone; `table-layout: fixed`, so it never scrolls sideways; transposed below `md` (`transpose="auto"`); legend; no default copy, the host formats the numbers; pure `heatMapTone` / `heatMapGrid`
**Location**: `src/components/data-display/HeatMap`
**Docs**: `src/components/data-display/HeatMap/HeatMap.md`

### ShareBar
**Purpose**: Show how one whole splits into parts, e.g. sales by payment method
**Use Cases**: A split across up to ~6 parts (payment methods, channels, categories). Not a trend (use `Chart`), not many measures per part (use `Table`)
**Features**: One horizontal 100% bar with each part's percent inside its segment only where it fits (never clipped); the same parts as an accessible list (`aria-label`ed `<ul>`, bar `aria-hidden`) with swatch, name, whole percent and optional host-formatted figure; whole percents add to exactly 100 (largest remainder); role fills, never `primary`/`error` by default; pure `shareBarParts`
**Location**: `src/components/data-display/ShareBar`
**Docs**: `src/components/data-display/ShareBar/ShareBar.md`

### HoverCard
**Purpose**: Display content on hover
**Use Cases**: User previews, additional information, contextual help
**Features**: Positioning options, delay configuration, animations
**Native**: yes
**Location**: `src/components/data-display/HoverCard`
**Docs**: `src/components/data-display/HoverCard/HoverCard.md`

### InteractiveTooltip
**Purpose**: Display contextual information with click-to-pin functionality
**Use Cases**: Data visualizations (heatmaps, charts), complex information display, interactive tables, status indicators
**Features**: Click-to-pin, dual content modes (hover/pinned), outside click detection, multiple variants (default, dark, light, glass), size options, glow/pulse effects, callbacks
**Native**: yes
**Location**: `src/components/data-display/InteractiveTooltip`
**Docs**: `src/components/data-display/InteractiveTooltip/InteractiveTooltip.md`

### Image
**Purpose**: A picture drawn the same on the web and on a device; the portable replacement for `<img>`
**Use Cases**: Product photos, logos, avatars-as-pictures in any screen that also runs on native
**Features**: `src`, `alt` (`""` is decorative), `width`/`height`/`aspectRatio`, `maxWidth`/`maxHeight` (scaled down to fit, never enlarged), `loading` (lazy, eager), `inline`, `fit` (cover, contain, fill, none), `radius` steps; web `<img loading="lazy">`, native `Image` with `resizeMode`
**Native**: yes
**Location**: `src/components/data-display/Image`
**Docs**: `src/components/data-display/Image/Image.md`

### LazyImage
**Purpose**: High-performance image loading with lazy loading and progressive enhancement
**Use Cases**: Image galleries, content images, product photos, user avatars, hero images
**Features**: Lazy loading with Intersection Observer, multiple loading states (skeleton/spinner/placeholder), error fallback with retry, placeholder images, fade-in animations, object-fit control, performance optimizations
**Native**: yes
**Location**: `src/components/data-display/LazyImage`
**Docs**: `src/components/data-display/LazyImage/LazyImage.md`

### Lightbox
**Purpose**: Display images in full-screen overlay
**Use Cases**: Image galleries, photo viewers, media previews
**Features**: Zoom, navigation, thumbnails, keyboard shortcuts
**Native**: yes. No pinch zoom, and a video is named but not played; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/data-display/Lightbox`
**Docs**: `src/components/data-display/Lightbox/Lightbox.md`

### FactList
**Purpose**: Read-only label–value pairs that stack under each other when the list is narrow
**Use Cases**: A device's or an order's facts in a detail card (state, model, last activity)
**Features**: Labels one column as wide as the widest, values a second, each pair centred on its row; below `stackBelow` px of its own width (container query) every value sits under its label; a string value is body text, any node is drawn as it is; a `<dl>` on the web
**Native**: yes
**Location**: `src/components/data-display/FactList`
**Docs**: `src/components/data-display/FactList/FactList.md`

### FleetMap
**Purpose**: Show where a set of tracked units is right now — a map beside the roster that reads it
**Use Cases**: Delivery fleets, field-service boards, any "where is everybody" panel over named people
**Features**: Three freshness states from two caller-set thresholds, controlled selection shared by the map and the list, roster ordered freshest first, listbox keyboard navigation, empty and loading states, every word and both formatters injected
**Location**: `src/components/data-display/FleetMap`
**Docs**: `src/components/data-display/FleetMap/FleetMap.md`

### MapPreview
**Purpose**: Display interactive Google Maps
**Use Cases**: Location displays, store locators, geographic data visualization
**Features**: Markers, custom styling, interactive controls, zoom levels
**Location**: `src/components/data-display/MapPreview`
**Docs**: `src/components/data-display/MapPreview/MapPreview.md`

### RegionMap
**Purpose**: Show named areas (polygons with holes) around a point, and let a tap toggle each one in or out
**Use Cases**: Bairros a store does not deliver to, delivery or sales zones, sectors switched on and off, a read-only in/out picture
**Features**: Inline SVG with no tile server, hatched AND named excluded areas (never only colour, never red), dashed circles, highlighted area, several highlighted areas at once, a touch hit test that takes the smallest area within a few pixels (slivers reachable), memoised geometry so a toggle is cheap, a `reach` (radius or bounds) the view also fits and a tap-transparent `overlay` slot inside the SVG with the map's view and projection (`regionMapView` for HTML laid over it), accessible list of toggle buttons with state in words (shown, collapsed behind a count, or none; outside areas drawn faded but unlisted; sortable by name), Google polyline decoder, every word injected
**Location**: `src/components/data-display/RegionMap`
**Docs**: `src/components/data-display/RegionMap/RegionMap.md`

### Popover
**Purpose**: Display floating content anchored to an element
**Use Cases**: Context menus, tooltips with complex content, dropdown panels
**Features**: Positioning, neutral `paperStyle`, `bare` look for content that draws its own box, `raised` look for a panel that floats over a page of the same paper, `flip` and `fit` to open towards the larger half of the window and scroll in the room there, opt-in `nonModal` notice that takes no click (web/native)
**Location**: `src/components/data-display/Popover`
**Docs**: `src/components/data-display/Popover/Popover.md`

### Progress
**Purpose**: Display progress indicators
**Use Cases**: Loading states, task completion, upload progress
**Features**: Linear/circular variants, determinate/indeterminate, labels, custom circular center content (web/native), optional circular track and round line cap (web/native), `fillMs` (the linear bar fills by itself over that many ms, the time left before something happens; `paused` holds it, `track` colours its track; web/native)
**Location**: `src/components/data-display/Progress`
**Docs**: `src/components/data-display/Progress/Progress.md`

### Sheet
**Purpose**: Display content in a slide-out panel
**Use Cases**: Side panels, filters, details view, forms
**Features**: Multiple positions (left, right, top, bottom), overlay, animations; native: bottom and right, `md`/`lg`/`xl`, pinned header and footer around one scroller, no gestures
**Native**: yes
**Location**: `src/components/data-display/Sheet`
**Docs**: `src/components/data-display/Sheet/Sheet.md`

### StatCard
**Purpose**: Display one KPI figure with its period-over-period change
**Use Cases**: Dashboard KPI rows, summary bands above a table, report headers
**Features**: Pre-formatted label/value, optional delta with independent arrow direction and semantic tone (so rising cost reads negative), optional icon + hint, loading skeletons, `role="group"` with a localizable screen-reader sentence
**Location**: `src/components/data-display/StatCard`
**Docs**: `src/components/data-display/StatCard/StatCard.md`

### StatusMark
**Purpose**: The round mark beside an item that says its state at a glance — done, missing, optional — or a dot in a state chip
**Use Cases**: Checklists of prerequisites, setup steps, a state chip's leading dot
**Features**: `tone` (`success`/`warning`/`error`/`info` on the soft-signal ground, `neutral`, `inherit` for a chip's ink), one-character `glyph` or a solid dot, `label` makes it an image of that name (else decoration), `size` in px
**Native**: yes
**Location**: `src/components/data-display/StatusMark`
**Docs**: `src/components/data-display/StatusMark/StatusMark.md`

### CornerSeal
**Purpose**: A drawing pinned over the corner of what it marks, tilted and softly shadowed, that pops in when it arrives live and fades or hops off when it goes
**Use Cases**: A table card's "called" or "ready" seal, a kitchen ticket's seal, any mark hung over a card's corner
**Features**: `top`/`left` offsets in design px or a fixed `px(N)`, `narrow` (a closer `left` under a container width), `origin` of the tilt, `phase` (`shown`/`leaving`/`exiting`), `entrance` with optional `popIn`, `leaveMs`, `decorative`, `kind`; emits `data-seal`, `data-seal-phase`, `data-seal-motion`; honours reduced motion; takes no clicks and no room
**Native**: yes
**Location**: `src/components/data-display/CornerSeal`
**Docs**: `src/components/data-display/CornerSeal/CornerSeal.md`

### Stepper
**Purpose**: Display progress through multi-step processes
**Use Cases**: Wizards, checkout flows, onboarding processes
**Features**: Linear/non-linear, customizable steps, icons, validation, `dense` (a horizontal row in a card or a side panel: 11px labels, no column floor, short connectors)
**Native**: yes
**Location**: `src/components/data-display/Stepper`
**Docs**: `src/components/data-display/Stepper/Stepper.md`

### StepCardList
**Purpose**: Every step of a form on screen at once, as a stack of cards: answered steps collapse into one button that reopens them, the current step draws its face, the rest wait dashed
**Use Cases**: A long form split in steps where the visitor must see how many steps there are and how many are left (a "new X" dialog, a discount or ingredient form), not a wizard that hides the other steps. `Stepper` cannot carry this: it is a progress strip of labels with no per-step face, no answer summary and no reopen control
**Features**: `<ol>` of cards in four states (`done`, `current`, `todo`, `error` = done with an invalid answer); a done card is one `type="button"` holding caption, bold answer, muted line and the caller's change word; the current item has `aria-current="step"` and its heading takes focus when the step arrives; the arrival scrolls just far enough to read the card whole (`reveal` insets for sticky bars, `prefers-reduced-motion` honoured, from `utils/reveal-block`); no default copy; theme tokens only; container queries
**Native**: yes
**Location**: `src/components/data-display/StepCardList`
**Docs**: `src/components/data-display/StepCardList/StepCardList.md`

### Table
**Purpose**: Display tabular data
**Use Cases**: Simple data tables, lists with columns, comparison tables
**Features**: Sorting, row selection, responsive, customizable cells, virtual rows; a comparison: row headers (`rowHeader`), rows in titled groups (`sections`), a shaded column (`shaded`), a header node (`header`), words for a mark (`cellLabel`), and `variant="plain"` for a table inside a frame
**Native**: yes
**Location**: `src/components/data-display/Table`
**Docs**: `src/components/data-display/Table/Table.md`

### ScheduleGrid
**Purpose**: A week grid of people (or resources) × days with blocks that have a start and an end
**Use Cases**: Staff schedules (turnos), rosters, resource booking by day
**Features**: Click an empty cell to create, drag across a row to create on each day, drag a block's edge grip to copy it along the row, drag its middle to move it, click to open; blocked (hatched) days refuse drops; closed (gone) days offer no "+", refuse a create or a drop, draw no fill and carry a screen-reader-only label; past day headers in the secondary ink; a block's break drawn as a hatched gap; a name adornment and a chips slot per row; a host's node under each day label in the pinned header (`adornment`) and above the names (`corner`); five tones that each carry their note text; sticky header row; while the days scroll sideways, `scrollToDay` opens them on a given day (today) at once and group titles stay pinned with the names; keyboard twins (Shift+←/→ copy, Alt+←/→ move, arrows move focus) with a live region; touch never drags; read-only, loading, error, empty; container queries
**Location**: `src/components/data-display/ScheduleGrid`
**Docs**: `src/components/data-display/ScheduleGrid/ScheduleGrid.md`

### DayRuler
**Purpose**: One day as an hour ruler per row — scheduled blocks, the real shift under them, a now line and people per hour
**Use Cases**: A schedule's day view, on-shift vs scheduled, a phone's day list of who works when
**Features**: Drag on a track to create (a click alone is 4h), drag a block to move it, drag its ends to resize, 15-minute snapping, coverage counts, per-group footer lines (counts with marked hours, or a trend line), HH:MM axis past midnight, a block's break as a hatched gap, row name-adornment, chips and actions slots (actions under the name, no reserved column, so every track keeps the same width and the hours stay aligned); keyboard twins with a live region; stacks in a narrow container; a block's text drawn whole, as its start, or not at all (never cut), its accessible name always the whole label; on a narrow ruler a 40px-tall hit band at least 40px wide round each bar, split at the midpoint with a neighbour; the now line drawn under the blocks, never through a label; touch never drags; read-only, loading, error, empty
**Location**: `src/components/data-display/DayRuler`
**Docs**: `src/components/data-display/DayRuler/DayRuler.md`

### Timeline
**Purpose**: Display chronological events
**Use Cases**: Activity feeds, event history, project milestones
**Features**: Vertical/horizontal layouts, icons, custom content, animations
**Location**: `src/components/data-display/Timeline`
**Docs**: `src/components/data-display/Timeline/Timeline.md`

### TimingDiagram
**Purpose**: Display timing sequences and technical diagrams
**Use Cases**: System diagrams, sequence visualization, technical documentation
**Features**: Customizable sequences, timing annotations, visual clarity
**Location**: `src/components/data-display/TimingDiagram`
**Docs**: `src/components/data-display/TimingDiagram/TimingDiagram.md`

### Tooltip
**Purpose**: Display brief information on hover or focus
**Use Cases**: Help text, icon explanations, abbreviated content
**Features**: Multiple positions, delay configuration, arrow indicator, `describeChild` (web: the title describes a child that has words of its own, instead of naming it; no effect on native)
**Location**: `src/components/data-display/Tooltip`
**Docs**: `src/components/data-display/Tooltip/Tooltip.md`

---

## Feedback Components

Components for providing feedback to users about system state and actions.

### ConfirmAction
**Purpose**: The one confirmation popup for destructive actions — nothing runs until the operator confirms
**Use Cases**: Delete, cancel, end-of-shift and other acts with no or a costly undo; a guarded button (`withConfirmation`, `createConfirmButton`), a render-prop trigger, or the headless `useConfirmAction` + `ConfirmActionDialog`
**Features**: One write per confirmation, the failure shown in the open popup, focus on Cancel when destructive, the entity named, optional type-to-confirm; drawn by `AlertDialog`, so a narrow popup (a phone) puts its icon above the title and stacks its buttons across the row, the verb on top and Cancel at the bottom; ported to React Native (`ConfirmAction`, `useConfirmAction`, `ConfirmActionDialog` over the native `Dialog`)
**Location**: `src/components/feedback/ConfirmAction`
**Docs**: `src/components/feedback/ConfirmAction/ConfirmAction.md`

### InlineConfirm
**Purpose**: The confirmation of an irreversible act drawn IN PLACE, inside the list row it acts on — `ConfirmAction`'s contract without the popup
**Use Cases**: Removing a row from a list the reader must keep in view while deciding (a queue, a set of rows), where a dialog would cover it
**Features**: The act as a question, what happens, what cannot be undone set apart, the verb as the one red button and a cancel; nothing runs until the verb, one write per confirmation, a failure kept open with its sentence, focus on the cancel when it opens and handed back on cancel, Escape backs out; the verb leads at the start edge and, narrow, whole buttons stack with the verb on top (cancel first in the tab order); renders in the tree, never a portal; every word is the host's; ported to React Native (same subpath; the narrow stack reads its own width from `onLayout`)
**Location**: `src/components/feedback/InlineConfirm`
**Docs**: `src/components/feedback/InlineConfirm/InlineConfirm.md`

### Dialog
**Purpose**: Display modal dialogs
**Use Cases**: Confirmations, forms, detailed information, alerts
**Features**: Backdrop, animations, customizable size, accessibility, bottom-sheet variant, flush with the edges below 600px and an inset card from it (web/native), `side-panel` variant that picks its shape by width on web and native alike (ADR 0369: right panel 400px at `xs` from 900px, edge-to-edge bottom sheet with a grip below), `placement={placeByWidth()}` from `@12-apps/ui/dialog-placement` (screen under 390px, sheet at the foot to 899px, end panel from 900px, on the page ground, with a top offset), whose `columns` sets a media and a content column from 900px (the footer under the media, named by `DIALOG_COLUMN`) and whose `footerHidden` folds the footer below 900px
**Location**: `src/components/feedback/Dialog`
**Docs**: `src/components/feedback/Dialog/Dialog.md`

### Modal
**Purpose**: Display modal overlays
**Use Cases**: Pop-ups, lightboxes, focused interactions
**Features**: Backdrop, close on overlay click, escape key support
**Location**: `src/components/feedback/Modal`
**Docs**: `src/components/feedback/Modal/Modal.md`

### NotificationStatusNotice
**Purpose**: Tell a reader whether this browser will notify them, and offer the one thing they can do about it
**Use Cases**: A "we will call you" surface (a queue, an order, a delivery) that depends on web push; an account's notification settings
**Features**: Four statuses — `enabled`, `disabled` (an action that asks for permission), `blocked` ("turn back on" disclosure over the browser-specific steps), `unavailable` (no action); polite live region; `detectNotificationBrowser` + `notificationUnblockSteps` pick the steps from the pt-BR/en-US `NotificationUnblockCopy` packs; every other sentence is the host's
**Location**: `src/components/feedback/NotificationStatusNotice`
**Docs**: `src/components/feedback/NotificationStatusNotice/NotificationStatusNotice.md`

### SequenceResolver
**Purpose**: Resolve a queue of problems one at a time, in one dialog whose body is replaced step by step
**Use Cases**: A screen's "N problems to solve" (stock limits, purchases, restock, unexplained write-offs), a product's subproducts to restock — any data-sized list of decisions taken in order, where Back must undo the previous answer (not `StackedModal`: no layers; not `Stepper`: the queue is data-sized and shrinks)
**Features**: Centred `Dialog` from 600px, flush `bottom-sheet` variant below (95% max height, scrolls inside, decorative handle, 44px+ targets); header with Back (awaits the host's `onBack` inverse over a resolved step), the host's step label and close; `Progress` bar; optional intro listing kinds with counts + "all in sequence"; host-rendered step with `primary` / `secondary` (skip by default) / one `tertiary`; end screen from the run's summary, or none (`done: null`: the queue's end calls `onClose(summary)`, for a host that closes straight to its toast); `resolve(promise)` keeps the step busy until the write returns, a rejection shows its message; a live queue that shrinks mid-run never runs past the end; focus to the title on every advance, and to an action whose `autoFocus` turns on (a host's way out after a refused answer: Enter takes it), Esc closes; "Ver todos (N)" inside the run (`overview`: the kinds with counts, a pick that jumps to the kind's first unanswered problem, continue back to the step left), `initialKey`, `api.jumpTo`, per-step `canGoBack`; all copy from the caller
**Types**: `SequenceResolverProps`, `SequenceItem`, `SequenceStep`, `SequenceStepApi`, `SequenceIntro`, `SequenceOverview`, `SequenceOverviewCategory`, `SequenceDone`, `SequenceSummary`, `SequenceResolverLabels`
**Native**: yes
**Location**: `src/components/feedback/SequenceResolver`
**Docs**: `src/components/feedback/SequenceResolver/SequenceResolver.md`

### Sonner
**Purpose**: Display toast notifications with Sonner library
**Use Cases**: Success messages, error notifications, quick feedback
**Features**: Multiple variants, auto-dismiss, actions, stacking
**Native**: yes
**Location**: `src/components/feedback/Sonner`
**Docs**: `src/components/feedback/Sonner/Sonner.md`

### StackedModal
**Purpose**: Display multiple modals in a stack
**Use Cases**: Multi-step wizards, nested dialogs, complex workflows
**Features**: Stack management, navigation between modals, backdrop control; `fillTitle` (the title takes the whole bar up to the header actions), `panelWidth` (an exact width, or `{ fullFrom: { widthPx, heightPx } }`: the whole screen only from that width AND height); native: each panel a `Modal` in the native Dialog's drawer look from 600px of window and full screen below, same stack, Back, close and test ids
**Native**: yes
**Location**: `src/components/feedback/StackedModal`
**Docs**: `src/components/feedback/StackedModal/StackedModal.md`

### UsableModal
**Purpose**: One modal that is a `StackedModal` on a computer and a bottom `Sheet` on a phone
**Use Cases**: A form, wizard or task opened over a screen on every device — instead of switching between `StackedModal` and a sheet by hand
**Features**: Bottom `Sheet` below the theme's `sm`, `StackedModal` from `sm` up (`layout` fixes one); each surface its own lazily imported chunk, so a phone never loads `StackedModal` and a computer never loads `Sheet`, and a closed modal loads nothing; one API (title, scrolling body, pinned `footer` on both surfaces, close/back labels); joins a host's `ModalStackProvider` or brings a stack of one; `<id>-footer` on both surfaces; native: the side-panel bottom sheet below 600px of window, the native `StackedModal` from 600px, both bundled
**Native**: yes
**Location**: `src/components/feedback/UsableModal`
**Docs**: `src/components/feedback/UsableModal/UsableModal.md`

### Toast
**Purpose**: Display brief notifications
**Use Cases**: Action confirmations, alerts, temporary messages
**Features**: Auto-dismiss, positioning, variants, actions
**Native**: yes
**Location**: `src/components/feedback/Toast`
**Docs**: `src/components/feedback/Toast/Toast.md`

### ToastLayer
**Purpose**: The pieces a toast queue is drawn with: a layer over the page that lets clicks through, the inverse card and its frame. It has no queue, timer or words of its own
**Use Cases**: A toast host built on a queue (`@12-apps/notifications/toast/react`), a card body of your own on the toasts' surface, an undo line above a bottom bar. For a ready toast use `Toast` or `Sonner`
**Features**: `ToastLayer` (top column or bottom lane, `offset` over a bottom bar, safe area), `ToastSlot`/`ToastSlotContent` (others draw into the column), `ToastLane`, `ToastFrame` (role, live region, pauses), `ToastCard` (severity glyph or spinner, lead, actions, close), `ToastNote`, `ToastSurface` (`alignSelf` places it across the column), `InverseTheme`, `signalOnInverse`
**Native**: yes. `offset` is a number of dp; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/feedback/ToastLayer`
**Docs**: `src/components/feedback/ToastLayer/ToastLayer.md`

### TutorialOverlay
**Purpose**: Display guided tours and onboarding experiences
**Use Cases**: Feature introduction, user onboarding, interactive tutorials
**Features**: Step-by-step guidance, highlighting, skip options
**Native**: yes. A step names its target by a `TutorialTarget` key or a ref, not a CSS selector; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/feedback/TutorialOverlay`
**Docs**: `src/components/feedback/TutorialOverlay/TutorialOverlay.md`

### UploadProgress
**Purpose**: Where a photo is while it goes up — the stage, a bar and the time left, at the photo itself
**Use Cases**: Any image upload (a product photo, a logo, a variation thumbnail); pair with `@12-apps/storage/react`'s `useUpload().progress`
**Features**: Three stages in order — `preparing` (step "1 of 3", its time or the total until the bytes are up), `sending` (percentage, time left once measured), `saving` (spinner and the word, no number), and the spinner for any stage with no estimate; a determinate bar (composes `data-display/Progress`); the live region stays mounted, empty, while idle; seconds rounded up and never jumping up by more than one between renders (`useUploadTimeLeft` for a caller's own slot); `compact` size (bar alone, for a 44 px thumbnail); the stage word is the only text in a polite `role="status"`, so stage changes are announced and percents are not; structural `progress` type (no import from storage); required `copy` (no shipped words)
**Types**: `UploadProgressProps`, `UploadProgressValue`, `UploadProgressCopy`, `UploadProgressStage`
**Native**: yes. iOS speaks each stage outright, having no live region; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/feedback/UploadProgress`
**Docs**: `src/components/feedback/UploadProgress/UploadProgress.md`

---

## Form Components

Components for user input and form interactions.

### AddressAutocomplete
**Purpose**: Autocomplete for address input with Google Places API
**Use Cases**: Address forms, location entry, shipping forms
**Features**: Google Places integration, suggestions, validation
**Native**: yes — `@12-apps/ui/form/AddressAutocomplete` resolves to `AddressAutocomplete.native.tsx` under Metro: the same field without `googleMapsApiKey`, over the address provider the app binds with `AddressServicesProvider`; gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/form/AddressAutocomplete`
**Docs**: `src/components/form/AddressAutocomplete/AddressAutocomplete.md`

### Autocomplete
**Purpose**: Input with dropdown suggestions
**Use Cases**: Search inputs, selection from large lists, filtering
**Features**: Fuzzy search, multiple selection, custom rendering, async options
**Native**: yes
**Location**: `src/components/form/Autocomplete`
**Docs**: `src/components/form/Autocomplete/Autocomplete.md`

### Button
**Purpose**: Clickable button component
**Use Cases**: Actions, form submissions, navigation, active state indicators
**Features**: Multiple variants (solid, outline, ghost, text, glass, gradient), sizes (xs-xl), colors (primary, secondary, success, warning, info, danger, neutral), icons, loading states, disabled states, `borderColor="divider"` (an outline as quiet as the rules around it), `progress` (the button fills left to right behind a label while it waits, stays focusable and `aria-disabled`, a press does nothing; `SubmitButton` forwards it), glow/pulse effects, active state support, `ground` (the soft signal ground an `outline`/`text`/`ghost`/`glass` button sits on: its label holds 4.5:1 and its edge 3:1 there, at rest, hover and press; web and native), `fullWidth` (fills a column, or what siblings leave in a row; web and native; on native a row is filled only for a direct child of a row `Box`/`Stack` whose siblings are all `Box`/`Stack`/`Text`/`Button` or React Native views, with no `flex`/`grow`; not an `inline` one), `keepFocus` (a press leaves the keyboard focus in the field it was in; web only, a no-op on native), `underline` (the label underlined in the button's own type, greyed when disabled; web and native), `weight="bold"` (the theme's bold label), `minTapHeight` (a height floor in px, e.g. 40, never below the size's own; web and native), `minTapWidth` (a width floor in px for a short `inline` label, under `md` or on a coarse pointer, always on native; any other button ignores it), `labelAlign` (`start` puts the icon and label at the start of a wide button; web and native), `tapSize` (the button as a square of that many px, e.g. 44, no padding: a stepper's "+"; wins over `minTapHeight` and `fullWidth`; web and native), `dense` (the size's inline padding one step down, `sm` 12 to 8; web and native), `equalPart` (one cell of a grid of equal parts: the track's width, no side padding; web and native), `labelSize` (the label's own `Text` size, e.g. 13; web and native), `paddingX` (the side padding, `8` or `'px(8)'`; web and native), `paddingY` (the top and bottom padding, the same two forms, never below the size's height floor; web and native; `minTapHeight` and `tapSize` take `'px(N)'` too, exactly N px at any density and text size), `noWrap` (the label on one line; web `white-space: nowrap`, native already one line; wins over `wrapLabel`), `wrapLabel` (a long label breaks onto more lines inside a capped width; what the web already does, and on native instead of one line and an ellipsis) and `inline` (a text action inside a sentence: the sentence's type on its baseline, no padding; its own 40px line under `md` or on a coarse pointer, always on native), renders as another element or component via `component` (a router link painted as a button keeps that link's own typed props); `below` (what the button changes while a `Box container` is narrower than a width: `below={{ width: 148, container: 'mesa-card', dense: true, iconSize: 'xs', labelSize: 12 }}`; a container query on the web, the box's measured width on native, where `iconSize` is a no-op; no container, no change)
**Location**: `src/components/form/Button`
**Docs**: `src/components/form/Button/Button.md`

### Calendar
**Purpose**: Date picker and calendar component
**Use Cases**: Date selection, date range picker, scheduling, a date decades back (birth date)
**Features**: Single/range selection, min/max dates, disabled dates, `defaultMonth` (the month it opens on while nothing is chosen), opt-in `captionLayout="selectors"` — `<Month> ▾`/`<Year> ▾` buttons that swap the days for a 3×4 month grid or a newest-first year grid bounded by `minDate`/`maxDate`, keyboard and 44px touch targets (focus follows the arrows when it is on a day), every day named whole in `locale` ("1 de outubro de 2026") and every month grid named by its month, names from `labels` (`UI_LABELS[locale].calendar`)
**Types**: `SelectionMode` (single/range), `CalendarCaptionLayout` (arrows/selectors), `CalendarLabels`
**Location**: `src/components/form/Calendar`
**Docs**: `src/components/form/Calendar/Calendar.md`

### DateRangePicker
**Purpose**: Pick a range of days three ways over one value — calendar, quick ranges, typed dates
**Use Cases**: Report periods, analytics filters, booking windows, any from/to a reader edits
**Features**: Range `Calendar` reused (not forked), quick-range column (today, yesterday, this week, last 7/30/365 days, this month, this quarter, this year) with `aria-pressed`, masked `dd/mm/aaaa` fields, `timeZone`-aware "today", a `maxRangeDays` cap that disables over-cap options WITH the reason instead of clamping, overridable copy, stacks on narrow screens; opt-in for a picker always open in a page: `fieldsPlacement="beside"` (fields beside the months while the picker's own width allows), `renderFields` (the consumer's own fields), `openEnd` (a start alone is an answer), `calendarLabels`, and `disabled` (shown, not changeable)
**Types**: `DateRangeDraft`, `DayWindow`, `DateRangeStatus`, `QuickRange`
**Location**: `src/components/form/DateRangePicker`
**Docs**: `src/components/form/DateRangePicker/DateRangePicker.md`

### CategorySelect
**Purpose**: Field that opens a searchable category tree to pick one or several from
**Use Cases**: Category filters, filing a product under a category, any long parent/child list
**Features**: `mode` single (a row commits) or multi (a draft until Apply), search that ignores accents, collapsible branches with a mixed state, removable chips, create from no results, loading/empty/error states; a bottom sheet under 480px and a panel beside the field from it
**Native**: yes
**Location**: `src/components/form/CategorySelect`
**Docs**: `src/components/form/CategorySelect/CategorySelect.md`

### CepField
**Purpose**: CEP input that masks, looks the address up and hands it back to fill the form
**Use Cases**: Delivery/checkout address forms, supplier and store-location forms
**Features**: `#####-###` mask, debounced race-safe lookup injected via `onLookup`, live-region status, degrades to a plain input, `size` (the `Input` scale) and `labelPlacement` (`above` | `inside`) to sit level with `Input`s
**Native**: yes
**Location**: `src/components/form/CepField`
**Docs**: `src/components/form/CepField/CepField.md`

### Checkbox
**Purpose**: Toggle selection checkbox
**Use Cases**: Multi-select, boolean options, agreements
**Features**: Indeterminate state, labels, validation, disabled state
**Location**: `src/components/form/Checkbox`
**Docs**: `src/components/form/Checkbox/Checkbox.md`

### CodeEditor
**Purpose**: Advanced code editor with syntax highlighting
**Use Cases**: Code input, configuration editing, JSON editing
**Features**: Monaco Editor integration, syntax highlighting, themes, auto-completion
**Location**: `src/components/form/CodeEditor`
**Native**: yes — a monospace field over a numbered gutter, with the language badge, wrap, copy and fullscreen; no Monaco (no highlighting, minimap, autoFormat or onSave); gaps in `NATIVE-NOTES.md`.
**Docs**: `src/components/form/CodeEditor/CodeEditor.md`

### Command
**Purpose**: Command menu component for keyboard-driven interfaces
**Use Cases**: Command palettes, search interfaces, action menus
**Features**: Keyboard navigation, search, grouping, custom commands
**Native**: yes
**Location**: `src/components/form/Command`
**Docs**: `src/components/form/Command/Command.md`

### CreatableSelect
**Purpose**: Single-select searchable combobox that can create a new option inline
**Use Cases**: Pick-or-create pickers (category, tag, brand, supplier), searchable selects with a growing option list
**Features**: Type-to-filter, create-on-Enter via `onCreate`, controlled value, loading/disabled states, MUI-themed (matches other form fields)
**Native**: yes; gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/form/CreatableSelect`
**Docs**: `src/components/form/CreatableSelect/CreatableSelect.md`

### Form
**Purpose**: Form container with validation
**Use Cases**: Data entry, user input collection, settings
**Features**: Validation, error handling, submission handling
**Native**: yes
**Location**: `src/components/form/Form`
**Docs**: `src/components/form/Form/Form.md`

### FormHold
**Purpose**: Hold a form while something it depends on still runs (a photo uploading) — fields and submit wait, navigation stays live
**Use Cases**: A form with an image field; a settings card whose logo uploads; a drawer portalled out of the form's DOM
**Features**: `useFormHold(key, held)` registers a hold, `useFormBusy()` reads it, `FormHoldProvider` scopes it; a React context, not `<fieldset disabled>`, so it reaches portals; scopes nest both ways; provided by `total-form`'s `FormContainer` (which also refuses a held submit, `requestSubmit()` included) and an open `SettingCard` (Save `aria-disabled` with no spinner, Cancel live); holds `Fields.*`, `Button type="submit"`, `SubmitButton` and any control that opts in — a plain `Button` is not held
**Native**: yes
**Location**: `src/components/form/FormHold`
**Docs**: `src/components/form/FormHold/FormHold.md`

### HeaderActions
**Purpose**: Page-header actions sized to how many there are (0 ⇒ nothing, 1 ⇒ a button, n ⇒ a button + a dropdown of the rest)
**Use Cases**: Any page header with more than one action — catalog/list pages, admin grids, detail screens
**Features**: Declared as a list rather than composed as JSX (so the count is knowable), priority order (index 0 keeps its button), falsy/`visible: false` entries dropped at the call site, test ids that survive an action moving into the overflow menu, required `moreLabel` (no shipped copy)
**Location**: `src/components/form/HeaderActions`
**Docs**: `src/components/form/HeaderActions/HeaderActions.md`
**Native**: yes; gaps in `NATIVE-NOTES.md`.

### HeaderButton
**Purpose**: A page-header action that adapts to width (web AND React Native)
**Use Cases**: Back, print and similar actions in a page header
**Features**: Icon alone below the `md` breakpoint, icon and label from it up, `text` as the accessible name in both
**Location**: `src/components/form/HeaderButton`
**Docs**: `src/components/form/HeaderButton/HeaderButton.md`
**Native**: yes; gaps in `NATIVE-NOTES.md`.

### Input
**Purpose**: Text input field
**Use Cases**: Text entry, search, forms
**Features**: Multiple types, validation, `tone="warning"` (border, label and helper text in the warning colour for a value in doubt that is still accepted; no `aria-invalid`; `error` wins when both are set; web and native), `align`, `weight` and `tabularNums` on the value and the placeholder (`Text`'s own props, for an amount of money; web and native), icons, prefix/suffix, disabled/readonly states
**Location**: `src/components/form/Input`
**Docs**: `src/components/form/Input/Input.md`
**Native**: yes, both `@12-apps/ui/form/Input` and `@12-apps/ui/form/Input/outlined`: `onChange` answers `event.target.value` as on the web; gaps in `NATIVE-NOTES.md`.

### InputOTP
**Purpose**: One-time password input (web AND React Native)
**Use Cases**: 2FA, verification codes, security codes
**Features**: Auto-focus next field, paste support, validation, `fit="width"` (boxes keep the size's height and type and narrow to share a narrow row, portrait rather than a smaller size), `groupSize` (boxes in groups with a separator between them: `length={8} groupSize={4}` draws "XXXX XXXX", the device install code)
**Location**: `src/components/form/InputOTP`
**Docs**: `src/components/form/InputOTP/InputOTP.md`
**Native**: yes — `@12-apps/ui/form/InputOTP` resolves to `InputOTP.native.tsx` under Metro: the same props, the number pad and the SMS one-time-code fill on the first box; gaps in `NATIVE-NOTES.md`.

### Label
**Purpose**: Form field labels
**Use Cases**: Input labels, form field descriptions
**Features**: Required indicator, tooltip support, accessibility
**Native**: yes
**Location**: `src/components/form/Label`
**Docs**: `src/components/form/Label/Label.md`

### Menubar
**Purpose**: Application menu bar
**Use Cases**: Desktop-style menus, action menus, toolbars
**Features**: Keyboard navigation, nested menus, shortcuts
**Location**: `src/components/form/Menubar`
**Docs**: `src/components/form/Menubar/Menubar.md`

### NativeSelect
**Purpose**: The browser's own select, for a filter or a short choice (web AND React Native)
**Use Cases**: A filter bar on a phone, where the system's own picker is the better list, instead of a raw `<select>` in the screen. Not a field of a form with a label, an error or a search box (`Select`)
**Features**: A real `<select>` on the web; required `aria-label`, `options`, a string `value` and `onChange(value)`; two sizes, never under 40px high; a long value ends in an ellipsis; `fullWidth`. On native it is the native `Select`
**Native**: yes
**Location**: `src/components/form/NativeSelect`
**Docs**: `src/components/form/NativeSelect/NativeSelect.md`

### NumberField
**Purpose**: Digits-only numeric input whose value is `number | null` (`null` = empty, never 0 or NaN)
**Use Cases**: Counts, durations and limits in settings forms — "prepare in 15 min", "keep for 30 days"
**Features**: `inputMode="numeric"` on the input, non-digit keystrokes refused and pastes reduced to digits, a `suffix` unit drawn inside the field border, ArrowUp/ArrowDown stepping by `step` within `min`/`max` (typing clamped on blur), `role="spinbutton"` with `aria-value*`, every `Input` size and variant
**Location**: `src/components/form/NumberField`
**Docs**: `src/components/form/NumberField/NumberField.md`

### PasswordStrength
**Purpose**: Password input with strength indicator
**Use Cases**: Registration, password change, account security
**Features**: Strength meter, validation rules, show/hide toggle
**Location**: `src/components/form/PasswordStrength`
**Docs**: `src/components/form/PasswordStrength/PasswordStrength.md`
**Native**: yes — `@12-apps/ui/form/PasswordStrength` resolves to `PasswordStrength.native.tsx` under Metro: the same meter in its three shapes, with each requirement read as met or not; gaps in `NATIVE-NOTES.md`.

### PhoneInput
**Purpose**: International phone number input
**Use Cases**: Contact forms, registration, user profiles
**Features**: Country selection, validation, formatting
**Location**: `src/components/form/PhoneInput`
**Docs**: `src/components/form/PhoneInput/PhoneInput.md`
**Native**: yes — `@12-apps/ui/form/PhoneInput` resolves to `PhoneInput.native.tsx` under Metro: the same props, the phone keypad, and the countries in the native `DropdownMenu`, which opens at the chosen one; gaps in `NATIVE-NOTES.md`.

### PickerSheet
**Purpose**: Searchable pick-or-create sheet — one picker pattern for an editor's "choose one, or add it" fields
**Use Cases**: A product's category, kitchen station, add-on product, recipe component — any field that opens a focused choice of its own (the trigger is the caller's)
**Features**: Centred 520px dialog on a pointer, bottom sheet under `CategorySelect`'s breakpoint; kicker + title (names the dialog), case-insensitive search over `searchText`, tree indent that flattens while searching (`meta` carries the path), selected row tinted with a check, create row when no label matches exactly, empty text, foot note; ↑↓/Enter/Esc; opens above a `StackedModal` stack (`stackedOverlayZIndex`); all copy from the caller
**Types**: `PickerSheetItem`, `PickerSheetProps`
**Native**: yes
**Location**: `src/components/form/PickerSheet`
**Docs**: `src/components/form/PickerSheet/PickerSheet.md`

### RadioGroup
**Purpose**: Single selection from multiple options
**Use Cases**: Exclusive choices, settings, surveys
**Features**: Orientation control, validation, disabled options; `variant="cards"` is a real radio group (role `radiogroup`/`radio`, `aria-checked`, one Tab stop, arrows/Home/End choose, Space/Enter, focus ring) with an optional `indicator` radio mark; `variant="rows"` draws one bordered row per option (label left, description right, the chosen row in the colour's edge and tint, a disabled row's description as a tag), `variant="tiles"` draws one washed 48px tile per option (description tight under the label, a disabled tile faded), `descriptionsFrom` hides enabled rows' descriptions below a group width, `focusChosen` focuses the chosen radio on mount; `columns` lays the `default` and `cards` options in equal tracks (one track for a label over 24 characters on a group under 480px); the picked card's description takes the muted ink's on-tint step (AA on the tint); ported to React Native (default, rows and tiles looks, `columns`)
**Location**: `src/components/form/RadioGroup`
**Docs**: `src/components/form/RadioGroup/RadioGroup.md`

### RichTextEditor
**Purpose**: WYSIWYG text editor
**Use Cases**: Content creation, blog posts, descriptions
**Features**: Formatting tools, markdown support, HTML output, media embedding. Native: the same page inside `react-native-webview` (optional peer), with a native toolbar, counter and link/image dialog
**Native**: yes
**Location**: `src/components/form/RichTextEditor`
**Docs**: `src/components/form/RichTextEditor/RichTextEditor.md`

### SearchPalette
**Purpose**: One search card: a field over filter chips, rich result rows and a "see all results" footer
**Use Cases**: Global search, a command palette over the host's own data
**Features**: Arrow keys, Enter and Escape, bold match, inline completion of the top result, image/avatar/icon leads, content before typing, loading and no-results states; it neither fetches nor filters
**Native**: yes
**Location**: `src/components/form/SearchPalette`
**Docs**: `src/components/form/SearchPalette/SearchPalette.md`

### Select
**Purpose**: Dropdown selection
**Use Cases**: Single/multiple choice, filters, settings
**Features**: Menu up to five options; from six on, automatically a search box over a height-bounded list (`CreatableSelect`'s engine) with the same props and events — `searchable` overrides, `noOptionsText` is the host's no-match sentence; `wrapOptions` wraps a long option whole inside the field's width; groups, custom rendering, validation
**Location**: `src/components/form/Select`
**Docs**: `src/components/form/Select/Select.md`

### Slider
**Purpose**: Range input slider
**Use Cases**: Volume control, price range, settings
**Features**: Single/range, marks, labels, step control
**Location**: `src/components/form/Slider`
**Docs**: `src/components/form/Slider/Slider.md`

### Switch
**Purpose**: Toggle switch for boolean values
**Use Cases**: Settings, feature toggles, on/off states
**Features**: Labels, disabled state, controlled/uncontrolled; `tapSize` (the press area at least that many px each way, e.g. 44 for a switch alone in a list row; the drawing and the row stay as they are; web and native)
**Location**: `src/components/form/Switch`
**Docs**: `src/components/form/Switch/Switch.md`

### Textarea
**Purpose**: Multi-line text input
**Use Cases**: Comments, descriptions, long-form text
**Features**: Auto-resize, character count, validation
**Location**: `src/components/form/Textarea`
**Docs**: `src/components/form/Textarea/Textarea.md`

### Toggle
**Purpose**: Toggle button
**Use Cases**: View switching, option toggling
**Features**: Icon support, variants, states
**Native**: yes
**Location**: `src/components/form/Toggle`
**Docs**: `src/components/form/Toggle/Toggle.md`

### ToggleGroup
**Purpose**: Group of toggle buttons
**Use Cases**: View switchers, format options, filters
**Features**: Single/multiple selection, orientation; `look="framed"` (the parts in one hairline frame, equal, one line each; on it `iconPosition="top"` stacks the icon over the label, `selection="inverse"` draws the chosen part in the body ink, `frame="raised"` takes the host's raised surface, `partMinWidth="content"` never shrinks a part under its label); `labelWeight="regular"` (400); on the grouped and framed looks a `groupHeight`, `partMinHeight`, `partPaddingX`, `labelSize` and `labelWeight` (both renderers)
**Location**: `src/components/form/ToggleGroup`
**Docs**: `src/components/form/ToggleGroup/ToggleGroup.md`

### TotalForm
**Purpose**: A whole form with its state, validation, submit and fields bound by name
**Use Cases**: Create and edit forms, address forms, forms in steps
**Features**: `FormContainer` (`initialValues`, `schema`, async `onSubmit` with `setFieldErrors`), `TextField`, `SelectField`, `CategoryField`, `Fields.ToggleField`, `Fields.CepField` (fills the address), `SubmitButton` (waits while sending, shows `progress`), `FormErrorSnackbar`; a refused submit focuses the first invalid field; held by `useFormHold` (see FormHold)
**Native**: yes; gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/form/total-form`

### FilePicker
**Purpose**: The file input with no look, opened from the press of any control
**Use Cases**: A tile or a menu item that picks a file; `UploadButton` draws over the same input
**Features**: `useFilePicker()` (`inputRef`, `open`), same file twice fires twice
**Native**: no (a browser's file dialog)
**Location**: `src/components/form/FilePicker`
**Docs**: `src/components/form/FilePicker/FilePicker.md`

### UploadButton
**Purpose**: File upload button
**Use Cases**: Image uploads, document uploads, file attachments
**Features**: Multiple files, drag & drop, progress, file type filtering
**Native**: yes. The host must pass `pickFiles`, as a device has no file dialog, and the callbacks get a `PickedFile`; no drag; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/form/UploadButton`
**Docs**: `src/components/form/UploadButton/UploadButton.md`

---

## Layout Components

### Screen
**Purpose**: Bounded page viewport with safe-area edges, scrolling and keyboard lift
**Native**: yes
**Location**: `src/components/layout/Screen`
**Docs**: `src/components/layout/Screen/Screen.md`

Components for structuring and organizing page layouts.

### AppFrame
**Purpose**: An app shell's frame with no `sx`: the fixed viewport, the rail-and-page row, the page's column and its one scroll region (web AND React Native)
**Use Cases**: An admin or staff app shell: a top bar, a rail or drawer, the page, and a docked bottom bar
**Features**: `AppFrame` (100dvh, clipped, `direction`), `AppFrame.Row` (`contents` keeps the same element across a breakpoint, so the page never remounts), `AppFrame.Column` (`--app-bottom-inset` from `bottomInset`, the bottom bar's layer, the narrowest phones' smaller bar, raised action and header, all from data: `bottomBar`, `barSlots`, `raisedActionSuffix`, `headerTestId`), `AppFrame.Main` (the `<main>` landmark, its own stacking context at 0, the `{ xs: 2, md: 3 }` gutter, a ref)
**Native**: yes
**Location**: `src/components/layout/AppFrame`
**Docs**: `src/components/layout/AppFrame/AppFrame.md`

### List
**Purpose**: A plain list: rows in a column with a gap, no bullets unless asked for, no indent or margin (web AND React Native)
**Use Cases**: A list of cards or rows a screen must announce as a list; the portable replacement for a bare `<ul>`/`<li>`; rows that end in optional buttons or links which must start at one edge
**Features**: `gap` in spacing units, `bullets` (a disc per `List.Item`, 20px indent; `columns` wins over it), `List.Item` (`py`, a `bordered` hairline on one edge); a `Card as="li"` is a row of its own; `columns` (`tracks` such as `[1, 'auto', 'auto']`, `from` the list's own width, `gap`, `stackGap`) with `List.Cell column={n}` lines the rows' actions up in shared columns, a row that lacks one included: a subgrid on the web, measured widths on native
**Native**: yes
**Location**: `src/components/layout/List`
**Docs**: `src/components/layout/List/List.md`

### useCompact
**Purpose**: A portable breakpoint read: is the window narrower than a width? (web AND React Native)
**Use Cases**: Changing what a screen draws below a width (only the current step's label under 600px), with no media query in the screen
**Features**: `useCompact(px)`; web `matchMedia('(max-width: <px - 0.02>px)')` with a change listener (MUI's `breakpoints.down` form), `false` with no `matchMedia`; native `useWindowDimensions().width < px`
**Native**: yes
**Location**: `src/components/layout/useCompact`
**Docs**: `src/components/layout/useCompact/useCompact.md`

### Box
**Purpose**: The layout primitive both renderers share (web AND React Native)
**Use Cases**: Any container a screen meant for both platforms lays out — padding, gap, direction, surface, radius
**Features**: Spacing-scale props (`p`, `px`, `gap`…), `gap="rem(20)"` (design px that follow the type scale; 20dp on native), `direction`/`align`/`justify`, `alignSelf`, `'auto'` margins (`mt="auto"` pushes a box to the end of a flex parent; in a plain web block an auto top or bottom margin is 0), `flex` or `grow`/`shrink`/`basis`, `width`/`height`/`minHeight`/`minWidth`/`maxWidth` (each also takes `'px(56)'`, exactly that many px at any density and text size, web and native; `minWidth="min-content"` floors a shrinking box at its longest word on the web; no floor on native), `basis="min-content"` (starts at its longest word, then grows; 0 on native), `maxHeight` (px, a fraction, a percentage or `{ viewportMinus: 96 }`, the viewport less 96px), `aspectRatio`, `scroll` (`scroll="end"` keeps the end in view), `overflow="hidden"`, `position` with `inset`/`top`/`right`/`bottom`/`left` (`position="sticky"` keeps a pane in view on the web, drawn in place on native; its `top` also takes a CSS length expression, `top="var(--bar-height, 0px)"`, to stick under a bar), `controlsScrollMargin` (the room every control inside keeps when the focus brings it into view, so Tab never stops on one behind a bar that sticks; nothing on native), `revealKey` (each new key brings the box into view, by its nearest edge, or by its top with `{ key, align: 'start' }`) with `scrollMarginTop`/`scrollMarginBottom` (the room it keeps at the scroller's edges), `text.wrapAnywhere` (a word wider than the box breaks, a bare string's on the web too) and a `zIndex` layer (theme scale or `stackedOverlay`; `androidElevation` where Android needs it), `pressLayer` (an empty `absolute` box that widens a control's press room, kept a native view so a touch lands on it; nothing on the web), `bg` (the host's `raised`/`sunken` surfaces and its `soft-success`/`soft-warning`/`soft-danger`/`soft-info` signal grounds included, `inverse`, a ground in the body ink for `Text ink="inverse"`, `inverse-opaque`, that ink flattened with no alpha for a floating layer, `selected`/`hover`, the theme's action grounds, and `white`, white by day and by night, the tile behind a QR code) with a `bgStep` (`solid`: the fill `Text ink="onSolid"` reads on: a brand's colour as typed, a signal's stepped until its ink reads), `radius` (a scale step, px, a multiple of the theme radius `'1.5x'`, a percentage, or `'rem(12)'` through the type scale), a typed `component` for non-interactive elements (`h1`-`h6`, `section`, `ul`/`li`, `label`, table parts…; native gives headings their role), `bordered` (all round or one edge) with a `borderColor` role (or `transparent`, a border that holds its width unseen) a `borderStep` (`light`/`dark` of a palette slot, for a coloured side stripe on a dark page) and a `borderAlpha` (the border at an alpha of its colour), `tint` (a see-through wash of a role, the body ink or `text-secondary`, the secondary ink, which a border takes too), `inert` (a gated function kept on screen: dimmed, unselectable, out of reach, announced as disabled), `focusable` (a place code moves the focus to, such as a refused save's message: no Tab stop, no focus ring); a grid (`columns` as a count or tracks, `rows`, `autoRows` with `{ min, max }` ranges; native lays it out in a measured wrapping row of cells), a named `container` and `below` entries keyed to its width (wrap, hide, turn, change columns or rows: a container query on the web, the measured width on native): `width` holds under a line, `from` from one up, both between two, each in design px or a measured `px(N)`, and `show` draws a box only while its entry holds, `minTapSize` holds the buttons and links a slot is handed to a touch floor (web only; a number is design px and follows the text size, `'px(40)'` is fixed), and a `below` entry `{ phoneOrTouch: true }` that holds under `md` or on a coarse pointer (always on native), for the separator before a `Button` `inline` action, `outline` and `focusRing` rings, `borderWidth` 0-6 and 8 (`0`: no border, also on a `BoxButton`, whose browser border it takes off) and `borderStyle` `solid`/`dashed` (with a `text` border colour), `overflowX`/`overflowY`, `cursor`, `opacity`, `grayscale` (web `filter: grayscale(1)`, an offline screen; native unchanged; `"faded"` is one filter that fades and greys), `shadow` (`xs`, `sm`, `md-faint`, `md-soft`, `md`, `md-strong`, one shadow straight down that follows the `radius`), `bgFade` (the ground faded in from the top, for words over the foot of a photo; solid on native), `scale` with a `transformOrigin`; `sx` still accepted on the web; `borderColor="on-sunken"` (the edge of a raised card on the sunken ground) and `"text-disabled"` (the disabled ink); `pr="var(--edge-room, 0px)"`, also in `below`: room for something floating at the screen's edge (web); `bleed="end"` (runs out through `AppFrame.Main`'s end gutter to Main's very edge, under its `endRoom` too, and pads its content back by the larger of that Main's own gutter (its `p`, per breakpoint) and that room; wins over `mr`/`pr`; a sticky bar, a map or a ground under a tab floating at the edge; nothing outside a Main, nor in a dialog, sheet or other layer opened from one, web and native); `cursor="zoom-in"` for a picture a click enlarges, `cursor="help"` for what explains itself in a bubble, `cursor="not-allowed"` for a choice drawn but not available now (web; it only draws); `transition="colors"`/`"spacing"`/`"filter"`, one 200ms ease on the web, none under reduced motion or on native
**Location**: `src/components/layout/Box`
**Native**: yes — `@12-apps/ui/layout/Box` resolves to `Box.native.tsx` under Metro. `@12-apps/ui/mui/Box` remains web-only.

### Stack
**Purpose**: A `Box` that is always a flex container, with an optional divider (web AND React Native)
**Use Cases**: Vertical or horizontal runs of children on the spacing scale
**Features**: `direction` (`column` default), `gap`, `divider`, every `Box` prop
**Location**: `src/components/layout/Stack`
**Native**: yes. `@12-apps/ui/mui/Stack` remains web-only.

### BoxButton
**Purpose**: The layout `Box` as a `<button>`, with nothing reset and no look added (web AND React Native)
**Use Cases**: A press whose look is the caller's own: a day chip, a swatch, a card face — in place of a raw `<button>` or `<Box component="button">`. A button with a look is `Button`; a list row is `RowButton`
**Features**: Every `Box` prop, a button's own typed attributes, events and ref (`type`, `disabled`, `aria-pressed`…); `hover="shade"` dims the whole button under the pointer on the web (nothing on native); `appearance="link"` draws it as a link in the words around it; `sx` on the web; native is a `Pressable`, `aria-pressed` also said as `aria-selected`
**Native**: yes
**Location**: `src/components/layout/BoxButton`
**Docs**: `src/components/layout/BoxButton/BoxButton.md`

### BoxForm
**Purpose**: The layout `Box` as a `<form>`, with nothing reset and no look added (web AND React Native)
**Use Cases**: A screen's own form around its fields, in place of `<Box component="form">` or `<Stack component="form">`. Labelled fields with errors are `Form`
**Features**: Every `Box` and `Stack` prop (a `gap` makes it a column, `divider`), a form's own typed attributes, events and ref (`onSubmit`, `noValidate`…); `sx` on the web; native runs `onSubmit` when a submitting `BoxButton` inside is pressed
**Native**: yes
**Location**: `src/components/layout/BoxForm`
**Docs**: `src/components/layout/BoxForm/BoxForm.md`

### BoxInput
**Purpose**: The layout `Box` as an `<input>` of any `type`, with no label and no look added (web AND React Native for text)
**Use Cases**: A file, colour or range input, or a text field drawn by the screen, in place of `<Box component="input">`. A labelled field is `Input`
**Features**: Every `Box` prop, an input's own typed attributes, events and ref (`value`, `onChange`, `accept`, `inputMode`…); `sx` on the web; the native type takes text-like `type` values only
**Native**: yes
**Location**: `src/components/layout/BoxInput`
**Docs**: `src/components/layout/BoxInput/BoxInput.md`

### BoxLink
**Purpose**: The layout `Box` as an `<a>`, with nothing reset and no look added, on the host's router or to a plain address (web AND React Native)
**Use Cases**: A card, a row or a chip that is a link, in place of `<Box component={Link}>` or `<Box component="a">`, and the `component` of a `Button` that moves. A link that looks like one is `Link`
**Features**: Every `Box` prop; `to` (a string or `pathname`/`search`/`hash`) through the bound router with `replace` and `state`, or `href`, never both; `underline` (`none`, `hover`, `always`, `soft`: the brand's colour at 40%; left out, the platform's own); an anchor's own typed attributes, events and ref; `sx`, `className` and `style` for existing code only, never a colour; native is a `Pressable` with the link role
**Native**: yes
**Location**: `src/components/layout/BoxLink`
**Docs**: `src/components/layout/BoxLink/BoxLink.md`

### BoxImage
**Purpose**: The layout `Box` as an `<img>`, with nothing reset and no look added (web AND React Native)
**Use Cases**: A picture the screen sizes and frames itself, in place of `<Box component="img">`. A fitted, cropped or lazy one is `Image`
**Features**: Every `Box` prop, an image's own typed attributes, events and ref (`src`, `alt`, `onError`…); `sx` on the web; native needs a `width` and a `height`
**Native**: yes
**Location**: `src/components/layout/BoxImage`
**Docs**: `src/components/layout/BoxImage/BoxImage.md`

### Columns
**Purpose**: Columns by the box's OWN width, one column below a threshold (web AND React Native)
**Use Cases**: A two-pane card layout that stacks in a narrow pane or on a phone — the portable replacement for an `sx` `containerType` + `@container (min-width: …)` grid (it measures instead, so it never collapses in a shrink-to-fit parent)
**Features**: `columns` fractions (`[3, 2]` = `minmax(0, 3fr) minmax(0, 2fr)`), `from` threshold in px, `gap`, `align`; the box measures itself on both (a layout effect and ResizeObserver on the web, `onLayout` on native); extra children flow into new rows, one column each; the full width of a column parent, what the siblings leave in a row, its content's width under a box with no definite width (never 0); children stay mounted across the threshold and when a sibling comes or goes
**Location**: `src/components/layout/Columns`
**Docs**: `src/components/layout/Columns/Columns.md`
**Native**: yes — `@12-apps/ui/layout/Columns` resolves to `Columns.native.tsx` under Metro; the first frame is one column until it has measured itself.

### ChoiceRow
**Purpose**: The options of one question: two (or more, with `oneLineWhenAllFit`) equal columns when all fit, stacked whole when they do not (web AND React Native)
**Use Cases**: "Charge now / Charge later", yes or no, a payment method — any two to a few `Button`s or `RowButton`s that answer one question
**Features**: two options measured against the row's OWN width (never the window's), three or more stacked, or with `oneLineWhenAllFit` on one line of equal columns while every one of them fits (all or none), one as wide as a column of two; `label` names the group; `maxWidth` caps a row that can be a line; `gap`; options fill their cell with no `fullWidth`; a label longer than the row wraps in its stacked button; measured again on a resize, a changed label and a late font
**Location**: `src/components/layout/ChoiceRow`
**Docs**: `src/components/layout/ChoiceRow/ChoiceRow.md`
**Native**: yes — `@12-apps/ui/layout/ChoiceRow` resolves to `ChoiceRow.native.tsx` under Metro; a row that can be a line is transparent until it has measured itself, the gaps are in `NATIVE-NOTES.md`.

### Accordion
**Purpose**: Collapsible content sections
**Use Cases**: FAQs, expandable content, grouped information
**Features**: Single/multiple expand, icons, animations
**Location**: `src/components/layout/Accordion`
**Docs**: `src/components/layout/Accordion/Accordion.md`
**Native**: yes — `@12-apps/ui/layout/Accordion` resolves to `Accordion.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### Card
**Purpose**: Container for grouped content
**Use Cases**: Content blocks, product cards, information panels
**Features**: Header, footer, actions, elevation, variants; `accent` (primary, warning, info, success, error: a divider border with a 4px coloured left edge, no shadow), `accentSide` (`start` default, `all`: a 2px ring in the tone), `dashed` (the 1px border dashed in `text.secondary`; with `accentSide="all"` the ring dashed), `surface` (`paper` or `transparent`), `as` (`section`, `li`…), `aria-labelledby`
**Location**: `src/components/layout/Card`
**Docs**: `src/components/layout/Card/Card.md`

### CardGrid
**Purpose**: Responsive columns of cards, by the grid's own width (web AND React Native)
**Use Cases**: Product menus, card lists, a swipeable rail of highlights
**Features**: `cardWidth`, `variant` (`fixed` default: constant width and even gutters; `fluid`: cards grow to fill the row; `scroll`: one snapping row showing two cards and a peek of the next, up to `maxCardWidth`)
**Location**: `src/components/layout/CardGrid`
**Docs**: `src/components/layout/CardGrid/CardGrid.md`
**Native**: yes — `@12-apps/ui/layout/CardGrid` resolves to `CardGrid.native.tsx` under Metro.

### Collapsible
**Purpose**: Content that can be collapsed/expanded
**Use Cases**: Details sections, advanced options, condensed content
**Features**: Smooth animations, trigger customization, controlled state, optional region `id` for an outside toggle's `aria-controls`
**Location**: `src/components/layout/Collapsible`
**Docs**: `src/components/layout/Collapsible/Collapsible.md`

### Container
**Purpose**: Centered content container with max-width (web AND React Native)
**Use Cases**: Page layouts, content centering, responsive design
**Features**: Multiple sizes, fluid option, padding control
**Location**: `src/components/layout/Container`
**Docs**: `src/components/layout/Container/Container.md`
**Native**: yes — `@12-apps/ui/layout/Container` resolves to `Container.native.tsx` under Metro, on MUI's breakpoint widths and the same spacing units.

### ContentToolbar
**Purpose**: Shared content-page toolbar (Select All / count / actions + Sort By / Content Type / View / Filter)
**Use Cases**: List/content pages (Favorites, Personal Space, Recents, Collections), any page needing selection chrome + sort/filter controls
**Features**: Selection cluster (Select All/Clear All/count/actions slot), rightControls slot, ViewSelector (grid/list + zoom), SortByDropdown (Order/Sort sections), MultiSelectDropdown (checkbox + counts + Clear), FilterTrigger (funnel + active dot)
**Location**: `src/components/layout/ContentToolbar`
**Native**: yes — `ContentToolbar`, `FilterTrigger` and `MultiSelectDropdown` (with `ContentToolbarProps`, `FilterTriggerProps`, `MultiSelectOption`); `ViewSelector`, `SortByDropdown`, `ColumnsMenu` and `SavedViewsMenu` are web-only; gaps in `NATIVE-NOTES.md`.
**Docs**: `src/components/layout/ContentToolbar/ContentToolbar.md`

### Dashboard
**Purpose**: Composable page shell (breadcrumb, header, filters, body)
**Use Cases**: Admin list/detail pages, data-table pages, any page with a title + filters
**Features**: Opt-in dot-notation parts, context-shared state, order-independent slots, info popover, filter toggle, settings dialog, export menu, `Dashboard.Actions` (HeaderActions wired to the shell's own testIdPrefix), advanced more-filters; native: the root, `Breadcrumb`, `Header`, `Body`, `Info`, `Export`, `Spacer` and `Action` under the same test ids and slot order (the other parts are web-only)
**Native**: yes
**Location**: `src/components/layout/Dashboard`
**Docs**: `src/components/layout/Dashboard/Dashboard.md`

### Drawer
**Purpose**: Slide-out navigation or content panel
**Use Cases**: Navigation menus, filters, settings panels
**Features**: Multiple positions, overlay, persistent, temporary modes
**Location**: `src/components/layout/Drawer`
**Docs**: `src/components/layout/Drawer/Drawer.md`

### Panel
**Purpose**: A framed card that never outgrows its container: header, a body that scrolls inside, a fixed band, a footer of 48px actions
**Use Cases**: One-question steps (first-run, setup), short forms that must fit any window
**Features**: With `onSubmit` a `form` (Enter submits); below `narrowBelow` px of its own width (container query) the hint goes and the footer stacks full width, submit on top; ported to React Native
**Location**: `src/components/layout/Panel`
**Docs**: `src/components/layout/Panel/Panel.md`

### RowButton
**Purpose**: A row of a list that is one button — the whole row the target and one tab stop
**Use Cases**: A list row that opens its detail (a device, an order) with its words, chip and chevron inside
**Features**: Every `Box` layout prop (padding, gap, the line above it, position), an `aria-label` (optional: with none the row is named by its content, and a row with neither warns in development), the button's chrome reset, a hover wash where there is a pointer and a 2px primary focus ring; native draws the wash while pressed; `pressed` makes it a toggle (`aria-pressed`; native adds `aria-selected`, which a device reads), `current` marks the row whose detail is open (`aria-current`; selected on native), `role="radio"` with `checked` makes it one choice of a named `radiogroup` (each row its own tab stop; the arrow keys and a roving focus are the caller's), `shadow` lifts a card off the page and `plain` keeps a card's own look (no wash, no row ring or corner), with `Box`'s `outline` and `focusRing` for its rings; `cover` stretches the press over the whole card the row sits in while what follows stays its sibling, `hover="ink"` turns the words and icons primary under the pointer instead of a wash, and `aria-describedby` names the words that describe it
**Native**: yes
**Location**: `src/components/layout/RowButton`
**Docs**: `src/components/layout/RowButton/RowButton.md`

### TargetCard
**Purpose**: A card whose heading holds the one button and whose whole surface is that button's target — one tab stop, the heading kept in the outline
**Use Cases**: A tile that opens one thing (a device type, a report, an area of settings), in a grid or a list
**Features**: Heading level (`h2` by default), optional decorative icon, text under the heading, `as` (`li`, `article`), every `Box` layout prop over a bordered paper column; web turns the border primary on hover, rings the card while the button has keyboard focus and keeps a 40px button; native is one `Pressable` named by the heading, primary border while pressed; `ref` reaches the button
**Native**: yes
**Location**: `src/components/layout/TargetCard`
**Docs**: `src/components/layout/TargetCard/TargetCard.md`

### TableFilter
**Purpose**: Compound filter-panel that slides in beside table content
**Use Cases**: List/table pages needing a keyword + faceted filter panel (paired with ContentToolbar's FilterTrigger)
**Features**: Provider + Layout/Main/Panel (animated 280px aside), Keyword search, Section groups, CheckboxField (multi-select + counts), RangeField (min/max), Clear All Filters
**Location**: `src/components/layout/TableFilter`
**Docs**: `src/components/layout/TableFilter/TableFilter.md`

### Resizable
**Purpose**: Resizable panels and containers
**Use Cases**: Split views, adjustable sidebars, customizable layouts
**Features**: Drag handles, min/max sizes, save state
**Location**: `src/components/layout/Resizable`
**Docs**: `src/components/layout/Resizable/Resizable.md`
**Native**: yes — `@12-apps/ui/layout/Resizable` resolves to `Resizable.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### ScrollArea
**Purpose**: Custom scrollbar for content areas
**Use Cases**: Scrollable content, custom scroll styling, overflow handling
**Features**: Horizontal/vertical scroll, custom scrollbar styling
**Location**: `src/components/layout/ScrollArea`
**Docs**: `src/components/layout/ScrollArea/ScrollArea.md`
**Native**: yes — `@12-apps/ui/layout/ScrollArea` resolves to `ScrollArea.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### Separator
**Purpose**: Visual separator between content
**Use Cases**: Content dividers, section breaks, list separators
**Features**: Horizontal/vertical, thickness control, spacing
**Location**: `src/components/layout/Separator`
**Docs**: `src/components/layout/Separator/Separator.md`

### SettingCard
**Purpose**: One setting, summarised while closed and edited in place
**Use Cases**: Settings screens — any value with a title, a current state and a small form behind an Edit
**Features**: Closed title + status pill + a summary of at most two lines (an [i] beside the title holds the rest) + Edit; opens in place (no modal/route) around the host form with a "learn more" disclosure and Cancel/Save; async save with a pending state, stays open and shows the error on rejection (`formatError` for host sentences); Cancel/Escape discard; focus moves into the card on open and back to Edit on close; controlled or uncontrolled; spans the full row of a grid while open; a form hold scope while open (`useFormHold`: Save `aria-disabled` without the saving spinner, Cancel live); required `copy` (no shipped words)
**Types**: `SettingCardProps`, `SettingCardCopy`, `SettingStatus`, `SettingErrorFormatter`, `SettingSaveResult`
**Location**: `src/components/layout/SettingCard`
**Docs**: `src/components/layout/SettingCard/SettingCard.md`
**Native**: yes — `@12-apps/ui/layout/SettingCard` resolves to `SettingCard.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### SettingToggle
**Purpose**: A setting that is one switch — flipping it saves at once, no edit state
**Use Cases**: On/off preferences, feature flags a user controls, dependent rows inside a `SettingGroup` (`variant="row"`)
**Features**: Async `onChange` with an optimistic flip, spinner and announced "saving" while pending, revert plus error on rejection; never disabled mid-save (focus stays); title is the switch's label and the whole row is the tap target (controls inside it keep their own, one click reaches ancestors, focus moves to the switch); `color` for the on state (default `primary`); resting track at 3:1 or more against both `background.paper` and `background.default` (a `row` sits on the page) and focus ring at 3:1 or more, in both modes; a double-click flips once, and the next tap on its selected word flips again; `card` or flat `row` variant; required `copy`
**Location**: `src/components/layout/SettingCard` (same subpath as `SettingCard`)
**Docs**: `src/components/layout/SettingCard/SettingToggle.md`
**Native**: yes — `@12-apps/ui/layout/SettingCard` resolves to `SettingToggle.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### SettingGroup
**Purpose**: ONE subject: a main switch plus dependent settings indented below it
**Use Cases**: Notifications and their channels, backups and their schedule — rows that mean nothing while the main switch is off. Different subjects are separate cards, never one group
**Features**: Dependent rows stay rendered but dimmed, `inert` and `aria-disabled` while off, with an `inactiveHint` explaining why; rows activate only once the main switch's save lands; same async switch contract as `SettingToggle`; `color` and the same switch look as `SettingToggle` (only the title flips the main switch)
**Location**: `src/components/layout/SettingCard` (same subpath as `SettingCard`)
**Docs**: `src/components/layout/SettingCard/SettingGroup.md`
**Native**: yes — `@12-apps/ui/layout/SettingCard` resolves to `SettingGroup.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### SettingGrid
**Purpose**: Responsive 1/2/3-column layout for setting cards, by the width it is GIVEN
**Use Cases**: A settings page body, a settings panel beside a rail, half of a split view
**Features**: CSS container queries (not viewport media queries), `minColumnWidth`/`maxColumns`/`gap`, equal-height cards per row through grid row sizing (no JS measurement), an open `SettingCard` spans the whole row
**Location**: `src/components/layout/SettingCard` (same subpath as `SettingCard`)
**Docs**: `src/components/layout/SettingCard/SettingGrid.md`
**Native**: yes — `@12-apps/ui/layout/SettingCard` resolves to `SettingGrid.native.tsx` under Metro; the gaps are in `NATIVE-NOTES.md`.

### SettingsLayout
**Purpose**: Two-pane settings shell — searchable grouped rail + central panel
**Use Cases**: Any "Configuração"/Settings area with many sections and its own routes
**Features**: Grouped searchable rail, host-resolved situation markers (ok/off/new ring/attention with a visible word/down, red with a visible word/locked), `switcher` or list→detail `drilldown` on narrow widths, always-mounted section chip strip that scrolls itself to the open section, configurable rail breakpoint, empty-search state carrying its own exit
**Native**: yes
**Location**: `src/components/layout/SettingsLayout`
**Docs**: `src/components/layout/SettingsLayout/SettingsLayout.md`

### WidthQuery
**Purpose**: A box that tells its children its own width, for a layout a container query would decide
**Use Cases**: A list that decides once whether its rows' chips sit beside the words or under them; a mark that moves into a corner on a narrow card
**Features**: `children(width)` render prop; the web reads the first width before paint and follows a `ResizeObserver`; native reads `onLayout` (`null` until the first layout)
**Native**: yes
**Location**: `src/components/layout/WidthQuery`
**Docs**: `src/components/layout/WidthQuery/WidthQuery.md`

### useMeasure
**Purpose**: An element's own width and height, current on every resize, as a hook
**Use Cases**: A fixed-size picture scaled to the box it is given; a region that tightens its content until it fits its room; any size a render prop (`WidthQuery`) cannot hand to the code that needs it
**Features**: `useMeasure()` returns `{ measureProps, ref, width, height }` (`null` before the first measure); spread `measureProps` on the element (`{ ref }` on the web, `{ ref, onLayout }` on native); the web reads the size before paint and follows a `ResizeObserver` (disconnected on unmount or when the element goes), native reads `onLayout`; a resize that changes nothing renders nothing; the measure `WidthQuery` and `Columns` are built on
**Native**: yes
**Location**: `src/components/layout/WidthQuery/useMeasure.ts`
**Docs**: `src/components/layout/WidthQuery/WidthQuery.md#usemeasure`

### Sidebar
**Purpose**: Application sidebar navigation
**Use Cases**: App navigation, menu structure, collapsible navigation
**Features**: Collapsible, nested items, icons, active states
**Location**: `src/components/layout/Sidebar`
**Docs**: `src/components/layout/Sidebar/Sidebar.md`

### Skeleton
**Purpose**: Loading placeholder
**Use Cases**: Content loading states, lazy loading, perceived performance
**Features**: Multiple shapes, animations, customizable
**Location**: `src/components/layout/Skeleton`
**Docs**: `src/components/layout/Skeleton/Skeleton.md`

### Spacer
**Purpose**: Add flexible spacing between elements (web AND React Native)
**Use Cases**: Layout spacing, responsive gaps, flexible layouts
**Features**: Horizontal/vertical, size variants
**Location**: `src/components/layout/Spacer`
**Docs**: `src/components/layout/Spacer/Spacer.md`
**Native**: yes — `@12-apps/ui/layout/Spacer` resolves to `Spacer.native.tsx` under Metro, on the same spacing units.

---

## Media Components

Device capabilities a screen draws, with one implementation per platform.

### QrCamera
**Purpose**: A camera preview that reads QR codes and product barcodes (web AND React Native)
**Use Cases**: Scanning a printed QR or a product's EAN; any screen that points a camera at a code, instead of `getUserMedia`, a `<video>`, a `<canvas>` or `BarcodeDetector` in the screen
**Features**: `active`, `formats` (`QR_ONLY` default, `PRODUCT_CODE_FORMATS`), `onRead(text)`, `onFault(fault)` with `unsupported`/`denied`/`missing`/`busy`/`failed`, `onLive`, `once`; draws the covering preview, the aim frame (square for a QR, 5:2 for a 1D ask, `aimRatio`, `found`) and the veil, colours from `palette`; `children` over the preview, `aimChildren` in the frame; the lens off on every exit. Web: `getUserMedia` behind the secure-context check, `BarcodeDetector` with `zxing-wasm` and `jsqr` fallbacks. Native: `expo-camera` (optional peer)
**Native**: yes
**Location**: `src/components/media/QrCamera`
**Docs**: `src/components/media/QrCamera/QrCamera.md`

### VideoEmbed
**Purpose**: A provider's own player (YouTube) in a 16:9 box, with sound, controls and captions (web AND React Native)
**Use Cases**: A how-to or product video a person chose to watch, instead of an `<iframe>` in the screen. A muted, looping display nobody touches is `@12-apps/media-player`
**Features**: `videoId`, `title`, `autoPlay`, `captionLanguage`; `onReady`; `onError(reason)` with `offline`/`invalid`/`unavailable`/`embed-blocked`/`error`. The privacy-enhanced address only, asked for only once mounted. Native: `react-native-webview` (optional peer)
**Native**: yes
**Location**: `src/components/media/VideoEmbed`
**Docs**: `src/components/media/VideoEmbed/VideoEmbed.md`

### MediaStage
**Purpose**: The pieces of a muted display nobody touches: a black box, a still or its blurred ground, a looping video, a provider's player (web AND React Native)
**Use Cases**: A signage screen, a kiosk or a menu board that draws its own slide, instead of `<img>`, `<video>` or an `<iframe>` in the screen. A whole slide with fit, poster and one failure signal is `@12-apps/media-player`, built from these; a video a person chose to watch is `VideoEmbed`
**Features**: `MediaStage`, `StageImage` (`treatment="backdrop"`, `hidden`), `StageVideo` (`poster`), `StageEmbed` (`provider`, `videoId`, `shape`, `onShown`); `fit`, `alt`, `stallSeconds`; `onFail(reason)` at most once per source, after the media was released. Draws on Chrome 90. Native: `react-native-webview` (optional peer)
**Native**: yes
**Location**: `src/components/media/MediaStage`
**Docs**: `src/components/media/MediaStage/MediaStage.md`

### HtmlFrame
**Purpose**: One whole HTML document, shown and nothing more (web AND React Native)
**Use Cases**: Previewing the e-mail a template will send or a page about to be printed, instead of an `<iframe srcDoc>` in the screen. Not for a page at an address, nor a video (`VideoEmbed`)
**Features**: `html`, `title` (the accessible name), `width` (default `100%`), `maxWidth` (none by default; `100%` keeps a fixed width inside a narrower parent) and `height` in px or a percentage, `px(N)` for a px that does not grow with the text size; scripts never run; no link opens anything outside the frame, and on native no link goes anywhere; white ground (unless the document goes dark itself) and no border in both themes. Native: `react-native-webview` (optional peer)
**Native**: yes
**Location**: `src/components/media/HtmlFrame`
**Docs**: `src/components/media/HtmlFrame/HtmlFrame.md`

---

## Navigation Components

Components for site and app navigation.

### AppHeader
**Purpose**: The application bar — brand identity, state line, actions, and the details panel behind them
**Use Cases**: Storefront header, back-office top bar, platform console header; any app bar that must serve a phone and a desktop from one component
**Features**: Slot-based (`leading` / identity / `actions` / `meta` / `below`), context-agnostic (no router, session or data), brand mark with a gradient derived from ONE seed colour, dotted state line, disclosure panel that is a bottom sheet on phones and a centred dialog on large screens, sticky/fixed positioning with a self-measured spacer
**Types**: `AppHeaderProps`, `AppHeaderIdentityProps`, `AppHeaderBrandProps`, `AppHeaderStatusProps`, `AppHeaderDetailsProps`, `AppHeaderDetailRow`
**Location**: `src/components/navigation/AppHeader`
**Docs**: `src/components/navigation/AppHeader/AppHeader.md`
**Native**: yes; gaps in `NATIVE-NOTES.md`.

### Breadcrumbs
**Purpose**: Display navigation path
**Use Cases**: Hierarchical navigation, page location indicator
**Features**: Separator customization, max items, truncation
**Native**: yes
**Location**: `src/components/navigation/Breadcrumbs`
**Docs**: `src/components/navigation/Breadcrumbs/Breadcrumbs.md`

### CommandPalette
**Purpose**: Quick command access via keyboard
**Use Cases**: Global search, keyboard shortcuts, quick actions
**Features**: Fuzzy search, recent commands, keyboard navigation, categories
**Types**: `PaletteCommand`, `CommandPaletteProps`
**Native**: yes
**Location**: `src/components/navigation/CommandPalette`
**Docs**: `src/components/navigation/CommandPalette/CommandPalette.md`

### ContextMenu
**Purpose**: Right-click context menu
**Use Cases**: Actions on items, context-specific options
**Features**: Keyboard navigation, icons, submenus, separators
**Location**: `src/components/navigation/ContextMenu`
**Docs**: `src/components/navigation/ContextMenu/ContextMenu.md`

### DropdownMenu
**Purpose**: Dropdown menu for actions
**Use Cases**: User menus, action lists, settings
**Features**: Icons, submenus, keyboard navigation, separators
**Location**: `src/components/navigation/DropdownMenu`
**Docs**: `src/components/navigation/DropdownMenu/DropdownMenu.md`

### Link
**Purpose**: Move between screens, and read where the screen is, without importing the host's router
**Use Cases**: A link or a button that opens another screen; reading the path, query or route params; navigating after an action; an outside address opened in the machine's browser (`external`) — in any screen that must also run on a device
**Features**: `Link` (`appearance="text"` inline, whose `underline` draws the line at rest (without it, only under the mouse on the web) and whose `minTapHeight` grows only the box a finger presses, `"button"` the house Button, with its `weight`, `minTapHeight` and `wrapLabel` (a long label read whole on native); a real anchor with the bound `href` on the web, modified clicks left to the browser; `external` opens through the binding's optional `openExternal`, else a new tab or the OS; a `to` that `isOpenable` refuses renders inert; with no `NavigationProvider` above it, a plain anchor on the web, and on a device only an `external` one works), `useNavigate` (a path, a history delta, or a `{ pathname, search, hash }` target that lands as react-router's does; options `replace`, `state`, `preventScrollReset`), `useLocation` (with the entry's `key`, `"default"` when the binding gives none, and the host `state` it was moved to with, `undefined` when the binding keeps none), `useParams` (`useParams<{ slug: string }>()` names its segments), `useHref`, `useNavigationType` (`'PUSH'`, `'REPLACE'` or `'POP'`, from the binding's optional hook, else `'POP'`), `useSearchParams` (the query as `URLSearchParams`, set by a record, a string, pairs or a function of the current params; built from the bound hooks), `matchPath` (a pure matcher with react-router's semantics: `:params`, optional params, `/*`, `end`, `caseSensitive`; `{ params, pathname }` or `null`); the host binds its router once with `NavigationProvider` (react-router's own hooks fit unchanged); a test setup installs one binding for every test with `setDefaultNavigationBinding`
**Native**: yes
**Location**: `src/components/navigation/Link`
**Docs**: `src/components/navigation/Link/Link.md`

### NavigationMenu
**Purpose**: Main site navigation with infinite-level nesting support
**Use Cases**: Header navigation, sidebar navigation, mega menus, dropdown navigation
**Features**:
- Infinite-level nesting (tested up to 6+ levels)
- Horizontal hover-based dropdowns with 150ms close delay
- Vertical click-based expand/collapse
- Smart badge alignment (no text overlap)
- Icon hover animations (color change + transform)
- Active state management (no hover on active items)
- Collapsible sidebar support
- Mega menu layout variant
- Progressive indentation for deep hierarchies
**Variants**: `horizontal`, `vertical`, `mega`
**Native**: yes (a bar's submenus open by press, never by hover)
**Location**: `src/components/navigation/NavigationMenu`
**Docs**: `src/components/navigation/NavigationMenu/NavigationMenu.md`

### Pagination
**Purpose**: Page navigation for lists
**Use Cases**: Data tables, search results, content lists
**Features**: Page numbers, first/last, previous/next, page size selector
**Location**: `src/components/navigation/Pagination`
**Docs**: `src/components/navigation/Pagination/Pagination.md`

### SectionNav
**Purpose**: A section's own navigation — the few screens one kind of work moves between
**Use Cases**: A phone bottom bar for a work area (a shift, a till, a field app); the same destinations as a rail on a wide screen
**Features**: `bar` (destinations with counts — a `badge` for what waits on the viewer and a neutral `quietBadge` beside it for what only queues — a `more` sheet, a raised `primary` action in the middle opening its own sheet) and `rail` (a way back, destinations, every menu listed); router-agnostic links via `linkComponent`; copy as a required prop; also a bar of VERBS pinned at a screen's foot — action slots (`onSelect`, `disabled`, `dimmed` — looks disabled but still answers a tap, `loading` — focusable and busy, `active` as a pressed toggle), a raised `primary` that acts on tap with its label under it, disabled menu entries, host-owned `dataTestId`s; `compact` — both layouts as icons only, a size down (48px bar, 40px raised button, a rail for a 64px column), every label kept as the control's name, for a host that folds its chrome
**Also exports**: `RaisedActionButton` — the raised round action alone, for a bar the host already draws
**Types**: `SectionNavProps`, `SectionNavDestination`, `SectionNavAction`, `SectionNavMenu`, `SectionNavGroup`, `SectionNavEntry`, `SectionNavCopy`
**Native**: yes (the `bar` layout only, with an action as its `primary`: no rail, no `more` slot, no menus, no `RaisedActionButton`)
**Location**: `src/components/navigation/SectionNav`
**Docs**: `src/components/navigation/SectionNav/SectionNav.md`

### Tabs
**Purpose**: Tab navigation for content sections
**Use Cases**: Content organization, settings panels, multi-view interfaces
**Features**: Horizontal/vertical, icons, badges, lazy loading
**Native**: yes
**Location**: `src/components/navigation/Tabs`
**Docs**: `src/components/navigation/Tabs/Tabs.md`

---

## Typography Components

Components for text formatting and display.

### Blockquote
**Purpose**: Display quoted text
**Use Cases**: Testimonials, citations, quoted content
**Features**: Attribution, styling variants, icons
**Location**: `src/components/typography/Blockquote`
**Docs**: `src/components/typography/Blockquote/Blockquote.md`

### Code
**Purpose**: Display inline or block code
**Use Cases**: Code snippets, technical documentation, syntax display
**Features**: Inline/block variants, syntax highlighting, copy button
**Location**: `src/components/typography/Code`
**Docs**: `src/components/typography/Code/Code.md`

### Heading
**Purpose**: Section headings (web AND React Native)
**Use Cases**: Page titles, section headers, hierarchy
**Features**: Multiple levels (h1-h6), variants, responsive sizing, `align` (`start`/`center`/`end`, both renderers); a `UiProvider` theme's heading scale draws on both
**Location**: `src/components/typography/Heading`
**Docs**: `src/components/typography/Heading/Heading.md`
**Native**: yes — `@12-apps/ui/typography/Heading` resolves to `Heading.native.tsx` under Metro (`role="heading"` + `aria-level`); `gradient` paints its first stop flat.

### Paragraph
**Purpose**: Body text paragraphs (web AND React Native)
**Use Cases**: Content text, descriptions, articles
**Features**: Size variants, leading control, text alignment; `wrapAnywhere` breaks a word wider than the column (an e-mail address) instead of widening the page, as native always does
**Location**: `src/components/typography/Paragraph`
**Docs**: `src/components/typography/Paragraph/Paragraph.md`
**Native**: yes — `@12-apps/ui/typography/Paragraph` resolves to `Paragraph.native.tsx` under Metro, on the same metrics.

### BreakAfter
**Purpose**: A text that may break after a mark (web AND React Native)
**Use Cases**: An id, a path or an operation name in a narrow column (`webhook.charge.refunded`), inside a `Text`
**Features**: `text` and `after` (`.`, `/`, `::`); draws no element of its own and adds no character, so what is copied is the text itself. Native wraps the text its own way
**Native**: yes
**Location**: `src/components/typography/BreakAfter`
**Docs**: `src/components/typography/BreakAfter/BreakAfter.md`

### InlineText
**Purpose**: Words that look like the text around them, but for what is given (web AND React Native)
**Use Cases**: A heavier word inside a link, whoever draws the link
**Features**: `weight`, `color` and `size`; each one left out is the one around, the font family always. Outside any `Text` native draws it as a `Text`
**Native**: yes
**Location**: `src/components/typography/InlineText`
**Docs**: `src/components/typography/InlineText/InlineText.md`

### KeepTogether
**Purpose**: A few words of a longer text held on one line (web AND React Native)
**Use Cases**: A name and its role (`Souza · DRIVER`), a number and its unit, a short `field: value`, inside a `Text`
**Features**: `from` and `container` hold only from a `Box container`'s width, in the words of `Box` `below`; `held={false}` lets go without unmounting, for a caller that measured no room. Words wider than the whole line wrap, never run past the edge. Native joins the words with no-break spaces
**Native**: yes
**Location**: `src/components/typography/KeepTogether`
**Docs**: `src/components/typography/KeepTogether/KeepTogether.md`

### Text
**Purpose**: Inline text with formatting
**Use Cases**: Labels, captions, body text, emphasis
**Features**: Size variants or a size in px for a screen read from afar (`size={88}`, rem on the web, dp on native) with `lineHeight` as a ratio, weights up to `extrabold` (800) and `black` (900), `truncate` (one line ending in an ellipsis, both renderers), `fitLine` (one line, whole: smaller only where its own size does not fit the box, never cut, both renderers), `balance` (no lone word on the last line: `text-wrap: balance` on a block of its own on the web, `as="span"` included; a no-op on native), `lines={n}` (at most n lines, the last ending in an ellipsis: a line clamp on the web, `numberOfLines` on native), `ink="light"`/`"dark"` (a role's fixed step in both modes), `ink="deep"` (a role's `main` with 22% black mixed in, held at the theme's contrast), `ink="disabled"` (the theme's ink for the words of a control that is off, with no contrast rule: only for those), `ink="darkAsTyped"` (`dark` with no contrast rule, only for a colour already on a screen that must not change), `ink="inverse"`/`"inverseDefault"` (the page's surface or ground colour, for text on a `Box bg="inverse"`: named rather than an `onTint` that guessed its ground, since a Text cannot see its box), `ink="onFill"` (a role's `contrastText`, for text on a `Box bg="primary"` or any role fill: dark on a light brand colour), `ink="onPage"` (a role held at 4.5:1 on the page's grounds, an active label) and `ink="onSolid"` (the ink on a `Box bgStep="solid"`, held at 4.5:1), `variant="overline"` (a section title: caption size, capitals, 0.04em tracking, semibold, unfaded), `variant="figure"` (a tile's number: 28px, bold, 1.1 line), `family="mono"` (a monospace font on any variant, only the family changes: a pairing code), weight, color, truncation, `align` (`start`/`center`/`end`, both renderers), `noWrap`, `tabularNums` and `tracking` (letter spacing in em), both renderers; `wrapAnywhere` (a word wider than its box breaks at any character: `overflow-wrap: anywhere` on the web, which also stops a long unbroken name widening its flex row; native already breaks it), or `wrapAnywhere="break-word"` (a word breaks only when it is wider than a whole line, and still counts in the min-content width a `Box basis="min-content"` starts at); `preserveLines` (the text's own line breaks and indentation, a payload or an address, long lines still wrapping; native always keeps them); `below` (the size the text takes while a `Box container` is narrower than a width: `below={{ width: 148, container: 'mesa-card', size: 12 }}`; a container query on the web, the box's measured width on native; no container, no change)
**Location**: `src/components/typography/Text`
**Docs**: `src/components/typography/Text/Text.md`

---

## Utility Components

General-purpose utility components.

### Icon
**Purpose**: One glyph on both renderers (web AND React Native)
**Use Cases**: Any glyph a ported component or a cross-platform screen draws
**Features**: `name` from `src/icons/glyphs.json` (84 built in), or `glyph` imported from `@12-apps/ui/icons/glyphs/<Name>`, `<Name>` being the `@mui/icons-material` name, except `ForkKnife`, which is MUI's `Restaurant` (328 of them, listed in `src/icons/glyphs.json` and `src/icons/importable-glyphs.json`; only the imported ones reach the bundle), `size` on the house scale or px, or `size="text"` for a glyph inside a sentence (it follows the text around it), `inline` for a sized glyph that sits on the line of a sentence, `color` from the palette, `label` for accessibility (`hoverTitle={false}` leaves out the web tooltip and keeps the name); `strokeWidth` for a line glyph (one whose own data has a width: the host's drawing, stroked and unfilled; a filled glyph ignores it); path data generated from `@mui/icons-material`; outlined device app glyphs (`PointOfSaleOutlined`, `PrintOutlined`, `ScaleOutlined`, `SoupKitchenOutlined`, `TvOutlined`, `DeliveryDiningOutlined`, `CreditCardOutlined`)
**Location**: `src/icons` (import path `@12-apps/ui/icons`; one glyph: `@12-apps/ui/icons/glyphs/<Name>`)
**Docs**: `src/icons/Icon.md`
**Glyphs for devices**: `TvOutlined`, `ScaleOutlined`, `PrintOutlined`, `CreditScoreOutlined`, `LocalAtmOutlined`, `DeliveryDiningOutlined`, `LocalDiningOutlined`, `LockOutlined`
**Native**: yes.

### useBreakpointDown / useBreakpointUp
**Purpose**: Ask whether the window is narrower than (or at least) one of the theme's breakpoints, on both renderers (web AND React Native)
**Use Cases**: A screen that changes its layout by window width without `mui/useMediaQuery` (web-only) — e.g. `useBreakpointDown('sm')` for a phone layout. A component that lays out by the space it is GIVEN uses `layout/Columns` instead
**Features**: `UiTheme.breakpoints` (MUI's `xs 0`, `sm 600`, `md 900`, `lg 1200`, `xl 1536`, overridable through `createUiTheme({ breakpoints })` or the host's MUI theme); MUI's `down` (strictly narrower) and `up` semantics; web `matchMedia`, native `useWindowDimensions`
**Location**: `src/provider/use-breakpoint.ts` (import path `@12-apps/ui/provider`); the table in `src/tokens/breakpoints.ts` (`@12-apps/ui/tokens`)
**Native**: yes.

### useUiColor
**Purpose**: Read ONE colour of the theme around as a value, on both renderers (web AND React Native)
**Use Cases**: A place that takes a colour string and no token — a browser `theme-color`, a canvas, an SVG attribute, a third-party widget — e.g. `useUiColor('background.default')`, `useUiColor('primary.main')`. A component's own colour prop still takes its token
**Features**: typed keys, the path in `UiTheme.palette`: `primary`/`secondary`/`success`/`warning`/`info`/`danger` with `.main`/`.light`/`.dark`/`.contrastText`, `text.*`, `background.*`, `divider`; the same value `useUiTheme().palette` holds, without loading the theme reader or builder; follows `ThemeScope`
**Location**: `src/provider/use-ui-color.ts` (import path `@12-apps/ui/provider`)
**Native**: yes.

### useCoarsePointer
**Purpose**: Ask whether the primary pointer is coarse (a finger), on both renderers (web AND React Native)
**Use Cases**: A tap floor a width cannot decide, a touch screen as wide as a desktop — e.g. `useBreakpointDown('md') || useCoarsePointer()`
**Features**: web `matchMedia('(pointer: coarse)')` with a change listener, `false` on a server render and where `matchMedia` is missing; native always `true`
**Location**: `src/provider/use-coarse-pointer.ts` (import path `@12-apps/ui/provider`)
**Native**: yes. Gaps in `src/provider/NATIVE-NOTES.md`.

### ThemeScope
**Purpose**: Draw one subtree with another theme, on both renderers (web AND React Native)
**Use Cases**: A part of a screen that keeps its own theme inside the page's — a TV's dark panel or a device mirror drawn in that device's theme — without a raw `mui/styles` `ThemeProvider` in the screen
**Features**: `<ThemeScope theme={…}>`; web: the host's built MUI `Theme` mounted as it is (component overrides and host keys such as `uiSurfaces` kept), or a `UiTheme`/its options built the way `UiProvider` builds them; the scoped theme REPLACES the outer one (no outer key, soft signal or component override leaks in); mounts with or without a theme above it; the innermost scope wins; `theme` also takes a function of the theme around, `theme={(outer) => ({ ...outer, palette: { ...outer.palette, … } })}`, which keeps the component overrides and host keys it spreads (`ThemeScopeOuter`: the MUI `Theme` on the web, the `UiTheme` on native; keep the function stable between renders); `useUiTheme` under it reads the scoped theme; web: the subtree's inherited ink and font are the scope's (`text.primary`, `typography.fontFamily`, on a `display: contents` wrapper, so it does not belong inside a `<p>` or a table row); not supported on web: a theme built with `cssVariables` (it paints with the page's CSS variables; a development warning says so), and `useColorScheme` under a scope reads and sets the page's colour scheme; native: a nested `UiProvider` (one context), `UiTheme` or options only
**Location**: `src/provider/ThemeScope.tsx` (import path `@12-apps/ui/provider`)
**Native**: yes. Gaps in `src/provider/NATIVE-NOTES.md`.

### AnimatedIcon
**Purpose**: Icons with animations
**Use Cases**: Interactive icons, loading indicators, state transitions
**Features**: Multiple animation types, customizable timing, trigger controls
**Native**: yes; gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/utility/AnimatedIcon`
**Docs**: `src/components/utility/AnimatedIcon/AnimatedIcon.md`

### AspectRatio
**Purpose**: Maintain aspect ratio for content
**Use Cases**: Responsive images, video embeds, media containers
**Features**: Common ratios, custom ratios, responsive
**Native**: yes
**Location**: `src/components/utility/AspectRatio`
**Docs**: `src/components/utility/AspectRatio/AspectRatio.md`

### InfiniteScroll
**Purpose**: Load more content on scroll
**Use Cases**: Feeds, long lists, pagination alternative
**Features**: Loading states, threshold control, reverse scroll
**Native**: yes. It is its own `ScrollView` and needs a bounded height; no `scrollableTarget`; more gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/utility/InfiniteScroll`
**Docs**: `src/components/utility/InfiniteScroll/InfiniteScroll.md`

### InstallPrompt
**Purpose**: Invite the user to install the app as a PWA
**Use Cases**: Storefronts, customer-facing apps, anything installable to a home screen
**Features**: Captures `beforeinstallprompt`, iOS Add to Home Screen fallback, dismissal memory, headless `usePwaInstall` hook
**Location**: `src/components/utility/InstallPrompt`
**Docs**: `src/components/utility/InstallPrompt/InstallPrompt.md`
**Native**: yes, and it renders nothing by design: a device runs the installed app; `usePwaInstall` and the capture helpers are inert (`NATIVE-NOTES.md`)

### Portal
**Purpose**: Render children outside parent DOM hierarchy
**Use Cases**: Modals, popovers, tooltips
**Features**: Custom container, z-index management
**Native**: yes
**Location**: `src/components/utility/Portal`
**Docs**: `src/components/utility/Portal/Portal.md`

### lazyComponent
**Purpose**: A component fetched on first draw, on web AND React Native: the portable replacement for `lazyRoute` (`@12-apps/app-shell/react`), which is web-only
**Use Cases**: A screen that must also run on a device and defers a heavy part (a mirror, a TV shell, a drawer) until it is drawn; anywhere `lazyRoute` or React's `lazy` would be reached for in a shared screen
**Features**: `lazyComponent(async () => ({ default: (await import('./x')).X }))`, typed `typeof lazy` like `lazyRoute`, Suspense-compatible; the web keeps `lazyRoute`'s stale-chunk recovery (one reload onto the current build through a `_fresh` URL, the fallback held meanwhile, a second failure inside 15 s and any ordinary error handed to the error boundary), sharing its guard so a tab spends one reload between the two; native is React's `lazy` alone, since Metro resolves the module from its one bundle
**Native**: yes
**Location**: `src/components/utility/lazyComponent`
**Docs**: `src/components/utility/lazyComponent/lazyComponent.md`

### copyText
**Purpose**: Puts a text on the clipboard and answers whether it got there (web AND React Native)
**Use Cases**: A copy button of a screen's own: a link, a code, a key; instead of a screen calling `navigator.clipboard`
**Features**: `copyText(text)` → `true` once copied, `false` when the browser refuses or the web page has no clipboard, any other error thrown; draws nothing, so the caller owns the button and its words; `Code` and `CodeEditor` copy through it
**Native**: yes
**Location**: `src/components/utility/copyText`
**Docs**: `src/components/utility/copyText/copyText.md`

### Storage
**Purpose**: The small values a screen keeps across reloads, read synchronously at mount (web AND React Native)
**Use Cases**: The last answer a screen read, kept so a reload with no network still draws it; a choice the person made; instead of a screen reading `localStorage`
**Features**: `useStorage()` → `{ getItem, setItem, removeItem, subscribe }`, synchronous, never throws (a refusing store reads `null` and writes nothing); its `subscribe(key, onChange)` follows a key, another tab's writes included on the web, and feeds `useSyncExternalStore`; `StorageProvider binding={…}` for the host's own store; web default `localStorage`, native default a process-lifetime map
**Native**: yes
**Location**: `src/components/utility/Storage`
**Docs**: `src/components/utility/Storage/Storage.md`

### Draggable
**Purpose**: A box held over the page that a person can drag, kept inside the screen (web AND React Native)
**Use Cases**: A floating round button a person moves to the other side, a tab on the screen's edge, instead of pointer listeners and `position: fixed` in the app
**Features**: `spot` (shares of the screen: held by an edge at an `x` of 0 or 1, `'center'`, with or without a `y`), `size`, `onDrop` (where it was let go; left out, nothing drags it), `foot`, `margin`, `sideGap`, `draggedSize` and `children({ dragging })` for another shape while dragged, `pressThrough`, `direction`, `gap`, `lifted`, `zIndex`; a press that does not travel is a tap of what is inside, the click a drag ends with is swallowed, and a quick flick off a small box drags it; no role, name or tab stop of its own; web: `position: fixed` where it is written, in the dynamic viewport; native: absolute in the screen's root view, inside the safe area
**Native**: yes
**Location**: `src/components/utility/Draggable`
**Docs**: `src/components/utility/Draggable/Draggable.md`

### FixedLayer
**Purpose**: A layer held to an edge of the screen (bottom, or top) while the page scrolls under it, above the content and under every Dialog and toast, taking no room (web AND React Native)
**Use Cases**: A floating undo receipt or action bar, a notice held to the top, instead of `position: fixed` with a hand-picked z-index plus a spacer
**Features**: `surface` (the colour it paints edge to edge, safe-area strip included), `edge` (`bottom`/`top`, with that edge's safe-area inset; a bottom layer in `AppFrame.Column` stands on the docked bar through `--app-bottom-inset`), `width` (`column`: the content box it is written in, followed as it resizes; `screen`), `layer` (`appBar`; `modal`: level with a Dialog), `disablePortal` (web: drawn in place), `margin` (a card off the edge: room outside its box at the held edge and both sides, where the page takes the taps), `onHeightChange`, `label` (a named region); `fixedLayerRoom(edge)` is the CSS length the page pads its end with so the last row is never hidden; web: portalled to `document.body` through `Portal`, `position: fixed` at `zIndex.appBar`, `data-ui-overlay`; native: absolute in the screen's root view, height from `onLayout`
**Native**: yes
**Location**: `src/components/utility/FixedLayer`
**Docs**: `src/components/utility/FixedLayer/FixedLayer.md`

### PullRefresh
**Purpose**: Pull the page down to refresh it (web AND React Native)
**Use Cases**: An installed web app, which has no reload button; a list on a device
**Features**: `refreshing` (controlled) and `onRefresh`, `enabled`, `labels`; web: a chip under the finger, `tracker`, `thresholdPx` and `canStart` from the host, `offsetTop`, `zIndex`; native: the platform's own refresh control, taken by the outermost `ScrollArea`, `Screen`, `AppFrame.Main` or `InfiniteScroll` inside; `PullRefreshIndicator` is the chip alone
**Native**: yes
**Location**: `src/components/utility/PullRefresh`
**Docs**: `src/components/utility/PullRefresh/PullRefresh.md`

### TopLayer
**Purpose**: A full-screen layer above every stacked panel, held sheet and their menus, on the web and on a device
**Use Cases**: A camera viewfinder or any surface that must cover the screen whatever opened it, instead of `Portal` to `document.body` plus a window key listener
**Features**: `open`, `onClose`, `label` (a named modal dialog), `initialFocusRef`, `closeOnEscape`; web: portalled to `document.body` at `stackedOverlayZIndex` plus one stack step, Escape consumed at the window's capture phase; native: a `Modal` closed by Escape or Back; `useEscapeKey(onEscape, { active, ignoreInsideDialog })` for a pane that sits in a screen
**Native**: yes
**Location**: `src/components/utility/TopLayer`
**Docs**: `src/components/utility/TopLayer/TopLayer.md`

### Transition
**Purpose**: Animated transitions for component state
**Use Cases**: Show/hide animations, route transitions, state changes
**Features**: Multiple animation types, timing control, callbacks
**Native**: yes; gaps in `NATIVE-NOTES.md`.
**Location**: `src/components/utility/Transition`
**Docs**: `src/components/utility/Transition/Transition.md`

### VirtualList
**Purpose**: Efficiently render large lists
**Use Cases**: Long lists, data tables, performance optimization
**Features**: Window virtualization, dynamic heights, scroll restoration
**Location**: `src/components/utility/VirtualList`
**Docs**: `src/components/utility/VirtualList/VirtualList.md`

### VisuallyHidden
**Purpose**: Text a screen reader hears and the screen does not draw
**Use Cases**: The unit of a bare number ("3" shown, "3 devices" read), the name of an icon-only state, a description for `aria-describedby`
**Features**: The clip pattern on the web (never `display: none`), a one-point transparent `Text` out of the flow on native
**Native**: yes
**Location**: `src/components/utility/VisuallyHidden`
**Docs**: `src/components/utility/VisuallyHidden/VisuallyHidden.md`

### WorkflowStep
**Purpose**: Display workflow and process steps
**Use Cases**: Process visualization, workflow builders, step indicators
**Features**: Status indicators, connections, custom content
**Location**: `src/components/utility/WorkflowStep`
**Docs**: `src/components/utility/WorkflowStep/WorkflowStep.md`
**Native**: yes (gaps in `NATIVE-NOTES.md`)

---

## Usage Guidelines

### Before Creating a New Component

1. **Search this catalog** - Check if a similar component already exists
2. **Check for extensibility** - Many components accept custom props and can be extended
3. **Review component stories** - Look at Storybook examples to see full capabilities
4. **Consider composition** - Can you combine existing components?
5. **Read the component's `.md` file** - Each component has detailed documentation

### Reusing Components

```tsx
// Good: Reuse existing components
import { Button, Card, Badge } from '@app-services-monitoring/ui';

// Bad: Creating redundant components
// Don't create "StatusButton" when Button has variant props
// Don't create "InfoCard" when Card can be styled
```

### Extending Components

```tsx
// Good: Extend with composition
const CustomCard = ({ children, ...props }) => (
  <Card {...props}>
    <CardHeader>Custom Header</CardHeader>
    {children}
  </Card>
);

// Consider: Does this need to be a new component?
// Or can the parent just compose Card + CardHeader?
```

### Component Selection Quick Reference

| Need | Use This Component | Alternative |
|------|-------------------|-------------|
| Display notifications | Alert, Toast, Sonner | Banner (page-wide) |
| User input text | Input | Textarea (multi-line) |
| Select from list | Select, Autocomplete | RadioGroup (few options) |
| A filter with the phone's own picker | NativeSelect | Select |
| Display data table | Table | DataGrid (advanced features) |
| Show progress | Progress | Stepper (multi-step) |
| Navigation | NavigationMenu, Tabs, SectionNav | Breadcrumbs (hierarchy) |
| Modal dialog | Dialog, Modal | Sheet (side panel) |
| Display code | Code | CodeEditor (editable) |
| Load more items | InfiniteScroll | Pagination |
| File upload | UploadButton | Input (type="file") |
| File upload from your own control (a tile, a menu item) | FilePicker + the control | UploadButton drawn over a custom face |
| Scan a QR or a barcode with the camera | QrCamera | — |
| Play a YouTube video on the page | VideoEmbed | — |
| Play a muted, looping picture or video nobody touches | MediaStage | VideoEmbed (sound, controls) |
| Preview an e-mail or another HTML document | HtmlFrame | — |
| Photo upload in progress | UploadProgress (at the photo) + FormHold | Button `progress` (the action that waits) |
| Async data states | AsyncStateContainer | LoadingState, ErrorState, EmptyState |
| Settings screen | SettingCard, SettingToggle in a SettingGrid | SettingGroup (one subject, main switch) |
| Whole number entry | NumberField | Input (free text) |

### Colour Roles from `@12-apps/ui/tokens`

Before tinting a colour by hand, check for a role. Each reads the theme, and a
host can replace it through the theme key named here:

| Need | Use | Host override |
|------|-----|---------------|
| A ground below the page, a card on it, the card's border there | `surfaces(theme)` → `{ sunken, raised, borderOnSunken }` | `theme.uiSurfaces` |
| A soft background for `success` / `warning` / `error` / `info` | `softSignal(theme, signal)` (opaque) | `theme.uiSoftSignal` |
| A colour with no palette role (data-viz, map, social brand…) | `uiInk(theme)` | `theme.uiInk` |
| A neutral by purpose (track, muted, inverse surface…) | `neutralTones(theme)` | the palette's grey ramp |

Defaults and rules: `components-guidelines.md` › *Surface and soft-signal roles*.

### Component Documentation

Each component includes comprehensive documentation located in its respective directory. The **Docs** field for each component above shows the exact path to its detailed documentation file.

Documentation files include:
- **`ComponentName.md`** - Detailed documentation (path shown in **Docs** field above)
- **`ComponentName.tsx`** - Implementation
- **`ComponentName.types.ts`** - TypeScript types
- **`ComponentName.stories.tsx`** - Visual examples in Storybook
- **`ComponentName.test.stories.tsx`** - Interaction tests

**Example**: For the Alert component, find documentation at `packages/ui/src/components/data-display/Alert/Alert.md`

### Getting Help

1. **Storybook** - Run `pnpm dev` to browse all components with live examples
2. **Type Definitions** - Check `.types.ts` files for available props
3. **Tests** - Read `.test.stories.tsx` for usage examples
4. **Documentation** - Read `.md` files for detailed guides

---

## Component Count Summary

- **Data Display**: 27 components
- **Feedback**: 6 components
- **Form**: 25 components
- **Layout**: 16 components
- **Media**: 1 component
- **Navigation**: 8 components
- **Typography**: 5 components
- **Utility**: 8 components

**Total**: 95 components available for reuse

---

**Last Updated**: 2026-09-27
**Version**: 1.2.0

> **Note**: This catalog is auto-generated from the component directory structure. Always verify component availability by checking the actual source files and Storybook.
