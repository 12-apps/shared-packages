# Switch Component

## Overview

The Switch component is a highly customizable toggle control that allows users to switch between checked and unchecked states. It provides extensive visual styling options, animations, and full accessibility support while maintaining a clean, modern interface.

## Features

- **Multiple Variants**: default, iOS, Android, Material Design, and label styles
- **Color Themes**: primary, secondary, success, warning, danger, neutral
- **Size Options**: xs, sm, md, lg, xl
- **Special Effects**: glow, glass morphism, gradient, pulse, ripple animations
- **Loading States**: Built-in loading spinner with disabled interaction
- **Icon Support**: Custom on/off icons with smooth transitions
- **Label Text**: On/off text display within the switch track
- **Accessibility**: Full ARIA support, keyboard navigation, screen reader compatible
- **Label Positioning**: start, end, top, bottom positioning options
- **Error States**: Error styling with helper text support

## Usage

```tsx
import { Switch } from '@procurement/ui';

// Basic usage
<Switch checked={isChecked} onChange={handleChange} />

// With label
<Switch
  label="Enable notifications"
  checked={isChecked}
  onChange={handleChange}
/>

// With description and helper text
<Switch
  label="Dark mode"
  description="Switch to dark theme"
  helperText="This setting will apply to all pages"
  checked={isDarkMode}
  onChange={toggleDarkMode}
/>

// iOS style with icons
<Switch
  variant="ios"
  onIcon={<CheckIcon />}
  offIcon={<CloseIcon />}
  checked={isEnabled}
  onChange={handleToggle}
/>

// With special effects
<Switch
  variant="gradient"
  glow
  pulse
  label="Premium feature"
  checked={isPremium}
  onChange={togglePremium}
/>
```

## Props

| Prop            | Type                                                                          | Default     | Description                                      |
| --------------- | ----------------------------------------------------------------------------- | ----------- | ------------------------------------------------ |
| `variant`       | `'default' \| 'ios' \| 'android' \| 'label' \| 'material'`                    | `'default'` | Visual style variant                             |
| `color`         | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'neutral'` | `'primary'` | Color theme                                      |
| `size`          | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'`                                        | `'md'`      | Switch size                                      |
| `label`         | `string`                                                                      | -           | Label text displayed next to switch              |
| `description`   | `string`                                                                      | -           | Description text below the label                 |
| `glow`          | `boolean`                                                                     | `false`     | Adds glow animation effect when checked          |
| `glass`         | `boolean`                                                                     | `false`     | Applies glass morphism effect                    |
| `gradient`      | `boolean`                                                                     | `false`     | Adds gradient background effect                  |
| `labelPosition` | `'start' \| 'end' \| 'top' \| 'bottom'`                                       | `'end'`     | Position of the label relative to switch         |
| `onIcon`        | `ReactNode`                                                                   | -           | Icon to display when switch is on                |
| `offIcon`       | `ReactNode`                                                                   | -           | Icon to display when switch is off               |
| `onText`        | `string`                                                                      | -           | Text to display in track when switch is on       |
| `offText`       | `string`                                                                      | -           | Text to display in track when switch is off      |
| `error`         | `boolean`                                                                     | `false`     | Error state flag                                 |
| `helperText`    | `string`                                                                      | -           | Helper or error text displayed below             |
| `trackWidth`    | `number`                                                                      | -           | Custom width for the switch track                |
| `trackHeight`   | `number`                                                                      | -           | Custom height for the switch track               |
| `checked`       | `boolean`                                                                     | -           | Checked state (controlled component)             |
| `onChange`      | `(event, checked) => void`                                                    | -           | Change event handler                             |
| `animated`      | `boolean`                                                                     | `true`      | Enable/disable animations                        |
| `loading`       | `boolean`                                                                     | `false`     | Shows loading spinner and disables switch        |
| `loadingLabel`  | `string`                                                                      | `loading`   | React Native only: the busy spinner's accessible name (`UI_LABELS[locale].common.loading`) |
| `ripple`        | `boolean`                                                                     | `false`     | Enable ripple effect on interaction              |
| `pulse`         | `boolean`                                                                     | `false`     | Enable pulse animation on thumb                  |
| `tapSize`       | `number`                                                                      | -           | Least width and height a finger can press, in design px (`44`); the drawing and the row do not change |
| `disabled`      | `boolean`                                                                     | `false`     | Disables switch interaction                      |
| `dataTestId`    | `string`                                                                      | -           | Custom test ID for testing                       |
| `onClick`       | `(event) => void`                                                             | -           | Click event handler                              |
| `onFocus`       | `(event) => void`                                                             | -           | Focus event handler                              |
| `onBlur`        | `(event) => void`                                                             | -           | Blur event handler                               |

## Variants

### Default

Standard Material-UI switch styling with smooth transitions.

```tsx
<Switch label="Default switch" checked={checked} onChange={handleChange} />
```

### iOS

Apple iOS-style switch with rounded appearance and subtle shadows.

```tsx
<Switch variant="ios" label="iOS style" checked={checked} onChange={handleChange} />
```

### Android

Google Material Design switch with squared corners and bold shadows.

```tsx
<Switch variant="android" label="Android style" checked={checked} onChange={handleChange} />
```

### Label

Switch with text labels (on/off) displayed within the track.

```tsx
<Switch
  variant="label"
  onText="ON"
  offText="OFF"
  checked={checked}
  onChange={handleChange}
/>
```

### Material

Material Design 3 switch with modern rounded rectangular thumb.

```tsx
<Switch variant="material" label="Material Design" checked={checked} onChange={handleChange} />
```

## Color Themes

All color themes integrate with your application's theme:

```tsx
<Switch color="primary" label="Primary" />
<Switch color="secondary" label="Secondary" />
<Switch color="success" label="Success" />
<Switch color="warning" label="Warning" />
<Switch color="danger" label="Danger" />
<Switch color="neutral" label="Neutral" />
```

## Sizes

Available sizes from extra small to extra large:

```tsx
<Switch size="xs" label="Extra Small" />
<Switch size="sm" label="Small" />
<Switch size="md" label="Medium" />
<Switch size="lg" label="Large" />
<Switch size="xl" label="Extra Large" />
```

## Special Effects

### Glow Effect

Adds an animated glow effect when the switch is checked:

```tsx
<Switch glow label="Glow effect" checked={checked} onChange={handleChange} />
```

### Glass Morphism

Applies a modern glass morphism effect with blur and transparency:

```tsx
<Switch glass label="Glass effect" checked={checked} onChange={handleChange} />
```

### Gradient

Adds gradient background with shimmer animation:

```tsx
<Switch gradient label="Gradient effect" checked={checked} onChange={handleChange} />
```

### Pulse Animation

Adds a pulse animation to the switch thumb:

```tsx
<Switch pulse label="Pulse effect" checked={checked} onChange={handleChange} />
```

### Ripple Effect

Adds a ripple animation on hover:

```tsx
<Switch ripple label="Ripple effect" checked={checked} onChange={handleChange} />
```

## Loading State

Show a loading spinner and disable interaction:

```tsx
<Switch
  loading
  label="Saving..."
  checked={checked}
  onChange={handleChange}
/>
```

## Error State

Display error styling with helper text:

```tsx
<Switch
  error
  label="Enable feature"
  helperText="This field is required"
  checked={checked}
  onChange={handleChange}
/>
```

## Label Positioning

Control the position of the label relative to the switch:

```tsx
// Label at the end (default)
<Switch labelPosition="end" label="Label at end" />

// Label at the start
<Switch labelPosition="start" label="Label at start" />

// Label on top
<Switch labelPosition="top" label="Label on top" />

// Label at bottom
<Switch labelPosition="bottom" label="Label at bottom" />
```

## Icons

Add custom icons that transition based on the switch state:

```tsx
import Check from '@mui/icons-material/Check';
import Close from '@mui/icons-material/Close';

<Switch
  onIcon={<Check />}
  offIcon={<Close />}
  label="With icons"
  checked={checked}
  onChange={handleChange}
/>
```

## Accessibility

- **The label names the control.** `label` renders a real `<label for>` pointing
  at the input, so the switch announces by its visible words and clicking those
  words toggles it. Pass `aria-label` only where there is no visible label —
  with one, it would override the text on screen.
- **The id is minted for you.** An explicit `id` (or `inputProps.id`) wins;
  otherwise each instance gets its own from `useId`. Do not derive one from a
  test id: two call sites sharing a test id would share a `for`, and the second
  label would toggle the first control.
- **`description` and `helperText` are described, not named.** Both are linked
  by `aria-describedby` and stay out of the accessible name — a two-line
  explanation read as the control's NAME is worse than no description at all. A
  caller's own `aria-describedby` is kept alongside them, not replaced.
- **Keyboard:** `Tab` to reach it, `Space` to toggle, with a visible focus ring.
- **It announces as a checkbox, not as a switch.** MUI's `SwitchBase` renders an
  `<input type="checkbox">` and this component does not override the role.
  Earlier revisions of this document claimed `role="switch"`; that was never
  true. Announcing as a checkbox is correct and understood — do not "fix" it by
  hand-setting the role without also handling `aria-checked`.
- **The tap target is the LABEL.** `SWITCH_SIZES.xl`, the largest, is 34px tall
  against the 40px floor, so no `size` clears it. The label carries the floor
  instead (`TAP_TARGET_MIN`). An unlabelled `Switch`, alone in a list row, asks
  for its own with `tapSize={44}`.
- **`tapSize` grows the touch area, never the drawing.** The area is at least
  that wide and tall, centred on the control, takes no room in the row and is
  invisible to assistive technology. A press on it toggles the switch once. While
  it is `disabled` or `loading` the switch does nothing, and a clickable row
  behind it hears the press, as it does with no `tapSize`. It stays at the
  number under a compact density. Where two rows sit closer than `tapSize`, a
  touch between them goes to the nearer switch, as long as BOTH set `tapSize`:
  beside a switch without it, or any other control, the area simply lies over
  what it reaches, so set it on every row of a list or on none.
- **On the web the larger area starts when its file arrives,** asked for when a
  switch with `tapSize` mounts. Until then, or if it fails to load, the switch
  works at its own size, and the next mount asks again (a browser may remember
  the failure until the page is loaded again). A press already under way when
  the file arrives ends as it began: the area starts after it. One exception: a
  finger put down beside the drawing before the switch mounts, as on a page the
  server drew, does not toggle it, and the next tap there does.
- **A switch out of sight does not answer through its `tapSize` area.** While
  the middle of the control is covered (a dialog, a sticky header) or cut off by
  the edge of a scroller, or the whole control is past the edge of the window, a
  press on the area goes to the nearest switch in sight there, else to what is
  behind it, such as a clickable row. The part of the drawing still in sight
  keeps working, as it does with no `tapSize`, and a switch partly past the edge
  of the window keeps its area.
- **A press on the area never scrolls the page or a list** to bring the switch
  into view.
- **The area never makes a list scroll:** at the edge of something that scrolls
  or clips it is cut instead. Measured in a scroller with no padding at `44`,
  where 22px each way is the whole area and the drawing sits 3.5px above the
  middle of its row: the first 44px row answers 19px above the control and the
  last one the whole 22px below; the first 36px row answers 15px above and the
  last one 21px below. An `xs` flush with the side of one loses 5px there. Give
  the scroller padding where that matters.
- **The area covers whatever sits close to the control:** anything closer to the
  control than the area reaches, so leave that gap before another control: 5px
  on each side of an `xs` at `44`, nothing beside an `md`.

### Keyboard Shortcuts

- `Tab`: Navigate to switch
- `Space`: Toggle switch state
- `Shift + Tab`: Navigate to previous element

## Best Practices

1. **Use meaningful labels**: Provide clear, concise labels that describe what the switch controls

2. **Consider label position**: Use `labelPosition="start"` for long labels or descriptions

3. **Provide feedback**: Use loading states for async operations

4. **Use semantic colors**: Match colors to the action intent (success for enabling features, danger for destructive toggles)

5. **Add helper text**: Provide context about what the switch does

6. **Avoid nested switches**: Don't place switches inside clickable containers

7. **Test accessibility**: Ensure keyboard navigation and screen reader support

8. **Consider mobile**: Use appropriate sizes for touch targets (minimum 44x44px)

## Examples

### Alone in a List Row

```tsx
<Switch
  tapSize={44}
  checked={active}
  onChange={handleChange}
  inputProps={{ 'aria-label': 'Show this message' }}
/>
```

### Settings Toggle

```tsx
<Switch
  label="Email notifications"
  description="Receive updates via email"
  checked={emailEnabled}
  onChange={handleEmailToggle}
/>
```

### Feature Flag

```tsx
<Switch
  variant="ios"
  color="success"
  label="Beta features"
  helperText="Enable experimental features (may be unstable)"
  checked={betaEnabled}
  onChange={toggleBeta}
/>
```

### Dark Mode Toggle

```tsx
<Switch
  variant="material"
  onIcon={<DarkModeIcon />}
  offIcon={<LightModeIcon />}
  label="Dark mode"
  checked={isDarkMode}
  onChange={toggleDarkMode}
/>
```

### Premium Feature

```tsx
<Switch
  variant="gradient"
  glow
  color="warning"
  label="Premium mode"
  description="Unlock premium features"
  checked={isPremium}
  onChange={togglePremium}
  disabled={!hasSubscription}
  helperText={!hasSubscription ? "Requires active subscription" : undefined}
/>
```

### Async Toggle

```tsx
<Switch
  label="Auto-save"
  loading={isSaving}
  checked={autoSave}
  onChange={handleAutoSaveToggle}
/>
```

## Ink on the track

The thumb, both words of the `label` variant and the icons all take the ink
that reads on the track, at the ratio the theme declares, NOT a stated white. The checked track is
`palette.main` — the one surface a white-labelled host picks — so a pale brand
gets dark ink and reads as ON, where a white knob on a pale bar reads as OFF.
Under `gradient` the whole bar is considered, not just the colour in the middle
of it: a brand's own colour stays, and the two ends move until the ink reads on
them. A disabled switch keeps its words quiet and still read
(`contrast.disabledLabel`).

The RESTING thumb stays white by design: that track is `action.disabled` washed
over the page, which no tenant chooses.

## Theming

The Switch component integrates with MUI's theme system:

```tsx
const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2',
    },
    success: {
      main: '#4caf50',
    },
  },
});
```

## Performance

- Component uses React.forwardRef for ref forwarding
- Styled with MUI's styled API for optimal performance
- Animation effects use CSS keyframes for smooth 60fps animations
- Conditional rendering of icons to minimize DOM nodes
- Memoized color calculations to reduce re-renders

## Testing

### Test IDs

The Switch component includes `data-testid` attributes for reliable testing:

| Test ID                     | Element        | Description                                             |
| --------------------------- | -------------- | ------------------------------------------------------- |
| `switch`                    | Switch input   | Main switch input element (default)                     |
| `{dataTestId}`              | Switch input   | Switch input with custom testId                         |
| `switch-container`          | Container Box  | Wrapper containing switch, label, and helper text       |
| `{dataTestId}-container`    | Container Box  | Container with custom testId                            |
| `switch-label`              | Typography     | Label text element (when label is provided)             |
| `{dataTestId}-label`        | Typography     | Label with custom testId                                |
| `switch-helper`             | FormHelperText | Helper text element (when helperText is provided)       |
| `{dataTestId}-helper`       | FormHelperText | Helper text with custom testId                          |

### Testing Best Practices

**Wait for Switch to Render:**
```typescript
const switchElement = await canvas.findByTestId('switch');
expect(switchElement).toBeInTheDocument();
```

**Test with Custom TestId:**
```typescript
<Switch dataTestId="dark-mode-switch" label="Dark Mode" />

const switchElement = await canvas.findByTestId('dark-mode-switch');
const container = await canvas.findByTestId('dark-mode-switch-container');
const label = await canvas.findByTestId('dark-mode-switch-label');
expect(switchElement).toBeInTheDocument();
expect(container).toBeInTheDocument();
expect(label).toHaveTextContent('Dark Mode');
```

**Test Interactions:**
```typescript
const switchElement = await canvas.findByTestId('switch');
await userEvent.click(switchElement);
expect(onChange).toHaveBeenCalledWith(expect.anything(), true);

// Toggle again
await userEvent.click(switchElement);
expect(onChange).toHaveBeenCalledWith(expect.anything(), false);
```

**Test Keyboard Navigation:**
```typescript
const switchElement = await canvas.findByTestId('switch');
switchElement.focus();
await userEvent.keyboard(' '); // Space key
expect(onChange).toHaveBeenCalled();
```

**Test States:**
```typescript
// Loading state
const loadingSwitch = await canvas.findByTestId('switch');
expect(loadingSwitch).toBeDisabled();
const loadingIndicator = container.querySelector('[class*="spin"]');
expect(loadingIndicator).toBeInTheDocument();

// Error state with helper text
const helperText = await canvas.findByTestId('switch-helper');
expect(helperText).toHaveTextContent('Error message');
expect(helperText).toHaveClass('Mui-error');

// Disabled state
const disabledSwitch = await canvas.findByTestId('switch');
expect(disabledSwitch).toBeDisabled();
expect(disabledSwitch).toHaveAttribute('aria-disabled', 'true');
```

**Test Checked State:**
```typescript
// Checked
<Switch dataTestId="test-switch" checked={true} />
const switchElement = await canvas.findByTestId('test-switch');
expect(switchElement).toBeChecked();
expect(switchElement).toHaveAttribute('aria-checked', 'true');

// Unchecked
<Switch dataTestId="test-switch" checked={false} />
expect(switchElement).not.toBeChecked();
expect(switchElement).toHaveAttribute('aria-checked', 'false');
```

**Test Accessibility:**
```typescript
const switchElement = await canvas.findByRole('switch');
expect(switchElement).toHaveAttribute('aria-label');

// With label
const switchWithLabel = await canvas.findByRole('switch', { name: /enable notifications/i });
expect(switchWithLabel).toBeInTheDocument();

// With helper text
const helperTextId = switchElement.getAttribute('aria-describedby');
expect(helperTextId).toBeTruthy();
const helperText = document.getElementById(helperTextId);
expect(helperText).toHaveTextContent('Helper text message');
```

**Test Variants:**
```typescript
// iOS variant
<Switch dataTestId="ios-switch" variant="ios" />
const iosSwitch = await canvas.findByTestId('ios-switch');
expect(iosSwitch.closest('.MuiSwitch-root')).toBeInTheDocument();

// With icons
<Switch
  dataTestId="icon-switch"
  onIcon={<CheckIcon />}
  offIcon={<CloseIcon />}
  checked={true}
/>
const iconContainer = container.querySelector('[role="img"]');
expect(iconContainer).toBeInTheDocument();
```

**Test Special Effects:**
```typescript
// Glow effect
<Switch dataTestId="glow-switch" glow checked={true} />
const glowSwitch = await canvas.findByTestId('glow-switch');
const track = glowSwitch.nextElementSibling;
expect(track).toHaveStyle({ animation: expect.stringContaining('glow') });

// Gradient effect
<Switch dataTestId="gradient-switch" gradient checked={true} />
const gradientTrack = gradientSwitch.nextElementSibling;
expect(gradientTrack).toHaveStyle({ background: expect.stringContaining('gradient') });
```

### Common Test Scenarios

1. **Basic Rendering** - Verify switch renders correctly
2. **Toggle State** - Test switching between checked and unchecked
3. **Controlled Component** - Verify checked prop controls state
4. **Change Handler** - Test onChange callback with correct arguments
5. **Loading State** - Verify loading spinner and disabled interaction
6. **Error State** - Test error styling and helper text
7. **Disabled State** - Verify switch cannot be toggled when disabled
8. **Variants** - Test all visual variants (default, iOS, Android, material, label)
9. **Sizes** - Test all size options (xs, sm, md, lg, xl)
10. **Colors** - Test all color themes
11. **Label Positioning** - Test all label positions (start, end, top, bottom)
12. **Icons** - Test on/off icon rendering and transitions
13. **Text Labels** - Test on/off text in track
14. **Special Effects** - Test glow, glass, gradient, pulse, ripple
15. **Keyboard Navigation** - Test Space key toggle
16. **Focus Management** - Test focus and blur events
17. **Accessibility** - Verify ARIA attributes and screen reader support
18. **Helper Text** - Test helper text display and association
19. **Custom Dimensions** - Test trackWidth and trackHeight props
20. **Animations** - Test animated prop and animation effects

## Density

Every dimension `Switch` draws — the track's width/height, the switchBase's
own padding, the thumb's size, and the CHECKED thumb's own travel distance —
comes from `SWITCH_SIZES` (`Switch.metrics.ts`) written through `rem(theme,
px)` (`Switch.styles.ts`'s `switchSx`/`switchBaseSx`), the same vocabulary
every other size in this package uses (`tokens/relative.ts`). So `Switch`
already scales with a theme's density (`theme.typography.fontSize`) with no
help from `@12-apps/ui/tokens`' `switchDensityOverrides()` — that override
targets bare `MuiSwitch.styleOverrides`, which this component's own `sx`
(applied via `styled(MuiSwitch, ...)` in `Switch.parts.tsx`) always outranks,
so it never reaches this component at all (it exists for a raw
`@mui/material/Switch` consumer instead, such as a host's own `Table.tsx`
density-toggle column).

This is why `Switch`'s numbers (`xs`/`sm`/`md`/`lg`/`xl`) are its OWN design
scale, not MUI's `size="small"`/`"medium"` literals — and why a density change
(`density: 'compact'`, factor 0.9) shrinks every one of them, including the
checked thumb's own offset, with no separate wiring: FUT-2767's own
real-Chromium proof (`tokens/density-overrides.test.stories.tsx`'s
`ui-switch-*` cases) measures a `size="md"` switch at 45×23.4 (from
50×26 at `density: 'normal'`) with the checked thumb's gap from the track's
own edge shrinking from 1px to 0.9px in lock-step — not staying pinned at a
now-oversized offset the way an UN-scaled `transform: translateX(20px)`
would.

## Related Components

- Checkbox - For multi-select scenarios
- Radio - For exclusive selection from a group
- ToggleButton - For visual toggle with button appearance
- FormControlLabel - For wrapping form controls with labels
