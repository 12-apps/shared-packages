# AlertDialog Component

## Overview

The AlertDialog component provides a modal dialog for alerts, confirmations, and critical user interactions. It supports multiple visual variants, animation effects, and comprehensive accessibility features.

## Purpose and Use Cases

- **Confirmations**: Ask users to confirm destructive or important actions
- **Warnings**: Alert users about potential issues or consequences
- **Information**: Display important information that requires acknowledgment
- **Form Submission**: Confirm form submissions or data changes
- **Logout/Delete Actions**: Confirm irreversible actions with destructive variant

## Props Documentation

### Core Props

| Prop          | Type       | Default | Description                                              |
| ------------- | ---------- | ------- | -------------------------------------------------------- |
| `open`        | `boolean`  | -       | Controls whether the dialog is visible                   |
| `onClose`     | `function` | -       | Callback fired when the dialog is requested to be closed |
| `title`       | `string`   | -       | The title text displayed in the dialog header            |
| `description` | `string`   | -       | The main content text of the dialog                      |

### Action Props

| Prop              | Type       | Default   | Description                                       |
| ----------------- | ---------- | --------- | ------------------------------------------------- |
| `onConfirm`       | `function` | -         | Callback fired when the confirm button is clicked |
| `onCancel`        | `function` | -         | Callback fired when the cancel button is clicked  |
| `confirmText`     | `string`   | 'Confirm' | Text for the confirm button                       |
| `cancelText`      | `string`   | 'Cancel'  | Text for the cancel button                        |
| `closeLabel`      | `string`   | `close`   | The corner close button's accessible name; a pt-BR host passes `UI_LABELS['pt-BR'].common.close` or `CHROME_COPY[locale].closePanel` |
| `showCloseButton` | `boolean`  | true      | Whether the corner X is drawn. `false` gives its room to the title; Escape and the backdrop still call `onClose` |
| `showCancel`      | `boolean`  | true      | Whether to show the cancel button                 |
| `confirmDisabled` | `boolean`  | false     | Whether the confirm button is disabled            |
| `loading`         | `boolean`  | false     | Shows loading state on confirm button             |
| `emphasis`        | `'confirm' \| 'cancel'` | 'confirm' | Which button is filled and takes the primary slot (right, or top when the row stacks). Use `cancel` when the confirm is the loss, e.g. "discard what you wrote?": the confirm becomes the neutral outline, both buttons grow to share the row, and focus opens on the cancel. Ignored when `showCancel` is false |

### Visual Props

| Prop      | Type                                    | Default   | Description                                                             |
| --------- | --------------------------------------- | --------- | ----------------------------------------------------------------------- |
| `variant` | `'default' \| 'destructive' \| 'glass'` | 'default' | Visual style variant                                                    |
| `glow`    | `boolean`                               | false     | Adds a glowing effect to the dialog                                     |
| `pulse`   | `boolean`                               | false     | Adds a pulsing animation effect                                         |
| `icon`    | `ReactNode`                             | -         | Custom icon to display (auto-selected based on variant if not provided) |

### Placement Props

| Prop              | Type                 | Default    | Description |
| ----------------- | -------------------- | ---------- | ----------- |
| `placement`       | `'center' \| 'foot'` | 'center'   | `'foot'` puts the paper at the foot of its place, as wide as it, with the top corners rounded |
| `contentMaxWidth` | `number`             | -          | With `placement="foot"`, the widest the title, words and buttons get (design px, drawn in rem), centred in a paper that is wider |

With `placement="foot"`, a `container` also holds the veil to that element: the
dialog is drawn inside it and covers it alone. The element has to be positioned
(`position: relative` or the like) and must not be what scrolls, or the veil
moves with its content. Without `placement="foot"`, `container` behaves as MUI's.

```tsx
<AlertDialog
  open={asking}
  placement="foot"
  contentMaxWidth={480}
  container={panel}
  title="Leave this product behind?"
  onClose={keep}
  onConfirm={leave}
/>
```

### Content Props

| Prop       | Type        | Default | Description                                      |
| ---------- | ----------- | ------- | ------------------------------------------------ |
| `children` | `ReactNode` | -       | Additional content to display in the dialog body |

## React Native

Under the `react-native` condition the dialog stands on React Native's own
`Modal`: Back and a backdrop press call `onClose` alone, the X and Cancel call
`onCancel` and then `onClose`, and the soft keyboard lifts the paper. A long
description or `children` scroll between the title and the buttons, which stay
in view, and a focused `TextInput` is brought back above the keyboard. MUI's
props (`sx`, `container`, ...) are not in the native types: use
`showCloseButton={false}` to hide the X on both renderers. What the web has and
native does not is in [NATIVE-NOTES.md](./NATIVE-NOTES.md).

`placement="foot"` and `contentMaxWidth` work there too: the paper stands at the
window's foot, over the safe area, and on the keyboard while it is up. There is
no `container`, so the veil is the whole window.

## Usage Examples

### Basic Confirmation Dialog

```tsx
import { AlertDialog } from '@procurement/ui';

function DeleteConfirmation() {
  const [open, setOpen] = useState(false);

  const handleDelete = () => {
    // Perform delete action
    setOpen(false);
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete Item</Button>
      <AlertDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete Item"
        description="Are you sure you want to delete this item? This action cannot be undone."
        onConfirm={handleDelete}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
```

### Destructive Action Dialog

```tsx
<AlertDialog
  open={open}
  variant="destructive"
  title="Delete Account"
  description="This will permanently delete your account and all associated data."
  confirmText="Delete Account"
  onConfirm={handleDelete}
  onClose={() => setOpen(false)}
/>
```

### Glass Morphism Effect

```tsx
<AlertDialog
  open={open}
  variant="glass"
  glow={true}
  title="Premium Feature"
  description="Upgrade to premium to access this feature."
  confirmText="Upgrade Now"
  onConfirm={handleUpgrade}
  onClose={() => setOpen(false)}
/>
```

### Loading State

```tsx
<AlertDialog
  open={open}
  title="Saving Changes"
  description="Please wait while we save your changes..."
  loading={isLoading}
  confirmText="Save"
  onConfirm={handleSave}
  onClose={() => setOpen(false)}
/>
```

### Steering Toward Cancel

When confirming throws work away, make keeping it the primary action: the
filled cancel takes the primary slot and the confirm becomes the neutral
outline — primary and neutral, even on the destructive variant.

```tsx
<AlertDialog
  open={open}
  variant="destructive"
  emphasis="cancel"
  initialFocus="cancel"
  title="Discard this order?"
  description="You have already written 3 items."
  confirmText="Discard"
  cancelText="Keep writing"
  onConfirm={handleDiscard}
  onCancel={() => setOpen(false)}
  onClose={() => setOpen(false)}
/>
```

### Button Layout

The action row wraps whole buttons and never breaks a label inside one. A pair
that fits keeps its natural widths, pushed to the right; a pair that does not
stacks, with the primary on top. With `emphasis="cancel"` the two buttons also
grow to share the row, so stacked they take its full width.

**Stacked order** is the library's rule ([guidelines › Stacked
buttons](../../../../components-guidelines.md#stacked-buttons)): the primary on
top, the dismissive button at the bottom — so on a destructive question the
verb sits above Cancel, and Cancel takes the bottom slot, the one a thumb
reaches first. Cancel stays FIRST in the DOM, so it is also the first to tab
to.

### Narrow Layout (FUT-3831)

A dialog given less than **480px** — read with a container query on its
`.MuiDialog-container` (named `alert-dialog`), never a media query, so a dialog
portalled into a narrow pane answers to the pane — lays out for a phone:

- **The icon sits above the title**, beside the close button, and the title
  takes the paper's whole width. At 320 the icon column and the close button's
  clearance had left a long question about two words a line. A title with no
  icon (`icon={null}`) keeps the close button's clearance.
- **A pair of buttons always grows**: a pair that still fits shares the row in
  two equal halves, and a pair that stacks is two buttons each across the row,
  in the stacked order above — never two ragged widths pushed to the right. A
  lone button (`showCancel={false}`) keeps its own width, pushed to the right.

Over 480px nothing changes.

### Without Cancel Button

```tsx
<AlertDialog
  open={open}
  title="Terms Updated"
  description="Our terms of service have been updated. Please review and accept to continue."
  showCancel={false}
  confirmText="Accept"
  onConfirm={handleAccept}
  onClose={() => setOpen(false)}
/>
```

### With Custom Content

```tsx
<AlertDialog
  open={open}
  title="Export Data"
  onConfirm={handleExport}
  onClose={() => setOpen(false)}
>
  <RadioGroup value={format} onChange={setFormat}>
    <FormControlLabel value="csv" control={<Radio />} label="CSV" />
    <FormControlLabel value="json" control={<Radio />} label="JSON" />
    <FormControlLabel value="xml" control={<Radio />} label="XML" />
  </RadioGroup>
</AlertDialog>
```

## Accessibility Notes

### Keyboard Navigation

- **Tab**: Navigate between focusable elements
- **Shift+Tab**: Navigate backwards
- **Enter**: Activate focused button
- **Escape**: Close the dialog (triggers cancel)

### Screen Reader Support

- Proper ARIA attributes for dialog role
- Title announced when dialog opens
- Focus trapped within dialog
- Focus returns to trigger element on close
- Buttons have clear accessible labels

### Focus Management

- Auto-focus on confirm button when dialog opens
- Focus trapped within dialog boundaries
- Focus restoration to trigger element on close
- Close button accessible via keyboard

## Best Practices

### Do's

- Use descriptive titles and descriptions
- Use the destructive variant for dangerous actions
- Provide clear action labels (not just "OK" and "Cancel")
- Include loading states for async operations
- Keep descriptions concise but informative

### Don'ts

- Don't use for non-critical information (use Toast/Snackbar instead)
- Don't nest dialogs within dialogs
- Don't disable the backdrop click without good reason
- Don't use for complex forms (use Modal instead)
- Don't overuse animation effects

## Variants Guide

### Default Variant

- Standard appearance with primary color scheme
- Use for general confirmations and information

### Destructive Variant

- Red/error color scheme with warning icon
- Use for delete, remove, or irreversible actions
- Automatically shows error icon

### Glass Variant

- Semi-transparent with backdrop blur effect
- Use for premium or special features
- Works well with glow effect

## Animation Effects

### Glow Effect

- Adds a soft glow around the dialog
- Use sparingly for emphasis
- Works well with glass variant

### Pulse Effect

- Creates a pulsing animation
- Use for urgent or time-sensitive actions
- Can be combined with glow

## Integration with Forms

The AlertDialog can be used with form submissions:

```tsx
const handleSubmit = async (data) => {
  setConfirmOpen(true);
  setFormData(data);
};

const handleConfirm = async () => {
  setLoading(true);
  await submitForm(formData);
  setLoading(false);
  setConfirmOpen(false);
};
```

## Theme Integration

The component automatically adapts to your MUI theme:

- Uses theme colors for variants
- Responds to light/dark mode
- Follows theme spacing and typography
- Respects theme transitions and animations

### Over a held sheet

A `controlled` `Sheet` (every `UsableModal` phone sheet) stays open when its
host refuses a close, and the host usually answers with this dialog. The sheet
may sit above `zIndex.modal` — a host's stack, or a host theme that lifts bottom
drawers — so when the dialog opens it reads the computed z-index of every held
sheet on screen (`data-held-sheet`) and takes one above the highest, inline.
With no held sheet above its own level it keeps `zIndex.modal`, and a dialog
whose theme already puts it higher is left alone (FUT-4478).

## Performance Considerations

- Dialog content is not rendered when closed
- Uses React Portal for optimal rendering
- Animations use CSS transforms for smooth performance
- Lazy renders heavy content with loading states

## Testing

### Test IDs

The AlertDialog component includes `data-testid` attributes for reliable testing:

| Test ID                          | Element           | Description                                       |
| -------------------------------- | ----------------- | ------------------------------------------------- |
| `alert-dialog`                   | Dialog container  | Root Dialog element (can be customized via prop)  |
| `{dataTestId}-close-button`      | Close button      | X button in top-right corner                      |
| `{dataTestId}-title`             | Title section     | Dialog title container                            |
| `{dataTestId}-icon`              | Icon wrapper      | Wrapper around icon element (when icon is shown); carries `data-alert-icon` |
| `{dataTestId}-content`           | Content section   | Dialog content container                          |
| `{dataTestId}-description`       | Description text  | Main description text element                     |
| `{dataTestId}-actions`           | Actions section   | Dialog actions footer container                   |
| `{dataTestId}-cancel-button`     | Cancel button     | Cancel/dismiss button (when showCancel is true)   |
| `{dataTestId}-confirm-button`    | Confirm button    | Confirm/submit button                             |
| `{dataTestId}-loading-spinner`   | Loading indicator | Circular progress spinner (when loading is true)  |

**Note:** By default, `{dataTestId}` is `alert-dialog`, but you can customize it by passing a `data-testid` prop to the component.

### Testing Best Practices

**Wait for Dialog to Appear:**

```typescript
// Dialog uses Material-UI Modal which may render asynchronously
const dialog = await canvas.findByTestId('alert-dialog');
expect(dialog).toBeInTheDocument();

// Wait for dialog to be fully rendered
await waitFor(() => {
  expect(canvas.getByTestId('alert-dialog')).toBeVisible();
});
```

**Test Dialog Content:**

```typescript
// Verify title
const title = await canvas.findByTestId('alert-dialog-title');
expect(title).toHaveTextContent('Delete Item');

// Verify description
const description = await canvas.findByTestId('alert-dialog-description');
expect(description).toHaveTextContent('Are you sure?');

// Check for icon (conditionally rendered)
const icon = canvas.queryByTestId('alert-dialog-icon');
if (icon) {
  expect(icon).toBeInTheDocument();
}
```

**Test Button Interactions:**

```typescript
// Click confirm button
const confirmBtn = await canvas.findByTestId('alert-dialog-confirm-button');
await userEvent.click(confirmBtn);
expect(onConfirm).toHaveBeenCalledTimes(1);

// Click cancel button
const cancelBtn = await canvas.findByTestId('alert-dialog-cancel-button');
await userEvent.click(cancelBtn);
expect(onCancel).toHaveBeenCalledTimes(1);

// Click close button
const closeBtn = await canvas.findByTestId('alert-dialog-close-button');
await userEvent.click(closeBtn);
expect(onClose).toHaveBeenCalled();
```

**Test Loading State:**

```typescript
// Check loading spinner appears
const loadingSpinner = await canvas.findByTestId('alert-dialog-loading-spinner');
expect(loadingSpinner).toBeInTheDocument();

// Verify buttons are disabled during loading
const confirmBtn = canvas.getByTestId('alert-dialog-confirm-button');
const cancelBtn = canvas.getByTestId('alert-dialog-cancel-button');
expect(confirmBtn).toBeDisabled();
expect(cancelBtn).toBeDisabled();
```

**Test Keyboard Navigation:**

```typescript
// Test Escape key closes dialog
await userEvent.keyboard('{Escape}');
await waitFor(() => {
  expect(onClose).toHaveBeenCalled();
});

// Test Enter key on focused confirm button
const confirmBtn = await canvas.findByTestId('alert-dialog-confirm-button');
confirmBtn.focus();
await userEvent.keyboard('{Enter}');
expect(onConfirm).toHaveBeenCalled();
```

**Test Variants:**

```typescript
// Destructive variant
const dialog = await canvas.findByTestId('alert-dialog');
const confirmBtn = canvas.getByTestId('alert-dialog-confirm-button');

// Check destructive variant styling
expect(confirmBtn).toHaveAttribute('class', expect.stringContaining('error'));

// Verify error icon appears for destructive variant
const icon = await canvas.findByTestId('alert-dialog-icon');
expect(icon).toBeInTheDocument();
```

**Test Custom Test IDs:**

```typescript
// When using custom data-testid
<AlertDialog data-testid="delete-confirmation" {...props} />

// Use custom test ID in tests
const dialog = await canvas.findByTestId('delete-confirmation');
const confirmBtn = canvas.getByTestId('delete-confirmation-confirm-button');
const cancelBtn = canvas.getByTestId('delete-confirmation-cancel-button');
```

### Common Test Scenarios

1. **Basic Rendering** - Verify dialog appears with title and description
2. **Button Actions** - Test confirm, cancel, and close button clicks
3. **Loading State** - Check spinner visibility and button disabled states
4. **Conditional Elements** - Test showCancel=false, custom icons, children
5. **Variants** - Test default, destructive, and glass variants
6. **Keyboard Interaction** - Test Escape key and Enter key
7. **Disabled States** - Test confirmDisabled prop
8. **Custom Content** - Verify children render correctly in content section
9. **Accessibility** - Test ARIA attributes and focus management
10. **Custom Test IDs** - Verify custom data-testid prop propagates correctly
