# Popover

A flexible popover component built on top of Material-UI's Popover, providing enhanced styling variants and interactive effects.

## Props

### `variant` (optional)

- **Type:** `'default' | 'glass' | 'arrow' | 'bare' | 'raised'`
- **Default:** `'default'`
- **Description:** The visual variant of the popover
  - `default`: Standard popover with solid background and shadow
  - `glass`: Glassmorphism effect with backdrop blur and transparency
  - `arrow`: Enhanced popover with stronger shadows (intended for arrow variants)
  - `bare`: no ground, border, corners, shadow or clipping, for content that draws its own box
  - `raised`: the theme's raised surface, a whole divider edge, a 12px corner and a long, soft shadow in the theme's ink, for a panel that floats over a page of the same paper

### `glow` (optional)

- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether the popover should have a glowing effect using the primary theme color

### `pulse` (optional)

- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether the popover should have a subtle pulse animation effect

### `arrow` (optional)

- **Type:** `boolean`
- **Default:** `false`
- **Description:** Whether to show an arrow pointing to the anchor (currently defined in types but not implemented in component)

### `maxWidth` (optional)

- **Type:** `number`
- **Default:** `400`
- **Description:** Maximum width of the popover in pixels

### `paperStyle` (optional)

- **Type:** `PopoverPaperStyle`
- **Description:** The paper's own geometry, with the same meaning on the web and on a device:
  - `borderRadius` and each corner's radius, in design px
  - `maxWidth`, `maxHeight`: a number, or a `%`, `vw` or `vh` string; they only narrow the caps the popover already has
  - `overflow`: `visible` lets a child draw outside the paper
  - `marginTop`: a gap to the anchor, or an overlap when negative

### `edgeGap`, `flip`, `fit`, `anchorX` (optional)

Where the paper stands beside its anchor, with the same meaning on the web and on a device. With none of them the paper
stands as `anchorOrigin` and `transformOrigin` say. Under `nonModal` they do nothing.

- `edgeGap`: `number`, default `16`. The least distance kept from every edge of the window. Under 16 the paper
  may be wider and stand nearer to an edge, and is no taller for it: its height keeps the window's less 32.
- `flip`: `boolean`. Write the corners and the gap (`paperStyle.marginTop`) for an anchor in the upper half of the
  window; an anchor whose top is in the lower half gets their mirror. The side never depends on what the paper holds, so
  the paper does not change sides while it grows.
- `fit`: `boolean | { from: number }`. The content is no taller than the room between the anchor and the window's edge,
  and scrolls there. `from` keeps it to that room only when there is at least so much; with less, the paper may slide
  over its anchor.
- `anchorX`: `() => number | null`. The point of the window, from its left, the paper's corner is held to. It is read
  each time the paper is placed; `null` is the anchor's edge.

On the web the place follows the window's size, a scroll of the page, and the size of the anchor and of the paper.
`flip` and `fit` read `top` and `bottom` corners only: a `center` or a number is placed as written.

```tsx
<Popover
  open={open}
  anchorEl={anchorEl}
  onClose={handleClose}
  anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
  paperStyle={{ marginTop: 10 }}
  edgeGap={8}
  flip
  fit
>
  <LongList />
</Popover>
```

### `nonModal` (optional)

- **Type:** `boolean`
- **Default:** `false`
- **Description:** A notice over a page that keeps working: no backdrop, no focus trap, clicks pass through it, and
  assistive technology does not see it, so say the same thing in a live region. `onClose` is never called: the caller
  closes it. It stays inside the window and never flips. With `keepMounted` the content stays mounted while closed.
  It opens at `anchorEl`, or at `anchorPosition` with `anchorReference="anchorPosition"`. `anchorReference="none"` is not
  supported with `nonModal`.

### Inherited Props

All other props from Material-UI's `PopoverProps` are supported, including:

- `open`: Controls whether the popover is open
- `anchorEl`: The element the popover is anchored to
- `onClose`: Callback fired when the popover requests to be closed
- `anchorOrigin`: The anchor point on the anchor element
- `transformOrigin`: The transform origin point on the popover

## Usage Examples

### Basic Popover

```tsx
<Popover open={open} anchorEl={anchorEl} onClose={handleClose}>
  <Typography sx={{ p: 2 }}>Basic popover content</Typography>
</Popover>
```

### Glass Effect Popover

```tsx
<Popover variant="glass" open={open} anchorEl={anchorEl} onClose={handleClose}>
  <Typography sx={{ p: 2 }}>Glass effect popover</Typography>
</Popover>
```

### Popover with Glow Effect

```tsx
<Popover glow open={open} anchorEl={anchorEl} onClose={handleClose}>
  <Typography sx={{ p: 2 }}>Glowing popover</Typography>
</Popover>
```

### Non-modal Notice

```tsx
<Popover nonModal open={open} anchorEl={anchorEl} variant="bare" maxWidth={260} paperStyle={{ marginTop: 8 }}>
  <Notice />
</Popover>
```

### Animated Popover

```tsx
<Popover pulse open={open} anchorEl={anchorEl} onClose={handleClose}>
  <Typography sx={{ p: 2 }}>Pulsing popover</Typography>
</Popover>
```

## Accessibility Notes

- The component inherits all accessibility features from Material-UI's Popover
- Proper focus management is handled automatically
- Escape key closes the popover by default
- Screen readers can navigate the content properly
- ARIA attributes are applied automatically

## Best Practices

1. **Positioning**: Use appropriate `anchorOrigin` and `transformOrigin` props to ensure the popover appears in the optimal location
2. **Content**: Keep popover content concise and focused on the primary action or information
3. **Interactive Elements**: Ensure interactive elements within the popover are keyboard accessible
4. **Mobile**: Consider the mobile experience - popovers should adapt well to smaller screens
5. **Performance**: Use the `glow` and `pulse` effects sparingly as they involve CSS animations and filters

## Testing

The Popover component includes test IDs for reliable testing. Use the `dataTestId` prop to provide custom test identifiers.

### Test IDs

| Element | Test ID Pattern | Default Test ID |
|---------|----------------|-----------------|
| Popover container | `{dataTestId}` or default | `popover-content` |

### Testing Best Practices

1. **Visibility Testing**: Always verify the popover is visible before interacting with its content
2. **Anchor Testing**: Test that the popover is properly positioned relative to its anchor element
3. **Close Behavior**: Test that clicking outside, pressing Escape, and any close buttons properly close the popover
4. **Accessibility**: Verify focus management and keyboard navigation work correctly
5. **Content Testing**: Test all interactive elements within the popover content

### Common Test Scenarios

#### Testing Popover Visibility

```tsx
import { render, screen } from '@testing-library/react';
import { Popover } from './Popover';

test('shows popover when open', () => {
  const anchorEl = document.createElement('div');
  render(
    <Popover open={true} anchorEl={anchorEl} dataTestId="user-popover">
      <div>Popover content</div>
    </Popover>
  );

  expect(screen.getByTestId('user-popover')).toBeInTheDocument();
  expect(screen.getByText('Popover content')).toBeVisible();
});
```

#### Testing Popover Close Behavior

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Popover } from './Popover';

test('closes popover when clicking outside', async () => {
  const user = userEvent.setup();
  const handleClose = jest.fn();
  const anchorEl = document.createElement('div');

  render(
    <Popover open={true} anchorEl={anchorEl} onClose={handleClose} dataTestId="info-popover">
      <div>Information</div>
    </Popover>
  );

  // Click outside the popover
  await user.click(document.body);

  expect(handleClose).toHaveBeenCalled();
});
```

#### Testing Popover Variants

```tsx
import { render, screen } from '@testing-library/react';
import { Popover } from './Popover';

test('applies glass variant styling', () => {
  const anchorEl = document.createElement('div');
  render(
    <Popover open={true} anchorEl={anchorEl} variant="glass" dataTestId="glass-popover">
      <div>Content</div>
    </Popover>
  );

  const popover = screen.getByTestId('glass-popover');
  expect(popover).toBeInTheDocument();
  // Additional style assertions can be added
});
```

#### Testing Popover with Custom Content

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Popover } from './Popover';

test('interacts with popover content', async () => {
  const user = userEvent.setup();
  const handleAction = jest.fn();
  const anchorEl = document.createElement('div');

  render(
    <Popover open={true} anchorEl={anchorEl} dataTestId="action-popover">
      <button onClick={handleAction}>Action Button</button>
    </Popover>
  );

  const button = screen.getByRole('button', { name: 'Action Button' });
  await user.click(button);

  expect(handleAction).toHaveBeenCalled();
});
```

#### Testing Popover Effects

```tsx
import { render, screen } from '@testing-library/react';
import { Popover } from './Popover';

test('applies glow effect', () => {
  const anchorEl = document.createElement('div');
  render(
    <Popover open={true} anchorEl={anchorEl} glow dataTestId="glow-popover">
      <div>Glowing content</div>
    </Popover>
  );

  expect(screen.getByTestId('glow-popover')).toBeInTheDocument();
});

test('applies pulse animation', () => {
  const anchorEl = document.createElement('div');
  render(
    <Popover open={true} anchorEl={anchorEl} pulse dataTestId="pulse-popover">
      <div>Pulsing content</div>
    </Popover>
  );

  expect(screen.getByTestId('pulse-popover')).toBeInTheDocument();
});
```

### Integration Testing Notes

When testing components that use Popover:

1. **Mock Anchor Elements**: Always provide valid anchor elements for testing
2. **Portal Testing**: Remember that popovers render in a portal, so use appropriate queries
3. **Async Behavior**: Account for any transition/animation delays when testing visibility
4. **Cleanup**: Ensure popovers are properly cleaned up between tests to avoid state leakage
