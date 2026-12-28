# Sheet Component

A flexible and feature-rich sheet component that provides sliding panels from any edge of the viewport. The Sheet component supports dragging, swipe gestures, snap points, and multiple visual variants including glass morphism and gradient effects.

## Purpose and Use Cases

The Sheet component is ideal for:

- Mobile-first navigation menus and action panels
- Form overlays and modal dialogs that slide in from edges
- Draggable bottom sheets with snap points for mobile experiences
- Side panels for filtering, settings, or additional content
- Contextual information panels that don't block the main content
- Touch-enabled interfaces with swipe gestures

## Props Documentation

### Core Props

- **open** (boolean): Controls whether the sheet is open or closed
- **onOpenChange** ((open: boolean) => void): Callback fired when the open state changes
- **children** (React.ReactNode): Content to render inside the sheet
- **title** (string): Optional title displayed in the sheet header
- **description** (string): Optional description text displayed below the title

### Positioning and Sizing

- **position** ('top' | 'right' | 'bottom' | 'left'): Edge from which the sheet slides (default: 'bottom')
- **size** ('xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full'): Predefined size options (default: 'md'). For **side sheets** (`left`/`right`) the width is **viewport-aware**: a pixel floor keeps the panel usable while the larger presets grow with the screen — `lg` occupies ≥32% and `xl` ≥40% of the viewport on wide screens — and every preset is capped at `92vw` so it never overflows a small screen. `full` is always 100%. For **vertical sheets** (`top`/`bottom`) the preset is a **height ceiling, not a height**: the panel is as tall as its content and starts scrolling only once that would pass the preset, so a short sheet no longer reserves the rest of it as dead space.
- **fullHeight** (boolean): Expand the sheet along its **cross axis** — side sheets become full-height (keeping the `size` width); top/bottom sheets become full-width (keeping the `size` height ceiling). `size="full"` is the separate case: it means the whole viewport on **both** axes, for every position.

A vertical sheet's **width** is one rule rather than one per preset: `min(100%, 640px)`, centred. Full-bleed is a handset layout, and on a desktop it stranded a sentence and a button in a 1900px panel; 640px is Material's own ceiling for a bottom sheet above the handset breakpoint, and below it `100%` gives the phone back exactly what it had. `fullHeight` is the opt-out where a top/bottom sheet really does want the whole width.

### Visual Variants

- **variant** ('default' | 'draggable' | 'glass' | 'gradient' | 'elevated' | 'minimal'): Visual style variant (default: 'default')
- **color** (MUI color): Theme color for accents and highlights
- **glass** (boolean): Enable glass morphism effect with backdrop blur
- **gradient** (boolean): Enable gradient background
- **glow** (boolean): Enable animated glow effect
- **pulse** (boolean): Enable pulse animation effect
- **rounded** (boolean): Apply rounded corners to the sheet
- **elevation** (number): Shadow depth level (0-24)
- **animated** (boolean, default true): `false` opens and closes the panel at once, with no slide, and shows and hides its veil with no fade (`SheetOverlay` takes the same prop)

### Stacking and announcing

- **zIndex** (number): The drawer's stacking level, its veil one below. A sheet opened over a `StackedModal` stack (1300 and up) passes one above it; the drawer's default (1200) would slide in under the panels.
- **asDialog** (boolean): Announce the panel as a modal dialog named by its `title` — `role="dialog"`, `aria-modal` and `aria-labelledby`. Off by default: a sheet used as a side panel or a menu is not a dialog.

### Interactive Behavior

- **swipeable** (boolean): Enable swipe gestures for touch devices (default: true)
- **draggable** (boolean): Enable drag handle and dragging behavior
- **showHandle** (boolean): Show visual drag handle indicator (default: true)
- **disabled** (boolean): Disable all user interactions
- **loading** (boolean): Show loading spinner and disable interactions
- **persistent** (boolean): Prevent sheet from being closed by user actions

### Snap Points (for draggable variant)

- **snapPoints** (number[]): Array of snap positions as percentages (0-1) (default: [0.25, 0.5, 0.75, 1])
- **defaultSnapPoint** (number): Initial snap position (default: 0.5)
- **onSnapPointChange** ((point: number) => void): Callback when snap point changes
- **minSnapPoint** (number): Minimum allowed snap point (default: 0)
- **maxSnapPoint** (number): Maximum allowed snap point (default: 1)

### Animation and Physics

- **velocityThreshold** (number): Velocity threshold for snap detection (default: 0.5)
- **dragResistance** (number): Resistance factor at boundaries (default: 0.3)
- **animationConfig** (object): Spring animation configuration with tension, friction, and velocity

### Overlay and Closing

- **showOverlay** (boolean): Show backdrop overlay behind sheet (default: true)
- **closeOnOverlayClick** (boolean): Close sheet when the veil outside it is tapped (default: true). The drawer's own backdrop is an invisible catcher (`sheet-click-catcher`) that routes the tap here, so `persistent` still holds the sheet open. This holds with `showOverlay={false}` too: an outside tap still closes the sheet unless `closeOnOverlayClick={false}`. The catcher's test id is `<dataTestId>-click-catcher`.
- **closeOnEscape** (boolean): Close sheet on Escape key press (default: true)
- **controlled** (boolean): the parent decides when the sheet closes — Escape, a tap outside and the close button only call `onOpenChange(false)`, and the sheet stays open until `open` turns false. For a host that may answer a close with a question ("leave without saving?"). Default false. While a held sheet is open its drawer root carries `data-held-sheet`, and an `AlertDialog` or a plain `Dialog` that opens then lifts itself one above that root's computed z-index, so the question is never drawn under the sheet it guards (FUT-4478, FUT-4748)
- **showCloseButton** (boolean): Show close button in header (default: true)
- **closeLabel** (string): The close button's accessible name (default: `close`, as the Dialog's; pass `UI_LABELS['pt-BR'].common.close` for pt-BR)

### Event Handlers

- **onClick** (() => void): Click event handler
- **onFocus** (() => void): Focus event handler
- **onBlur** (() => void): Blur event handler
- **onClose** (() => void): Called when sheet closes
- **onOpen** (() => void): Called when sheet opens
- **onDragStart** (() => void): Called when dragging starts
- **onDragEnd** (() => void): Called when dragging ends

### Content Sections

- **header** (React.ReactNode): Custom header content (overrides title/description)
- **footer** (React.ReactNode): Footer content rendered at bottom of sheet

### Testing

- **dataTestId** (string): Base test ID for the component (default: 'sheet'). All child elements derive their test IDs from this base value

## Usage Examples

### Basic Sheet

```tsx
import { Sheet } from '@/components/data-display/Sheet';

function BasicExample() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => setOpen(true)}>Open Sheet</button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Settings"
        description="Adjust your preferences"
      >
        <div>Sheet content goes here</div>
      </Sheet>
    </>
  );
}
```

### Draggable Bottom Sheet with Snap Points

```tsx
<Sheet
  open={open}
  onOpenChange={setOpen}
  position="bottom"
  variant="draggable"
  snapPoints={[0.1, 0.5, 0.9]}
  defaultSnapPoint={0.5}
  onSnapPointChange={(point) => console.log('Snapped to:', point)}
  showHandle
>
  <div>Draggable content</div>
</Sheet>
```

### Glass Morphism Side Panel

```tsx
<Sheet
  open={open}
  onOpenChange={setOpen}
  position="right"
  variant="glass"
  glass
  size="lg"
  title="Filters"
>
  <FilterContent />
</Sheet>
```

### Full-Screen Modal Sheet

```tsx
<Sheet
  open={open}
  onOpenChange={setOpen}
  size="full"
  fullHeight
  showOverlay
  closeOnEscape
  title="Create New Item"
  footer={
    <div>
      <button onClick={() => setOpen(false)}>Cancel</button>
      <button onClick={handleSave}>Save</button>
    </div>
  }
>
  <FormContent />
</Sheet>
```

## React Native

The same import path resolves to a native sheet under the `react-native` condition. It stands on the `bottom` or the `right` edge in the sizes `md`, `lg` and `xl`, over the native `Drawer`'s own panel: one scroller between a pinned header and footer, the safe area padded, the footer above the soft keyboard.

It takes `open`, `onOpenChange`, `children`, `title`, `description`, `position`, `size`, `fullHeight`, `showHandle`, `showCloseButton`, `closeLabel`, `footer`, `style` and `dataTestId`. `asDialog` and `zIndex` are accepted, so one call site serves both builds, and do nothing: a native sheet is always modal and on top. `open` alone decides whether it shows, as under the web's `controlled`.

```tsx
<Sheet
  open={open}
  onOpenChange={setOpen}
  title="Observação"
  closeLabel="Fechar"
  footer={<Button onClick={save}>Salvar</Button>}
  style={{ maxHeight: '94%' }}
>
  <Input label="Nota" value={note} onChange={(event) => setNote(event.target.value)} />
</Sheet>
```

`style` shapes the paper (corners, `maxWidth`, `maxHeight`, and `width` on a right sheet) and takes no colour and no `calc()`. Everything the native build leaves out is listed in [NATIVE-NOTES.md](./NATIVE-NOTES.md).

## Accessibility Notes

- **Focus Management**: Sheet traps focus when open and returns focus to trigger element on close
- **Keyboard Navigation**:
  - Escape key closes the sheet (when closeOnEscape is true)
  - Tab cycles through focusable elements within the sheet
  - Shift+Tab cycles backwards
- **ARIA Attributes**:
  - Uses role="dialog" for modal behavior
  - aria-labelledby points to the title
  - aria-describedby points to the description
  - aria-modal="true" when overlay is shown
- **Screen Readers**: Announces sheet opening/closing and reads title/description
- **Touch Gestures**: Swipe gestures are accessible on touch devices when swipeable is enabled

## Best Practices

1. **Position Selection**: Choose position based on content and device:
   - Bottom sheets work best on mobile devices
   - Side sheets are ideal for desktop filtering/navigation
   - Top sheets for notifications or alerts

2. **Snap Points**: For draggable sheets, provide meaningful snap points:
   - Include a minimal peek state (e.g., 0.1)
   - Provide a comfortable reading position (e.g., 0.5)
   - Allow full expansion for detailed content (e.g., 1.0)

3. **Loading States**: Always show loading state during async operations:

   ```tsx
   <Sheet loading={isLoading}>{content}</Sheet>
   ```

4. **Responsive Design**: Adjust size and position based on viewport:

   ```tsx
   <Sheet
     position={isMobile ? 'bottom' : 'right'}
     size={isMobile ? 'full' : 'lg'}
   >
   ```

5. **Performance**: For sheets with heavy content:
   - Use lazy loading for content
   - Implement virtualization for long lists
   - Debounce drag events if needed

6. **Accessibility**: Always provide:
   - Clear title and description
   - Proper focus management
   - Keyboard navigation support
   - Escape key to close (unless persistent)

7. **Visual Hierarchy**: Use variants consistently:
   - Default for standard overlays
   - Glass for elegant, semi-transparent panels
   - Elevated for important actions
   - Minimal for subtle, non-intrusive content

## Testing

### Test IDs

The Sheet component provides comprehensive test IDs for automated testing:

#### Main Container
- `sheet` (default) or custom via `dataTestId` prop - Main sheet container element

#### Header Section
- `{dataTestId}-header` - Sheet header container
- `{dataTestId}-header-title` - Title text element
- `{dataTestId}-header-close-button` - Close button (when `showCloseButton` is true)

#### Content Section
- `{dataTestId}-content` - Main content area

#### Footer Section
- `{dataTestId}-footer` - Footer container (when `footer` prop is provided)

### Testing Examples

#### Basic Rendering Test
```tsx
import { render, screen } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('renders sheet with content', () => {
  render(
    <Sheet open title="Test Sheet" dataTestId="test-sheet">
      <div>Sheet content</div>
    </Sheet>
  );

  expect(screen.getByTestId('test-sheet')).toBeInTheDocument();
  expect(screen.getByTestId('test-sheet-header')).toBeInTheDocument();
  expect(screen.getByTestId('test-sheet-header-title')).toHaveTextContent('Test Sheet');
  expect(screen.getByTestId('test-sheet-content')).toBeInTheDocument();
});
```

#### Interaction Testing
```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('closes sheet when close button is clicked', () => {
  const handleClose = vi.fn();

  render(
    <Sheet
      open
      onOpenChange={handleClose}
      showCloseButton
      dataTestId="test-sheet"
    >
      Content
    </Sheet>
  );

  const closeButton = screen.getByTestId('test-sheet-header-close-button');
  fireEvent.click(closeButton);

  expect(handleClose).toHaveBeenCalledWith(false);
});
```

#### Footer Testing
```tsx
import { render, screen } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('renders footer when provided', () => {
  render(
    <Sheet
      open
      dataTestId="test-sheet"
      footer={<button>Save</button>}
    >
      Content
    </Sheet>
  );

  expect(screen.getByTestId('test-sheet-footer')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
});
```

#### Draggable Sheet Testing
```tsx
import { render, screen } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('renders draggable sheet with snap points', () => {
  const handleSnapChange = vi.fn();

  render(
    <Sheet
      open
      variant="draggable"
      position="bottom"
      snapPoints={[0.25, 0.5, 0.75, 1]}
      defaultSnapPoint={0.5}
      onSnapPointChange={handleSnapChange}
      dataTestId="draggable-sheet"
    >
      Draggable content
    </Sheet>
  );

  const sheet = screen.getByTestId('draggable-sheet');
  expect(sheet).toBeInTheDocument();

  // Test drag interactions here using fireEvent or userEvent
});
```

#### Loading State Testing
```tsx
import { render, screen } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('shows loading spinner when loading prop is true', () => {
  render(
    <Sheet open loading dataTestId="loading-sheet">
      Content
    </Sheet>
  );

  expect(screen.getByRole('progressbar')).toBeInTheDocument();
});
```

#### Accessibility Testing
```tsx
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Sheet } from '@/components/data-display/Sheet';

test('has no accessibility violations', async () => {
  const { container } = render(
    <Sheet
      open
      title="Accessible Sheet"
      description="This is a description"
      dataTestId="accessible-sheet"
    >
      Content
    </Sheet>
  );

  const results = await axe(container);
  expect(results).toHaveNoViolations();
});
```

#### Testing with Custom Test IDs
```tsx
import { render, screen } from '@testing-library/react';
import { Sheet } from '@/components/data-display/Sheet';

test('uses custom dataTestId for all elements', () => {
  render(
    <Sheet
      open
      title="Custom ID Sheet"
      showCloseButton
      dataTestId="custom-sheet"
      footer={<div>Footer</div>}
    >
      Content
    </Sheet>
  );

  // All test IDs derive from the custom dataTestId
  expect(screen.getByTestId('custom-sheet')).toBeInTheDocument();
  expect(screen.getByTestId('custom-sheet-header')).toBeInTheDocument();
  expect(screen.getByTestId('custom-sheet-header-title')).toBeInTheDocument();
  expect(screen.getByTestId('custom-sheet-header-close-button')).toBeInTheDocument();
  expect(screen.getByTestId('custom-sheet-content')).toBeInTheDocument();
  expect(screen.getByTestId('custom-sheet-footer')).toBeInTheDocument();
});
```

### Playwright E2E Testing

```typescript
import { test, expect } from '@playwright/test';

test('sheet opens and closes correctly', async ({ page }) => {
  await page.goto('/sheet-demo');

  // Open sheet
  await page.click('button:has-text("Open Sheet")');
  await expect(page.getByTestId('demo-sheet')).toBeVisible();

  // Verify content
  await expect(page.getByTestId('demo-sheet-header-title')).toHaveText('Demo Sheet');
  await expect(page.getByTestId('demo-sheet-content')).toBeVisible();

  // Close sheet
  await page.getByTestId('demo-sheet-header-close-button').click();
  await expect(page.getByTestId('demo-sheet')).not.toBeVisible();
});

test('draggable sheet responds to drag gestures', async ({ page }) => {
  await page.goto('/draggable-sheet-demo');

  const sheet = page.getByTestId('draggable-sheet');
  const header = page.getByTestId('draggable-sheet-header');

  // Get initial position
  const initialBox = await sheet.boundingBox();

  // Drag sheet down
  await header.hover();
  await page.mouse.down();
  await page.mouse.move(initialBox.x, initialBox.y + 200);
  await page.mouse.up();

  // Verify sheet moved
  const newBox = await sheet.boundingBox();
  expect(newBox.y).toBeGreaterThan(initialBox.y);
});
```

### Best Practices for Testing

1. **Always Use dataTestId**: Provide unique test IDs for each Sheet instance to avoid collisions in tests
2. **Test All States**: Verify open, closed, loading, and disabled states
3. **Test Interactions**: Verify close buttons, overlay clicks, escape key, and drag gestures work correctly
4. **Test Accessibility**: Ensure keyboard navigation, focus management, and ARIA attributes are correct
5. **Test Responsive Behavior**: Verify different positions (top, right, bottom, left) and sizes work correctly
6. **Test Visual Variants**: Verify glass, gradient, elevated, and draggable variants render correctly
7. **Mock Animations**: Use `vi.useFakeTimers()` or similar to control animation timing in tests
8. **Test Snap Points**: For draggable variants, verify snap points are respected during drag operations

## Related Components

- **Drawer**: MUI's native drawer component (Sheet extends this)
- **Modal**: For centered dialog boxes
- **Popover**: For small contextual overlays
- **Dialog**: For important user decisions
- **Sidebar**: For persistent navigation panels
