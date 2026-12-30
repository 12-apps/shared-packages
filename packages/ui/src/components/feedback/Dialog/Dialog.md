# Dialog Component

## Overview

The Dialog component provides a powerful, flexible modal dialog system with multiple variants, advanced styling options, and comprehensive accessibility features. It includes support for glass morphism effects, fullscreen and drawer modes, and comes with composable sub-components for header, content, and actions.

## Features

- **Multiple Variants**: Default, glass, fullscreen, drawer, bottom-sheet, and the width-aware side-panel
- **Flexible Sizing**: Five size options (xs, sm, md, lg, xl)
- **Composable Architecture**: Separate DialogHeader, DialogContent, and DialogActions components
- **Padded By Default**: Raw children (no DialogContent/DialogActions) get comfortable body padding automatically; composed dialogs keep managing their own spacing — including when the slot arrives through a fragment or from inside your own component (see [Body padding](#body-padding))
- **Advanced Styling**: Glass morphism, gradient backgrounds, glow, and pulse effects
- **Persistent Mode**: Prevent dismissal via backdrop click or escape key
- **Customizable Border Radius**: Five border radius options (none, sm, md, lg, xl)
- **Optional Backdrop**: Can be disabled for custom overlay behavior
- **Close Button**: Optional close button in header
- **Full Accessibility**: ARIA attributes, keyboard navigation, and focus management
- **Theme Integration**: Material-UI theming with custom color support

## Props

### Dialog Component Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `open` | `boolean` | (required) | Controls dialog visibility |
| `onClose` | `() => void` | `undefined` | Callback when dialog is closed |
| `variant` | `'default' \| 'glass' \| 'fullscreen' \| 'drawer' \| 'bottom-sheet' \| 'side-panel'` | `'default'` | Visual style variant of the dialog; `side-panel` picks its shape by width (see [Side panel](#side-panel-adr-0369)) |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Dialog size (xs: 400px, sm: 600px, md: 800px, lg: 1000px, xl: 1200px) |
| `title` | `ReactNode` | `undefined` | Dialog title content |
| `description` | `string` | `undefined` | Dialog subtitle/description text |
| `showCloseButton` | `boolean` | `true` | Whether to show close button in header |
| `closeLabel` | `string` | `close` | The close button's accessible name; a host passes `CHROME_COPY[locale].closePanel` |
| `backdrop` | `boolean` | `true` | Whether to show backdrop overlay |
| `persistent` | `boolean` | `false` | If true, prevents dismissal via backdrop or escape key |
| `glass` | `boolean` | `false` | Enables glass morphism effect with backdrop blur |
| `gradient` | `boolean` | `false` | Enables gradient background |
| `glow` | `boolean` | `false` | Adds glowing shadow effect |
| `pulse` | `boolean` | `false` | Adds pulsing animation effect |
| `borderRadius` | `'none' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'lg'` | Border radius size |
| `placement` | `DialogPlacement` | `undefined` | Places the paper by the window's width: `placeByWidth()` of `@12-apps/ui/dialog-placement` (see [Placement by width](#placement-by-width)) |
| `children` | `ReactNode` | (required) | Dialog content |
| `dataTestId` | `string` | `undefined` | Custom test ID for testing |

### DialogHeader Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `title` | `ReactNode` | `undefined` | Header title content |
| `subtitle` | `ReactNode` | `undefined` | Header subtitle content |
| `showCloseButton` | `boolean` | `true` | Whether to show close button |
| `closeLabel` | `string` | `close` | The close button's accessible name; a host passes `CHROME_COPY[locale].closePanel` |
| `onClose` | `() => void` | `undefined` | Callback when close button is clicked |
| `children` | `ReactNode` | `undefined` | Custom header content (overrides title/subtitle) |
| `dataTestId` | `string` | `undefined` | Custom test ID for testing |

### DialogContent Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `children` | `ReactNode` | (required) | Content to display in dialog body |
| `dividers` | `boolean` | `false` | Whether to show top and bottom dividers |
| `dense` | `boolean` | `false` | Use reduced padding for compact layouts |
| `dataTestId` | `string` | `undefined` | Custom test ID for testing |

### DialogActions Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `children` | `ReactNode` | (required) | Action buttons or elements |
| `alignment` | `'left' \| 'center' \| 'right' \| 'space-between'` | `'right'` | Alignment of action buttons |
| `spacing` | `number` | `1` | Gap spacing between buttons |
| `dataTestId` | `string` | `undefined` | Custom test ID for testing |

## Usage

### Basic Dialog

```tsx
import { Dialog, DialogContent, DialogActions, Button } from '@procurement/ui';

function BasicDialog() {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Dialog</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Basic Dialog"
        description="This is a simple dialog example"
      >
        <DialogContent>
          <p>Dialog content goes here.</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => setOpen(false)}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
```

### Glass Morphism Effect

```tsx
<Dialog
  open={open}
  onClose={() => setOpen(false)}
  variant="glass"
  title="Glass Effect Dialog"
  glass
>
  <DialogContent>
    <p>Beautiful glass morphism with backdrop blur.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Close</Button>
  </DialogActions>
</Dialog>
```

### Fullscreen Dialog

```tsx
<Dialog
  open={open}
  onClose={() => setOpen(false)}
  variant="fullscreen"
  title="Fullscreen Mode"
  description="Dialog takes up entire viewport"
>
  <DialogContent>
    <p>Fullscreen dialog content with lots of space.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Close</Button>
  </DialogActions>
</Dialog>
```

### Drawer Dialog

```tsx
<Dialog
  open={open}
  onClose={() => setOpen(false)}
  variant="drawer"
  title="Drawer Panel"
  size="md"
>
  <DialogContent>
    <p>Slides in from the right side.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Close</Button>
  </DialogActions>
</Dialog>
```

### Persistent Dialog

```tsx
<Dialog
  open={open}
  onClose={() => setOpen(false)}
  title="Confirm Action"
  persistent
>
  <DialogContent>
    <p>This dialog cannot be dismissed by clicking the backdrop or pressing escape.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Cancel</Button>
    <Button variant="contained" color="error" onClick={handleDelete}>
      Delete
    </Button>
  </DialogActions>
</Dialog>
```

### With Glow and Pulse Effects

```tsx
<Dialog
  open={open}
  onClose={() => setOpen(false)}
  title="Attention Required"
  glow
  pulse
  variant="default"
>
  <DialogContent>
    <p>Important message with visual effects.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Acknowledge</Button>
  </DialogActions>
</Dialog>
```

### Custom Header

```tsx
<Dialog open={open} onClose={() => setOpen(false)}>
  <DialogHeader>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <Avatar>JD</Avatar>
      <Box>
        <Typography variant="h6">Custom Header</Typography>
        <Typography variant="caption">With custom layout</Typography>
      </Box>
    </Box>
  </DialogHeader>
  <DialogContent>
    <p>Dialog with custom header content.</p>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setOpen(false)}>Close</Button>
  </DialogActions>
</Dialog>
```

### Different Sizes

```tsx
// Extra Small
<Dialog open={open} onClose={handleClose} title="XS Dialog" size="xs">
  <DialogContent>Compact dialog (400px)</DialogContent>
</Dialog>

// Small
<Dialog open={open} onClose={handleClose} title="SM Dialog" size="sm">
  <DialogContent>Small dialog (600px)</DialogContent>
</Dialog>

// Medium (default)
<Dialog open={open} onClose={handleClose} title="MD Dialog" size="md">
  <DialogContent>Medium dialog (800px)</DialogContent>
</Dialog>

// Large
<Dialog open={open} onClose={handleClose} title="LG Dialog" size="lg">
  <DialogContent>Large dialog (1000px)</DialogContent>
</Dialog>

// Extra Large
<Dialog open={open} onClose={handleClose} title="XL Dialog" size="xl">
  <DialogContent>Extra large dialog (1200px)</DialogContent>
</Dialog>
```

### Form Dialog

```tsx
function FormDialog() {
  const [open, setOpen] = React.useState(false);
  const [formData, setFormData] = React.useState({ name: '', email: '' });

  const handleSubmit = () => {
    console.log('Submitting:', formData);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="User Information"
      description="Please fill in your details"
    >
      <DialogContent dividers>
        <TextField
          label="Name"
          fullWidth
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          sx={{ mb: 2 }}
        />
        <TextField
          label="Email"
          fullWidth
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
        />
      </DialogContent>
      <DialogActions alignment="space-between">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="contained" onClick={handleSubmit}>
          Submit
        </Button>
      </DialogActions>
    </Dialog>
  );
}
```

## Variants

### Default
Standard dialog with Material-UI paper background and elevation.

### Glass
Glass morphism effect with backdrop blur, semi-transparent background, and subtle border.

### Fullscreen
Full viewport dialog that takes up the entire screen, useful for complex forms or detailed views.

### Drawer
Slides in from the right side of the screen, similar to a side panel or drawer.

## Accessibility

The Dialog component implements comprehensive accessibility features:

- **ARIA Roles**: Uses `role="dialog"` with proper ARIA attributes (the `default`,
  `glass` and `fullscreen` variants; the `drawer` variant does not — see below)
- **ARIA Labels**: Proper labeling for title (`aria-labelledby`) and description (`aria-describedby`)
- **Focus Management** (FUT-2696):
  - Focus is trapped within dialog when open
  - Focus returns to trigger element when closed
  - On open, focus moves to the first drawn, enabled, tabbable descendant of the
    `role="dialog"` paper — or, when the paper holds nothing focusable, to the
    paper itself (`tabIndex={-1}`). This is NOT where MUI's own `FocusTrap`
    would otherwise park it: left alone, `FocusTrap` focuses its root, which
    for MUI's `Dialog` is `.MuiDialog-container` — the wrapper AROUND the
    paper, and so outside the element a screen reader announces as the
    dialog. `Dialog.tsx` corrects this itself, off `TransitionProps.onEntered`
    (see `Dialog.focus.ts`), rather than relying on MUI's default.
  - A caller's own `autoFocus` on a field inside the dialog keeps winning:
    React applies it synchronously on mount, before `FocusTrap` or this fix
    ever runs, so by the time either would move focus, it is already inside
    the dialog and both back off.
  - The `drawer` variant gets the same first-tabbable behaviour, but its
    paper carries no `role="dialog"` — MUI's `Drawer` sets no `role` on it at
    all, unlike `Dialog`'s paper — and there is no `.MuiDrawer-container`
    wrapper either: `Slide` wraps the drawer's paper directly, so it IS
    `FocusTrap`'s own root and was never reachable only from outside it the
    way `.MuiDialog-container` was. The drawer therefore never had this bug;
    the same fix on it only saves a caller an extra Tab press to reach the
    panel's first control.
- **Keyboard Navigation**:
  - `Escape` - Closes dialog (unless persistent mode is enabled)
  - `Tab` - Navigates between focusable elements
  - `Shift + Tab` - Reverse navigation
- **Screen Reader Support**: Announces dialog opening and closing
- **Backdrop Click**: Can be disabled via `persistent` prop for better UX

## Styling

The Dialog component uses Material-UI theming and supports:

- Theme-aware colors and backgrounds
- Responsive design that adapts to viewport size
- Custom border radius configurations
- Glass morphism with backdrop blur
- Gradient backgrounds
- Glow effects using box-shadow
- Pulse animations with keyframes
- Smooth transitions for all interactive states

## Best Practices

1. **Use appropriate variants**: Choose variant based on context (default for most cases, fullscreen for complex content, drawer for side panels)
2. **Keep titles concise**: Dialog titles should be clear and brief
3. **Use persistent mode sparingly**: Only for critical actions that require user confirmation
4. **Provide clear actions**: Always include clear primary and secondary actions
5. **Consider mobile**: Test dialog responsiveness on mobile devices
6. **Avoid nesting dialogs**: Don't open dialogs from within dialogs
7. **Focus management**: Ensure proper focus handling for keyboard users
8. **Loading states**: Show loading indicators for async operations in dialogs

## Testing

### Test IDs

| Test ID | Element | Description |
|---------|---------|-------------|
| `dialog` | Dialog container | Main dialog wrapper (Paper or Drawer component) |
| `dialog-title` | Dialog title | Header title section |
| `dialog-content` | Dialog content | Dialog body content area |
| `dialog-actions` | Dialog actions | Footer actions container |
| `dialog-close` | Close button | Close button in header (when showCloseButton is true) |

Custom test IDs can be provided via the `dataTestId` prop:
```typescript
<Dialog dataTestId="custom-dialog" />
// Results in: custom-dialog, custom-dialog-title, custom-dialog-content, custom-dialog-actions, custom-dialog-close
```

The `dataTestId` prop can also be passed to individual sub-components:
```typescript
<DialogHeader dataTestId="header" />
<DialogContent dataTestId="content" />
<DialogActions dataTestId="actions" />
```

### Testing Best Practices

**Wait for Dialog to Open:**
```typescript
const dialog = await canvas.findByTestId('dialog');
expect(dialog).toBeInTheDocument();
```

**Test Close Interaction:**
```typescript
const closeButton = await canvas.findByTestId('dialog-close');
await userEvent.click(closeButton);
expect(onClose).toHaveBeenCalled();
```

**Test Actions:**
```typescript
const actions = await canvas.findByTestId('dialog-actions');
const confirmButton = within(actions).getByRole('button', { name: /confirm/i });
await userEvent.click(confirmButton);
expect(handleConfirm).toHaveBeenCalled();
```

**Test Backdrop Click:**
```typescript
// For non-persistent dialogs
const backdrop = document.querySelector('.MuiBackdrop-root');
await userEvent.click(backdrop);
expect(onClose).toHaveBeenCalled();

// For persistent dialogs
await userEvent.click(backdrop);
expect(onClose).not.toHaveBeenCalled();
```

**Test Keyboard Navigation:**
```typescript
await userEvent.keyboard('{Escape}');
expect(onClose).toHaveBeenCalled();

await userEvent.keyboard('{Tab}');
expect(document.activeElement).toBe(firstFocusableElement);
```

**Test Focus Management:**
```typescript
const dialog = await canvas.findByTestId('dialog');
const firstButton = within(dialog).getAllByRole('button')[0];
expect(document.activeElement).toBe(firstButton);
```

### Common Test Scenarios

1. **Dialog Opens and Closes** - Verify open prop controls visibility
2. **Close Button Functionality** - Test close button triggers onClose callback
3. **Backdrop Dismiss** - Test clicking backdrop closes dialog (when not persistent)
4. **Persistent Mode** - Verify persistent dialog cannot be dismissed via backdrop/escape
5. **Keyboard Navigation** - Test escape key closes dialog
6. **Focus Trap** - Verify focus stays within dialog when open
7. **Multiple Variants** - Test all variants render correctly (default, glass, fullscreen, drawer)
8. **Size Variations** - Test all size options
9. **Custom Actions** - Verify action buttons work correctly
10. **Form Submission** - Test form dialogs handle submit/cancel properly
11. **Accessibility** - Verify ARIA attributes are present and correct
12. **Visual Effects** - Test glow and pulse effects render without errors

### Example Test

```typescript
import { render, screen, within, userEvent } from '@testing-library/react';
import { Dialog, DialogContent, DialogActions } from './Dialog';

describe('Dialog Component', () => {
  it('should open and close dialog', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open={false} onClose={onClose} title="Test Dialog">
        <DialogContent>Content</DialogContent>
      </Dialog>
    );

    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();

    rerender(
      <Dialog open={true} onClose={onClose} title="Test Dialog">
        <DialogContent>Content</DialogContent>
      </Dialog>
    );

    const dialog = await screen.findByTestId('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByTestId('dialog-title')).toHaveTextContent('Test Dialog');
  });

  it('should call onClose when close button is clicked', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open={true} onClose={onClose} title="Test Dialog">
        <DialogContent>Content</DialogContent>
      </Dialog>
    );

    const closeButton = await screen.findByTestId('dialog-close');
    await userEvent.click(closeButton);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should not close persistent dialog on backdrop click', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open={true} onClose={onClose} title="Test Dialog" persistent>
        <DialogContent>Content</DialogContent>
      </Dialog>
    );

    const backdrop = document.querySelector('.MuiBackdrop-root');
    await userEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should render custom actions', async () => {
    const handleConfirm = vi.fn();
    render(
      <Dialog open={true} title="Confirm Action">
        <DialogContent>Are you sure?</DialogContent>
        <DialogActions>
          <Button onClick={handleConfirm}>Confirm</Button>
        </DialogActions>
      </Dialog>
    );

    const actions = await screen.findByTestId('dialog-actions');
    const confirmButton = within(actions).getByRole('button', { name: /confirm/i });
    await userEvent.click(confirmButton);
    expect(handleConfirm).toHaveBeenCalled();
  });
});
```

## Body padding

A dialog handed raw children pads them for you (24px sides, comfortable top and
bottom). A dialog handed `DialogContent` / `DialogActions` does not — those
slots pay their own spacing, and the paper is a flex column that wants them as
its DIRECT children, so that a `DialogContent` is the thing that scrolls and a
`DialogActions` stays pinned under it.

**It does not matter how the slot reaches the dialog.** All four of these are
"manages its own spacing":

```tsx
<Dialog open>                        {/* the slot itself */}
  <DialogContent>…</DialogContent>
</Dialog>

<Dialog open>                        {/* grouped in a fragment */}
  <>
    <DialogContent>…</DialogContent>
    <DialogActions>…</DialogActions>
  </>
</Dialog>

<Dialog open><Body /></Dialog>       {/* Body renders a DialogContent */}
<Dialog open><Footer /></Dialog>     {/* Footer renders a DialogActions */}
```

The last two are the ones worth knowing about. Splitting a long dialog's body or
footer into its own component is an ordinary refactor — the size gates push you
toward it — and React cannot tell what a component renders until it has rendered
it. The dialog therefore settles the question in CSS (`:has()`), one step later,
where the answer exists: a wrapper that turns out to hold a slot generates no box
(`display: contents`), so its padding never applies and its children land in the
paper's column as if it were not there.

A `DialogContent` genuinely nested inside your own markup (`<div><DialogContent/></div>`)
is that div's content, not the dialog's slot, and stays padded. If you want the
slot behaviour, make it a direct child.

## Related Components

- **AlertDialog** - Simplified dialog for alerts and confirmations
- **Drawer** - Side panel component (used internally for drawer variant)
- **Modal** - Lower-level modal component
- **Popover** - Lightweight overlay for contextual content
- **Sheet** - Bottom sheet component for mobile-first experiences

## Side panel (ADR 0369)

`variant="side-panel"` is the one overlay a staff screen opens on a computer
and on a phone alike, and the screen does not pick the shape: the component
reads the width itself (`theme.breakpoints.up('md')` on the web,
`useWindowDimensions()` on native, both 900px), so a screen passes one variant
and stays portable (ADR 0369 decision 4).

- **From 900px:** the `drawer` panel as it is — right edge, full height, as
  wide as `size` (400px at `xs`, ADR 0369's width), over the veil. Its content
  scrolls inside it.
- **Below 900px:** a bottom sheet, edge to edge, rounded at the top corners
  only (the dialog's `borderRadius`, `lg` by default), with a grip (5 × 0.5
  spacing units in the divider colour, kitchen-display's `SheetGrip`). It grows
  to `spacing(6)` short of the top and scrolls past it. On the web its bottom
  clears the home indicator (`env(safe-area-inset-bottom)`); on native see
  `NATIVE-NOTES.md`.
- **Both:** the paper is `role="dialog"` with `aria-modal`, named by a string
  `title`; initial focus lands inside it (`focusDialogOnEntered`); it opens
  above a held sheet like the `drawer` variant; the header and its close
  button behave as in every variant, with the caller's `closeLabel`;
  `persistent`, Escape and the veil behave as in `drawer`.

The `drawer` and `bottom-sheet` variants are unchanged; `side-panel` is new.

```tsx
<Dialog open={open} variant="side-panel" size="xs" title={copy.title}
  closeLabel={copy.close} onClose={onClose}>
  <DialogContent>{body}</DialogContent>
  <DialogActions>{actions}</DialogActions>
</Dialog>
```

## Bottom-anchored confirmation surface

`variant="bottom-sheet"` uses the default dialog paper at the bottom of the
viewport. Its height follows the content. It is a modal surface, not a draggable
sheet; no swipe-to-dismiss is implied.

| width | the paper |
|---|---|
| below 600px (the theme's `sm`) | flush with the side and bottom edges, full width at any `size`, top corners rounded by `borderRadius`, bottom corners square, the bottom safe area padded inside it |
| from 600px | an inset card: width capped by `size`, the themed margin and all four corners |

Below 600px on the web, the paper's margins (a shorthand such as `m: 1`
included), `width`, `maxWidth` and bottom corners win over a caller's plain paper
`sx`; its `maxHeight`, top corners and padding stay the caller's (a caller's
bottom padding, in any form, replaces the safe-area padding). A caller's
`borderRadius` rounds the top only: the bottom corners stay square. With
`scroll="body"` the sheet stands on the foot the same way, 16px short of the top,
and one taller than the window scrolls with the page. Native reads
`useWindowDimensions()`, takes the inset from the host's `SafeAreaProvider` (0
without one) and lets the caller's `style` win: its `borderRadius` shorthand
rounds the top and leaves the bottom corners square, and only a named bottom
corner (`borderBottomLeftRadius`, `borderBottomRightRadius`) rounds them.

It shares the existing modal lifecycle, focus handling, backdrop/Escape or
native Back dismissal, `persistent`, title, content and action slots. Native
keyboard overlap lifts the bottom edge by the overlap (plus the dialog margin on
the inset card), keeping the body scrollable and action slot visible. Put vertically
stacked full-width actions in shared layout components inside `DialogContent`
or `DialogActions`; the variant does not reorder or resize caller actions.

```tsx
<Dialog open={open} variant="bottom-sheet" size="xs" title="End session?"
  showCloseButton={false} onClose={onClose}>
  <DialogContent>Save the completed work before leaving.</DialogContent>
  <DialogActions>{actions}</DialogActions>
</Dialog>
```

### Over a held sheet

A `controlled` `Sheet` (every `UsableModal` phone sheet) stays open and may sit
above `zIndex.modal`. A `Dialog` a host opens from it (a change dialog, a reason
picker) reads the computed z-index of every held sheet on screen
(`data-held-sheet`) when it opens and takes one above the highest, inline, the
same way `AlertDialog` does (shared `useStyleAboveHeldSheets`). Both the modal
and the `drawer` variant do it: the drawer opens at `zIndex.drawer`, below the
modal, so a right panel opened from a sheet would otherwise hit the same bug.
With no held sheet at or above its level nothing changes, and a theme that
already puts the dialog higher is left alone (FUT-4748).

## Placement by width

```tsx
import { placeByWidth } from '@12-apps/ui/dialog-placement';

<Dialog open={open} onClose={onClose} showCloseButton={false}
  placement={placeByWidth({ topOffset: 'var(--notice-height, 0px)', endWidth: 420 })}>
  <DialogContent>{body}</DialogContent>
  <DialogActions>{actions}</DialogActions>
</Dialog>
```

| window width | the paper |
|---|---|
| under 390px | the screen, square |
| 390 to 899px | a sheet at the foot, full width, as tall as its content up to 90% of the height, with the dialog's `borderRadius` on its top corners |
| from 900px | a panel on the end edge, full height, square |

- The paper stands on the page's ground (`background.default`), not the paper colour.
- `topOffset` stays free above it at every width, for what the host pins there.
  A number is px (written in rem); a string is any CSS length. A `var()` must
  resolve to a length with a unit (`0px`, not `0`), or the browser drops the
  height. Native takes dp.
- `endWidth` is the panel's width from 900px, written the same way. Left out,
  the panel is as wide as its content, so give the content a width.
- A `DialogContent` scrolls and `DialogActions` stays at the foot. A body with
  no `DialogContent` scrolls the whole paper, its actions after it, unless a
  child of its own scrolls (`overflow-y: auto`, `flex: 1 1 auto`).
- On web the paper does not clear the bottom safe area: the footer's owner pads
  it (`env(safe-area-inset-bottom)`). Native clears it itself.
- It is still the modal dialog: the fade, focus, Escape, the veil, `persistent`
  and the page's scroll lock are unchanged. It takes `scroll="paper"`, MUI's
  default. `size` and the margins of the centred paper no longer apply.
  `drawer` and `side-panel` place themselves and ignore it.
- Its sizes, margins, corners and ground are media rules on the paper: a
  caller's own `PaperProps.sx` still wins, but a plain (unqueried) key there
  does not beat a key a range sets, so override inside a media query.
- Pass what `placeByWidth` returns as it is. A function of your own around it
  drops what `Dialog` reads from it, and on the web is a type error.
- It comes from its own entry, so a `Dialog` that does not ask carries none of it.

### Two columns, and a footer that folds

```tsx
import { DIALOG_COLUMN, placeByWidth } from '@12-apps/ui/dialog-placement';

<Dialog open={open} onClose={onClose} showCloseButton={false}
  placement={placeByWidth({ columns: { media: 340, content: 420, wideMedia: 440 }, footerHidden: looking })}>
  <Box {...DIALOG_COLUMN.close}><CloseButton /></Box>
  <Box {...DIALOG_COLUMN.media} sx={{ overflowY: 'auto' }}>{photo}</Box>
  <Box {...DIALOG_COLUMN.content} sx={{ display: 'flex', flexDirection: 'column' }}>{choices}</Box>
  <DialogActions>{actions}</DialogActions>
</Dialog>
```

- From 900px `columns` sets two columns side by side: the one named `media`,
  with the footer (`DialogActions`) under it, and the one named `content`, full
  height beside both. A number is design px (written in rem); a string is any
  CSS length. `wideMedia` is the media column's width from 1536px.
- Name a column by spreading `DIALOG_COLUMN.media`, `.content` or `.close` on a
  direct child. `close` lies over the top end corner of the content column.
- Any other direct child stays in the media column, between the media and the
  footer, in your order. A `ConfirmDialog` portalled into the paper covers both
  columns.
- A dialog with `columns` adds no padded body around raw children: each child
  pads itself. A component may render the named columns, on the web only: native
  reads the names from the elements you write (fragments included).
- The paper does not scroll, so give each column its own scroller.
- The paper takes no row gap with `columns` (`gap` or `rowGap` on
  `PaperProps.sx`): put space inside the columns.
- Keep the placement at every width: it already stacks the columns under 900px.
  Switching one that names `columns` on or off remounts the children.
- Leave `endWidth` out: the panel is as wide as the two columns.
- Such a dialog has no `title`: put the heading in a column, and name the dialog
  with `aria-labelledby` pointing at that heading's `id`. `aria-label` does not
  name the dialog on the web.
- Under 900px nothing is arranged: the same children stack in one column.
- `footerHidden` folds the footer away under 900px. It stays mounted and takes
  no focus and no screen reader. From 900px it is always shown.
- The footer is the dialog's own `DialogActions`: a direct child, or one a
  component renders. A row nested in a column, in `DialogContent` or in your own
  box stays shown. On native the boxes known are `View`, `ScrollView`, this
  library's `Box` and `Stack`, `DialogHeader` and `DialogContent`: a row inside
  any other component, one that draws a box of its own included, folds with the
  footer. Put that row in one of those.
