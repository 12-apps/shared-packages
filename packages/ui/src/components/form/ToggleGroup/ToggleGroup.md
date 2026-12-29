# ToggleGroup Component

A flexible toggle button group component that allows single or multiple selection from a set of options. Built on top of MUI's ToggleButtonGroup with enhanced styling and additional features.

## Purpose

The ToggleGroup component is ideal for:

- Allowing users to select from mutually exclusive options (single selection)
- Enabling multiple selections from a group of related options
- Creating tool bars with toggle functionality (text formatting, alignment, etc.)
- Building interface controls that require on/off states for multiple items

## Features

- **Multiple Selection Modes**: Single, multiple, or exclusive selection
- **Rich Options**: Support for icons, labels, and disabled states
- **Visual Effects**: Glass morphism, gradient, and glow effects
- **Responsive Sizing**: Five size variants (xs, sm, md, lg, xl)
- **Theme Integration**: Six color themes with consistent styling
- **Accessibility**: Full keyboard navigation and screen reader support

## Props

### Core Props

| Prop      | Type                                                                          | Default     | Description                        |
| --------- | ----------------------------------------------------------------------------- | ----------- | ---------------------------------- |
| `options` | `ToggleOption[]`                                                              | -           | Array of toggle options to display |
| `variant` | `'single' \| 'multiple' \| 'exclusive'`                                       | `'single'`  | Selection behavior mode            |
| `color`   | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'neutral'` | `'primary'` | Color theme                        |
| `size`    | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'`                                        | `'md'`      | Component size                     |

### Visual Enhancement Props

| Prop       | Type      | Default | Description                         |
| ---------- | --------- | ------- | ----------------------------------- |
| `glow`     | `boolean` | `false` | Adds subtle glow effect             |
| `glass`    | `boolean` | `false` | Applies glass morphism styling      |
| `gradient` | `boolean` | `false` | Enables gradient background effects |

### Selection style

| Prop        | Type                | Default  | Description                                                                                                                                                                                                         |
| ----------- | ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selection` | `'fill' \| 'quiet' \| 'inverse' \| tinted` | `'fill'` | How the chosen option is drawn. `'inverse'` is the `framed` look's ink choice (see Framed); another look draws it as `'fill'`. `'quiet'` is neutral: the text ink on a faint neutral wash, ringed by a hairline in the secondary ink, with no brand colour (`color` and `gradient` are ignored). Use it where a choice is not an alert: a period, a grouping, a filter on a staff screen whose primary is red. `tinted` (`@12-apps/ui/toggle-group-extras`) is the grouped look's outlined choice (see Tint); another look draws it as `'fill'`. |

### Tint

`selection={tinted}` outlines every option of the grouped look: a `divider` line on `background.paper`. The chosen one takes a tenth of `color` as its ground, `color` as its line and its dark step as its ink, held at the theme's text contrast on that ground. The value comes from its own entry, so an app that draws none ships none. Use it for a short row of equal answers where a filled option would weigh more than the action under it.

- The line is inside the option's size, so no option moves when the choice does.
- An unchosen option takes the `action.hover` wash only where a pointer hovers. The chosen one keeps its look under the pointer and under keyboard focus, which adds the ring.
- `gradient` is ignored. An option that is off keeps its line; a chosen one keeps its ink too.
- A label that does not fit folds between its words, and the option grows taller, the others with it. On the web a word never breaks: its option takes the room from the others, as a filled one does, and the row is wider than its box only when the longest words do not fit side by side. On native the options of a `fullWidth` row stay equal: a long label uses the side padding (`partPaddingX`) before it folds, stays 1dp off the line, and sits 4dp from its icon, and only a word that does not fit its option beside the icon breaks.

```tsx
import { tinted } from '@12-apps/ui/toggle-group-extras';

<ToggleGroup selection={tinted} variant="exclusive" size="sm" fullWidth partPaddingX={0.5} options={answers} value={answer} />
```

### Grouped sizing

On the grouped look (the default) these replace the size's own numbers; unset,
each keeps it. `segmented` and `fit` take their type and frame from the look
(`partMinHeight` and `partPaddingX` size their parts too).

| Prop            | Type                                  | Default        | Description |
| --------------- | ------------------------------------- | -------------- | ----------- |
| `groupHeight`   | `number` (design px)                  | -              | The group's own height; the parts centre in it with no margin above or below (the gap between them stays) |
| `partMinHeight` | `number` (design px)                  | field height   | A part's least height |
| `partPaddingX`  | `number` (spacing units)              | the size's own | A part's side padding (`1.75` is 14px) |
| `labelSize`     | `number` (design px)                  | the size's own | The label's type size |
| `labelWeight`   | `'regular' \| 'medium' \| 'semibold' \| 'bold'` | `'medium'` | The label's weight (400, 500, 600, 700) |

```tsx
<ToggleGroup variant="exclusive" options={filters} value={filter} onChange={pick}
  groupHeight={46} partMinHeight={44} partPaddingX={1.75} labelSize={14} labelWeight="semibold" />
```

### Framed

`look="framed"` puts the grouped look's parts in one frame: a `divider` hairline, corner 6, padding 4, on `background.paper`, for a choice that stands on its own (which system a download is for).

- The row fills its container; `fullWidth={false}` hugs the parts. The parts are equal either way, each as wide as the widest when hugged.
- Each label is one line. A narrow part gives the label its side padding before it cuts it; a label that still does not fit ends in an ellipsis inside its part.
- An unchosen part is paper with `text.primary` ink and takes the theme's `action.hover` wash under the pointer, only where a pointer hovers (`@media (hover: hover)`), so a tap leaves no shade; the chosen one keeps its `color` fill there, `gradient` included. `selection="quiet"` keeps its own chosen look.
- A disabled part, the chosen one included, takes the disabled ground and ink (`surfaceDisabledOf`).
- `labelWeight`, `labelSize`, `partMinHeight`, `partPaddingX`, `busy` and the focus ring work as on the grouped look. `tone`, `groupHeight` and `glass` do not apply.

```tsx
<ToggleGroup look="framed" variant="exclusive" color="primary" labelWeight="semibold" options={systems} value={system} />
```

Four props change the framed look only; another look ignores them, and each one unset leaves the frame above as it is.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `iconPosition` | `'left' \| 'top'` | `'left'` | `'top'` stacks each option's `icon` over its label, centred, 1px apart. The label is still one line and still ends in an ellipsis when its part is too narrow. |
| `selection` | `'inverse'` | `'fill'` | The chosen part takes `text.primary` as its ground and `background.default` as its ink, under the pointer too, with no brand colour (`color` and `gradient` are ignored). A focused part is outlined in `text.primary`, 2px wide and 2px off, and draws no focus ripple. A disabled part keeps the disabled pair. |
| `frame` | `'paper' \| 'raised'` | `'paper'` | `'raised'` draws the frame and its unchosen parts on the host's raised surface (`surfaces(theme).raised`) inside a border in `surfaces(theme).borderOnSunken`, for a control that sits on a sunken page. A host with no `uiSurfaces` draws paper and `divider`. |
| `partMinWidth` | `'content'` | - | No part is narrower than its own label, and the frame is at least its content wide. In a box too narrow for it the frame overflows, so put it in a box that scrolls sideways. The parts are equal while there is room for the widest in each. A number is the `segmented` and `fit` looks' and is ignored here. |

```tsx
<ToggleGroup look="framed" variant="exclusive" frame="raised" selection="inverse" iconPosition="top"
  labelWeight="regular" labelSize={12} partMinHeight={46} partPaddingX={0.75}
  partMinWidth={options.length > 3 ? 'content' : undefined} options={options} value={filter} onChange={pick} />
```

An `icon` drawn in the part's own ink (`currentColor`) follows the chosen ink on the web. On native say its ink (see NATIVE-NOTES.md).

### ToggleOption Interface

```typescript
interface ToggleOption {
  value: string; // Unique identifier for the option
  label: string; // Display text for the option
  icon?: ReactNode; // Optional icon to display
  disabled?: boolean; // Whether the option is disabled
}
```

## Usage Examples

### Basic Usage

```tsx
import { ToggleGroup } from '@procurement/ui';

const alignOptions = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

function BasicExample() {
  const [value, setValue] = useState('');

  return (
    <ToggleGroup
      options={alignOptions}
      value={value}
      onChange={(event, newValue) => setValue(newValue || '')}
    />
  );
}
```

### Multiple Selection

```tsx
const formatOptions = [
  { value: 'bold', label: 'Bold', icon: <Bold size={16} /> },
  { value: 'italic', label: 'Italic', icon: <Italic size={16} /> },
  { value: 'underline', label: 'Underline', icon: <Underline size={16} /> },
];

function MultipleExample() {
  const [values, setValues] = useState(['bold']);

  return (
    <ToggleGroup
      variant="multiple"
      options={formatOptions}
      value={values}
      onChange={(event, newValues) => setValues(newValues || [])}
      color="secondary"
    />
  );
}
```

### With Visual Effects

```tsx
function StyledExample() {
  const [theme, setTheme] = useState('light');

  return (
    <ToggleGroup
      glass
      gradient
      glow
      options={themeOptions}
      value={theme}
      onChange={(event, newTheme) => setTheme(newTheme || 'light')}
      color="success"
      size="lg"
    />
  );
}
```

## Selection Modes

### Single Selection

- Default behavior
- Only one option can be selected at a time
- Clicking selected option deselects it
- Value type: `string | null`

### Multiple Selection

- Multiple options can be selected simultaneously
- Clicking toggles individual options on/off
- Value type: `string[]`

### Exclusive Selection

- Exactly one option must always be selected
- Clicking selected option does not deselect it
- Useful for required choices like themes or modes
- Value type: `string`

## Accessibility

The ToggleGroup component follows WCAG guidelines:

- **Keyboard Navigation**: Full keyboard support with Tab, Space, and Enter keys
- **Screen Readers**: Proper ARIA attributes for group role and state announcements
- **Focus Management**: Clear focus indicators and logical tab order
- **High Contrast**: Respects system high contrast preferences
- **Touch Targets**: Minimum 44px touch targets for mobile accessibility

## Best Practices

1. **Option Labels**: Use clear, concise labels that describe the action or state
2. **Icon Usage**: Combine icons with labels for better usability, use icons alone only for universally recognized actions
3. **Group Size**: Limit to 2-8 options for optimal usability
4. **Disabled States**: Provide clear visual feedback for disabled options
5. **Loading States**: Handle loading scenarios gracefully with appropriate feedback
6. **Responsive Design**: Test across different screen sizes and orientations

## Testing

The ToggleGroup component includes comprehensive test support with data-testid attributes for reliable automated testing.

### TestId Structure

The component uses a consistent pattern for testIds:

- **Container**: Uses the `dataTestId` prop value (default: `toggle-group`)
- **Toggle Items**: Format: `${dataTestId}-item-${option.value}`

### Default TestIds

```tsx
<ToggleGroup
  options={[
    { value: 'left', label: 'Left' },
    { value: 'center', label: 'Center' },
    { value: 'right', label: 'Right' },
  ]}
/>
```

Generated testIds:
- Container: `toggle-group`
- Items: `toggle-group-item-left`, `toggle-group-item-center`, `toggle-group-item-right`

### Custom TestIds

```tsx
<ToggleGroup
  options={alignOptions}
  dataTestId="text-alignment"
/>
```

Generated testIds:
- Container: `text-alignment`
- Items: `text-alignment-item-left`, `text-alignment-item-center`, `text-alignment-item-right`

### Testing with React Testing Library

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

test('should allow selection via testId', async () => {
  const user = userEvent.setup();
  const handleChange = vi.fn();

  render(
    <ToggleGroup
      options={options}
      onChange={handleChange}
      dataTestId="my-toggle"
    />
  );

  // Find container
  const container = screen.getByTestId('my-toggle');
  expect(container).toBeInTheDocument();

  // Find and interact with specific item
  const item = screen.getByTestId('my-toggle-item-left');
  await user.click(item);

  expect(handleChange).toHaveBeenCalled();
});
```

### Testing with Playwright

```typescript
test('toggle selection', async ({ page }) => {
  // Navigate to page with toggle group
  await page.goto('/my-page');

  // Find container
  const toggleGroup = page.getByTestId('toggle-group');
  await expect(toggleGroup).toBeVisible();

  // Click specific toggle item
  await page.getByTestId('toggle-group-item-center').click();

  // Verify selection state
  await expect(page.getByTestId('toggle-group-item-center')).toHaveAttribute('aria-pressed', 'true');
});
```

### Testing Multiple States

```tsx
test('should handle multiple selection mode', async () => {
  const user = userEvent.setup();

  render(
    <ToggleGroup
      variant="multiple"
      options={formatOptions}
      dataTestId="format-toggle"
    />
  );

  // Select multiple items
  await user.click(screen.getByTestId('format-toggle-item-bold'));
  await user.click(screen.getByTestId('format-toggle-item-italic'));

  // Both should be selected
  expect(screen.getByTestId('format-toggle-item-bold')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('format-toggle-item-italic')).toHaveAttribute('aria-pressed', 'true');
});
```

### Testing Disabled States

```tsx
test('should respect disabled state', async () => {
  const user = userEvent.setup();

  render(
    <ToggleGroup
      options={[
        { value: 'enabled', label: 'Enabled' },
        { value: 'disabled', label: 'Disabled', disabled: true },
      ]}
      dataTestId="mixed-toggle"
    />
  );

  const disabledItem = screen.getByTestId('mixed-toggle-item-disabled');
  expect(disabledItem).toBeDisabled();

  // Attempt to click disabled item
  await user.click(disabledItem);

  // Should remain unselected
  expect(disabledItem).toHaveAttribute('aria-pressed', 'false');
});
```

### Best Practices for Testing

1. **Use descriptive testIds**: Choose testIds that clearly identify the component's purpose
2. **Test user interactions**: Verify click events, keyboard navigation, and state changes
3. **Check accessibility**: Ensure proper ARIA attributes are present
4. **Test edge cases**: Include tests for disabled states, empty options, and special characters
5. **Verify visual states**: Test glass, gradient, and glow effects when applicable

## Common Patterns

### Toolbar Controls

Perfect for text editor toolbars, media controls, or any interface requiring multiple toggle states.

### Settings Panels

Use exclusive mode for required settings like theme selection or display modes.

### Filtering Interfaces

Multiple selection mode works well for filter controls where users can select multiple criteria.

### Form Controls

Integration with form libraries for controlled form state management.

## Looks: `segmented` and `fit`

`look="segmented"` draws the segmented control (ADR 0190): equal parts inside
ONE field border, joined by a hairline, the chosen part filled with `color`.
`look="fit"` is the same frame with parts sized to their labels (at least
40 x 40). `tone` picks the ground: `surface` (the paper and the divider, for a
settings question) or `field` (a field's own ground and hairline, for a control
among fields; labels stay on one line).

| prop | type | default | effect |
|---|---|---|---|
| `look` | `'grouped' \| 'segmented' \| 'fit' \| 'framed'` | `'grouped'` | How the parts are drawn. |
| `tone` | `'surface' \| 'field'` | `'surface'` | The ground of a `segmented` or `fit` control. |
| `fullWidth` | `boolean` | `true` for `segmented` | Span the row; `false` keeps equal parts as wide as the widest needs. |
| `partMinWidth` / `partMinHeight` | `number` | the look's | A part's least size, in design px (48 for a touch target). `partMinWidth` is a number here; `'content'` is the `framed` look's. |
| `partPaddingX` | `number` | the look's | A part's side padding, in spacing units. |
| `busy` | `boolean` | `false` | A save is in flight: the look stays, taps are ignored, `aria-busy` is set. |

An option's `ariaLabel` names a part whose label says too little ("2" → "a cada
2 semanas"). The same import runs on React Native (`ToggleGroup.native.tsx`);
see `NATIVE-NOTES.md` beside it.

```tsx
<ToggleGroup
  look="segmented"
  tone="field"
  fullWidth={false}
  partMinWidth={120}
  partMinHeight={48}
  partPaddingX={1.5}
  variant="exclusive"
  size="sm"
  aria-label="Sells by"
  value={value}
  options={[{ value: 'unit', label: 'By unit' }, { value: 'kg', label: 'By kg' }]}
  onChange={(_event, next) => next && setValue(next)}
/>
```

