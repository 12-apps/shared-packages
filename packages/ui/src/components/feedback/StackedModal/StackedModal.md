# StackedModal Component

A sophisticated modal system that supports stacking multiple modals with proper z-index management, backdrop blur effects, glass morphism, and smooth transitions. The component is inspired by Google Tag Manager's UI and features intelligent performance optimization by only rendering the current and parent modals.

## Features

- **Modal Stacking**: Support for multiple nested modals with proper z-index management
- **Glass Morphism**: Beautiful blur effects with customizable backdrop styles
- **Performance Optimized**: Only renders current and parent modal for optimal performance
- **Responsive Design**: Adapts to mobile, tablet, and desktop viewports
- **Accessibility**: Full ARIA support, keyboard navigation, and focus management
- **RTL Support**: Built-in support for right-to-left languages
- **Loading States**: Skeleton loading overlays for async content
- **Customizable Actions**: Flexible header/footer action buttons

## Usage

### Basic Usage

```tsx
import { StackedModal, ModalStackProvider } from '@procurement/ui';

function App() {
  const [open, setOpen] = useState(false);

  return (
    <ModalStackProvider>
      <Button onClick={() => setOpen(true)}>Open Modal</Button>
      <StackedModal
        open={open}
        onClose={() => setOpen(false)}
        navigationTitle="My Modal"
      >
        <ModalContent>
          <Typography>Modal content here</Typography>
        </ModalContent>
      </StackedModal>
    </ModalStackProvider>
  );
}
```

### With Glass Morphism

```tsx
<StackedModal
  open={open}
  onClose={() => setOpen(false)}
  glass={true}
  navigationTitle="Glass Modal"
>
  <ModalContent>
    <Typography>Beautiful glass effect</Typography>
  </ModalContent>
</StackedModal>
```

### Nested Modals

```tsx
function NestedModals() {
  const [firstOpen, setFirstOpen] = useState(false);
  const [secondOpen, setSecondOpen] = useState(false);

  return (
    <>
      <StackedModal
        open={firstOpen}
        onClose={() => setFirstOpen(false)}
        navigationTitle="First Modal"
        modalId="modal-1"
      >
        <ModalContent>
          <Button onClick={() => setSecondOpen(true)}>
            Open Nested Modal
          </Button>
        </ModalContent>
      </StackedModal>

      <StackedModal
        open={secondOpen}
        onClose={() => setSecondOpen(false)}
        navigationTitle="Second Modal"
        modalId="modal-2"
      >
        <ModalContent>
          <Typography>Nested modal content</Typography>
        </ModalContent>
      </StackedModal>
    </>
  );
}
```

### Overlays that portal out of a panel

Each panel takes its **own** z-index as it joins the stack — 1300 for the first,
another 10 for every panel above it. Anything that portals out of a panel has to
clear that ladder, and MUI's defaults do not: a `Popover` (so also a `Menu`, so
also a `Select`) renders at `zIndex.modal`, and a temporary `Drawer` a step lower
at `zIndex.drawer`.

With one sheet open the numbers tie and portal order settles it in the overlay's
favour, so this looks correct right until a second sheet opens over the first.
Then the overlay renders **under** the panel that opened it — and because a
`Popover` is a live modal, it still takes focus into itself and its backdrop is
unreachable, so every keystroke aimed at the surrounding form disappears into an
input nobody can see, with no way to dismiss it.

Take the height from the token rather than picking one:

```tsx
import { stackedOverlayZIndex } from '@12-apps/ui/tokens/layers';

<Popover sx={{ zIndex: stackedOverlayZIndex }} … />
```

It clears ten stacked panels. `CreatableSelect` and `CategorySelect` use it; a
new component that portals should too.

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `open` | `boolean` | `false` | Controls modal visibility |
| `onClose` | `() => void` | - | Callback when modal is closed |
| `navigationTitle` | `string` | - | Title displayed in modal header |
| `hideClose` | `boolean` | `false` | Drop the header's ✕ — the content owns the dismiss |
| `closeLabel` | `string` | `close` | The header ✕'s accessible name (it carries only a glyph); a host passes `CHROME_COPY[locale].closePanel` |
| `hideHeader` | `boolean` | `false` | Draw no header bar at all, for a root panel whose content brings its own header (✕ and name). Pass `aria-labelledby` naming that header's title (a dev warning fires without it). Root panel only |
| `gutter` | `number` | - | One inset, in spacing steps, for the header bar and `StackedModalContent`, so both stand on one left edge. Left out: 2 by 2.5 steps on the bar, 3 on the content |
| `fillContent` | `boolean` | `false` | `StackedModalContent` is as tall as the panel's body and has no inset at the bottom, for a screen that pins its own foot (`<StackedModal gutter={0.75} fillContent>`) |
| `children` | `ReactNode` | - | Modal content |
| `glass` | `boolean` | `false` | Enable glass morphism effect |
| `actions` | `ReactNode` | - | Custom action buttons for header/footer |
| `modalId` | `string` | - | Unique identifier for modal in stack |
| `closeOnClickOutside` | `boolean` | `true` | Allow closing by clicking backdrop |
| `closeOnEsc` | `boolean` | `true` | Allow closing with escape key |
| `loading` | `boolean` | `false` | Show loading skeleton overlay |
| `loadingText` | `string` | `'Loading...'` | Text shown during loading state |
| `fullScreen` | `boolean` | `false` | Full screen mode |
| `maxWidth` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| false` | `'md'` | Maximum modal width |
| `size` | `'default' \| 'wide'` | `'default'` | Viewport share of the top panel: default is 80vw (`sm`–`lg`), 60vw (`lg`+), 40vw (≥2200px); `wide` is 90vw up to `xl`, 75vw above, 60vw ≥2200px — for a dense two-column editor |
| `fillTitle` | `boolean` | `false` | `navigationTitle` takes the whole bar up to the header actions, for a title that is a row with something at its far end |
| `panelWidth` | `{ share: string; maxPx: number; fullBelowPx?: number; fullFrom?: { widthPx, heightPx } }` or `{ fullFrom: { widthPx, heightPx } }` | - | An exact width for the top panel: `min(share, maxPx)` of the viewport, the whole screen under `fullBelowPx`. Replaces `size` and `maxWidth`. `fullFrom`: the whole screen once the viewport is that wide AND that tall (a phone held sideways is not); alone, `size` and `maxWidth` still give the width under it. Viewport only — nothing inside the panel feeds back into it |
| `disableBackdrop` | `boolean` | `false` | Hide backdrop |
| `disableFocusTrap` | `boolean` | `false` | Do not pull focus back when something outside the panel takes it (a third-party popup). Focus still moves in on open, and Tab still cycles |
| `keepMounted` | `boolean` | `false` | Keep modal mounted when closed |
| `aria-labelledby` | `string` | - | ARIA label reference |
| `aria-describedby` | `string` | - | ARIA description reference |
| `rtl` | `boolean` | `false` | Right-to-left language support |

## Context API

The component provides a context API for managing the modal stack:

```tsx
const { stack, push, pop, clear } = useModalStack();
```

- `stack`: Current modal stack array
- `push(modalId)`: Add modal to stack
- `pop()`: Remove top modal from stack
- `clear()`: Clear entire stack

## Accessibility

- Full keyboard navigation support (Tab, Shift+Tab, Escape)
- Focus trapped within active modal
- On open, focus moves to the first control that is drawn and enabled (not `display: none`, not `visibility: hidden`, not in a folded `Collapse`); an `autoFocus` of yours inside the panel wins (not in a `keepMounted` panel that mounted closed: React applies `autoFocus` only at mount). Closing gives focus back to the opener
- The dialog itself takes it when that control is the panel's own close (✕) or back button, so a stray Space, Enter or scanner's Enter dismisses nothing; Tab goes to that button first. It also takes it while the panel is `loading` (at the open, or later when the load takes the focused control away), and when there is no control. No ring is drawn around it
- When `loading` ends with the panel open, the first focus is decided again only if the dialog still holds it. A control the person moved to keeps the focus, and a key held across that moment presses nothing
- With `hideHeader`, pass `aria-labelledby`. While `loading`, the content that holds that title is not drawn, so `loadingText` names the dialog
- The panel does not scroll to take the first focus. When the first control is out of view there (a long panel with `hideHeader` or `hideClose`), the box that scrolls takes the focus instead, inside the dialog, with no ring and no tab stop: the arrows and Page Down scroll it, Tab goes to the control and Shift+Tab to the last one. With `disableFocusTrap` the dialog itself takes it, as it does when that control cannot take focus yet (still `visibility: hidden` as the slide ends)
- An Enter or Space that is still held from before the panel opened, or first pressed while it slides in and focus is not yet inside the dialog, reaches nothing in it (no press, no form submit, no new line) until it is pressed again. A key pressed inside the dialog, or in a menu or popover it opened, repeats as usual
- Proper ARIA attributes for screen readers
- Semantic HTML structure
- Accessible loading states

### The title is one heading

With a `navigationTitle`, the panel has exactly ONE heading: the title, an
`h2`, carrying the id the dialog's `aria-labelledby` points at (the
`aria-labelledby` prop's value, or `modal-title-<modalId>`). The bar around it
(the ✕ or back button and the header actions) is a plain `div`, so the dialog's
accessible name is the title alone, and a screen reader announces it once.

Until 6.56.0 the bar was itself MUI's `DialogTitle` `h2` with the title nested
in it as a second `h2`: the same words read twice, a heading inside a heading,
and a dialog named by everything in the bar ("close Title Save").

Without a `navigationTitle` the bar is still MUI's `h2` and holds the id, as
before. Give such a panel its own `aria-labelledby` if it needs a name.

### A panel that brings its own header

A root panel whose content already has a sticky header — the name and the ✕ in
one bar — would otherwise show TWO bars, the first holding only a breadcrumb.
`hideHeader` drops the panel's bar; the dialog is then named by the content's
own title through `aria-labelledby`:

```tsx
<StackedModal
  backLabel="Voltar"
  open={open}
  onClose={close}
  hideHeader
  aria-labelledby="product-edit-title"
>
  <ProductEditHeader titleId="product-edit-title" … />
</StackedModal>
```

Only the ROOT panel drops its bar, and it stays bar-less while a child panel is
open over it. A stacked panel keeps its bar whatever this says: the back arrow
lives there and is the only way out of depth ≥2.

With no bar, initial focus lands on the first focusable element of your content.

## Testing

The StackedModal component provides comprehensive test IDs for all interactive elements through the `dataTestId` prop. When provided, it generates consistent test IDs for all child elements.

### Available Test IDs

When you provide `dataTestId="my-modal"`, the following test IDs are automatically generated:

| Element | Test ID | Description |
|---------|---------|-------------|
| Modal Container | `my-modal` | The root dialog element |
| Header | `my-modal-header` | The modal header bar (a `div` when there is a title; absent with `hideHeader` on a root panel) |
| Title | `my-modal-title` | The navigation title — the panel's one `h2` |
| Close Button | `my-modal-close-button` | The close button (when no modals stacked) |
| Back Button | `my-modal-back-button` | The back button (when modals are stacked) |
| Header Actions | `my-modal-header-actions` | Container for header actions (desktop) |
| Content | `my-modal-content` | The main content area |
| Footer | `my-modal-footer` | The footer actions container (mobile) |
| Loading Overlay | `my-modal-loading-overlay` | The loading state overlay |
| Loading Spinner | `my-modal-loading-spinner` | The circular progress indicator |
| Loading Text | `my-modal-loading-text` | The loading message text |

### Testing Example

```tsx
import { render, screen } from '@testing-library/react';
import { StackedModal, ModalStackProvider } from '@procurement/ui';

test('renders modal with test IDs', () => {
  render(
    <ModalStackProvider>
      <StackedModal
        open={true}
        onClose={jest.fn()}
        navigationTitle="Test Modal"
        dataTestId="test-modal"
      >
        <ModalContent>Content here</ModalContent>
      </StackedModal>
    </ModalStackProvider>
  );

  // Access elements by test ID
  expect(screen.getByTestId('test-modal')).toBeInTheDocument();
  expect(screen.getByTestId('test-modal-header')).toBeInTheDocument();
  expect(screen.getByTestId('test-modal-title')).toHaveTextContent('Test Modal');
  expect(screen.getByTestId('test-modal-close-button')).toBeInTheDocument();
  expect(screen.getByTestId('test-modal-content')).toBeInTheDocument();
});
```

### Testing Loading State

```tsx
test('renders loading state with test IDs', () => {
  render(
    <ModalStackProvider>
      <StackedModal
        open={true}
        onClose={jest.fn()}
        loading={true}
        loadingText="Loading data..."
        dataTestId="loading-modal"
      >
        <ModalContent>Content</ModalContent>
      </StackedModal>
    </ModalStackProvider>
  );

  expect(screen.getByTestId('loading-modal-loading-overlay')).toBeInTheDocument();
  expect(screen.getByTestId('loading-modal-loading-spinner')).toBeInTheDocument();
  expect(screen.getByTestId('loading-modal-loading-text')).toHaveTextContent('Loading data...');
});
```

### Testing Stacked Modals

```tsx
test('renders back button in stacked modal', async () => {
  const { rerender } = render(
    <ModalStackProvider>
      <StackedModal
        open={true}
        onClose={jest.fn()}
        modalId="first"
        dataTestId="first-modal"
      >
        <ModalContent>First Modal</ModalContent>
      </StackedModal>
    </ModalStackProvider>
  );

  // Open second modal
  rerender(
    <ModalStackProvider>
      <StackedModal
        open={true}
        onClose={jest.fn()}
        modalId="first"
        dataTestId="first-modal"
      >
        <ModalContent>First Modal</ModalContent>
      </StackedModal>
      <StackedModal
        open={true}
        onClose={jest.fn()}
        modalId="second"
        dataTestId="second-modal"
      >
        <ModalContent>Second Modal</ModalContent>
      </StackedModal>
    </ModalStackProvider>
  );

  // Second modal should have back button
  expect(screen.getByTestId('second-modal-back-button')).toBeInTheDocument();
});
```

## Best Practices

1. **Always wrap with ModalStackProvider**: The provider manages the modal stack state
2. **Use unique modalId for nested modals**: Helps with stack management
3. **Provide navigationTitle**: Improves accessibility and user experience
4. **Use loading states for async content**: Better UX during data fetching
5. **Consider mobile experience**: Modal adapts but test on actual devices
6. **Provide dataTestId for testing**: Makes automated testing easier and more reliable

## Performance Considerations

- Every open panel stays mounted. A panel two or more levels down is hidden (its paper is `display: none`), so MUI's modal order keeps following the stack: Back from a third panel leaves the second on top, named, focused and closed by Escape. Its state and effects keep running while it is hidden.
- Lazy rendering of modal content when opened
- Optimized animation transitions
- Minimal re-renders through proper React patterns
## React Native

`@12-apps/ui/feedback/StackedModal` has a native build from the same import
path, with the same exports (`StackedModal`, `StackedModalProvider`,
`ModalStackProvider`, `useModalStack`, `useStackedModal`, `StackedModalContent`,
`StackedModalActions`) and the same props. Each panel is a React Native `Modal`
drawn with `feedback/Dialog`'s native look: the `drawer` panel at the right
edge from 600px of window, at the web's width for that window
(`StackedModal.metrics.ts`), and full screen below it. The stack is the web's
own (`modal-stack.core.tsx`, `StackedModal.stack.ts`): the same push and pop,
Back from depth two, the backdrop and Escape (Android's Back) for the top panel
only, actions in the header from 600px and in a pinned footer below, and the
same test ids. `StackedModalContent` takes `style` there, not `sx`. A background
panel stays mounted there too, hidden and `aria-hidden`, so `keepMounted` changes
nothing on native, and a hidden panel's state and effects keep running. The gaps
are listed in `NATIVE-NOTES.md`.
