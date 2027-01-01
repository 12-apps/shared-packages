# Alert Component

A beautiful and versatile Alert component with multiple variants, animations, and accessibility features. Supports info, success, warning, danger, glass, and gradient styles with optional glow and pulse effects.

## Features

- Multiple visual variants (info, success, warning, danger, glass, gradient)
- Optional title and description support
- Closable/dismissible alerts with onClose callback
- Custom icon support with default icons per variant
- Glow and pulse animation effects
- Glass morphism design variant
- Gradient backgrounds with shimmer effects
- Full accessibility support with ARIA attributes
- Responsive design that adapts to container width
- Theme integration with MUI design system

## Props

### AlertProps

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `'info' \| 'success' \| 'warning' \| 'danger' \| 'glass' \| 'gradient'` | `'info'` | The visual style variant of the alert |
| `color` | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'neutral'` | - | Override color for the alert |
| `title` | `string` | - | Alert title text |
| `description` | `string` | - | Alert description text |
| `children` | `ReactNode` | - | Custom content within alert |
| `icon` | `ReactNode` | - | Custom icon for the alert |
| `showIcon` | `boolean` | `true` | Whether to show the default icon |
| `action` | `ReactNode` | - | What stands at the end, where `closable` draws its X and in its place; a bare string is drawn as text |
| `closable` | `boolean` | `false` | Whether the alert can be dismissed |
| `onClose` | `() => void` | - | Callback for dismissible alerts |
| `glow` | `boolean` | `false` | Add a glowing shadow effect |
| `pulse` | `boolean` | `false` | Add a pulsing animation effect |
| `animate` | `boolean` | `true` | Whether to animate the alert on mount |
| `dense` | `boolean` | `false` | A tighter alert, for a short notice inside a form: 12px of padding above and below (14px without it) and no padding of the icon's own. Sides, type and ink stay. Both renderers |
| `announce` | `'polite' \| 'assertive'` | - | Sets `role` and `aria-live` together — see [Accessibility](#accessibility) |
| `iconPlacement` | `'gutter' \| 'title'` | theme's `uiAlert.iconPlacement`, else `'gutter'` | Icon in its own column, or on the title's line — see [Theming](#theming) |
| `className` | `string` | - | Additional CSS classes |

## Usage Examples

### Basic Alert

```tsx
import { Alert } from '@procurement/ui';

<Alert variant="info">
  This is a basic info alert message.
</Alert>
```

### Alert with Title and Description

```tsx
<Alert 
  variant="success" 
  title="Success!" 
  description="Your action was completed successfully."
/>
```

### Closable Alert

```tsx
<Alert 
  variant="warning" 
  title="Warning" 
  closable
  onClose={() => console.log('Alert closed')}
>
  This alert can be dismissed.
</Alert>
```

### Custom Icon

```tsx
import Star from '@mui/icons-material/Star';

<Alert 
  variant="info" 
  icon={<Star />}
  title="Pro Tip"
>
  You can customize the alert icon.
</Alert>
```

### With Effects

```tsx
<Alert 
  variant="danger" 
  title="Critical Alert" 
  glow
  pulse
>
  This alert has both glow and pulse effects.
</Alert>
```

### Glass Morphism

```tsx
<Alert 
  variant="glass" 
  title="Glass Effect"
  description="This alert uses glassmorphism design with backdrop blur."
/>
```

### With one action at the end

`action` takes the place of the `closable` X on the web and on a device: the words beside it wrap, and it keeps its own size.

```tsx
<Alert
  variant="warning"
  description="Too many tries. Wait a little."
  action={<Button variant="text" size="sm" tapSize="px(40)" icon={<Icon name="Close" size="xs" />} aria-label="Close" onClick={close} />}
/>
```

### With Actions

```tsx
<Alert variant="info" title="System Update">
  <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
    <Button size="small" variant="contained">
      Update Now
    </Button>
    <Button size="small" variant="outlined">
      Later
    </Button>
  </Box>
</Alert>
```

## Variants

- **info**: Blue informational styling with info icon
- **success**: Green success styling with check icon
- **warning**: Orange warning styling with warning icon  
- **danger**: Red error styling with error icon
- **glass**: Glass morphism effect with backdrop blur
- **gradient**: Gradient background with shimmer animation; the ink follows the mode and the ends are derived from the theme's hue to hold 4.5:1

## Accessibility

The Alert component implements comprehensive accessibility features:

- Uses `role="alert"` for immediate screen reader announcement
- Derives `aria-live` from the variant: **assertive for `danger`, polite for
  every other variant** (`defaultAriaLive`)
- Proper focus management for closable alerts
- Keyboard navigation support (Enter/Space to close)
- High contrast colors meeting WCAG guidelines
- Screen reader compatible content structure

### Hover and press keep the words at the theme's number

An alert answers a pointer with a flat tint layer (6% on hover, 20% on press,
eased back over `ACTIVE.ms`), and nothing moves. The layer moves the surface
toward the ink's side, so on its own it would close the gap the words are read
across (FUT-4506).

So every ink is calculated, in `tokens/notice.ts` (FUT-8233), on every colour
that may lie under it: the ground, the tint of each state, the pulse and the
shimmer, and what a `glass` alert lets through. The number is the one the theme
declares (`contrast.text` for the words, `contrast.nonText` for the icon, the
close button at rest and the focus ring). An ink that already reads keeps its
colour, and a state writes a rule only for a part whose ink it changes, so a
host that repaints an alert's `color` reaches the title, the description and the
children, in every state.

A control placed in `children` or `action` is told the same colours: a library
`Button` there calculates its label on them. Where two colours lie so far apart
that no ink reads at the number on both, the ink is the best there is.

`ALERT_POINTER_STATES` exports both states' tint, and how far the ink may step
under it, for a theme that asserts its own tones.

`gradient` is painted opaque. Its ink follows the mode (dark text over a
light sweep, white over a deep one), and each end of the sweep is derived from
the theme's `light` and `dark` of the hue, moved toward white (light mode) or
black (dark mode) only as far as the ink needs, so the title and the
description hold the declared number over the whole sweep (judged at 21 points, not only the
ends), the shimmer included, at rest, hovered and pressed (FUT-4516). The shimmer
is stacked BEHIND the words (`isolation: isolate`, `::before` at `z-index: -1`),
so a white wash never lies over dark ink. The sweep crosses the alert's own
width at any width (it starts one alert-width to the left and ends one to the
right, so it leaves no hard edge) every 3s, and is off under
`prefers-reduced-motion` (FUT-4874). Native paints the derived first end
under the same ink (no shimmer, no pointer states, so rest only).

### `announce` — whether the alert interrupts

`role` and `aria-live` are two attributes with one meaning between them, and by
default they disagree. Every alert gets `role="alert"`, whatever its variant,
and `role="alert"` is **implicitly an assertive live region** — so an `info`
alert ships `aria-live="polite"` and an implicitly-assertive role together, and
a reader that honours the role interrupts anyway. The escape is that
`role="status"` is implicitly polite, which is knowledge a call site should not
have to carry.

`announce` carries it:

| `announce` | `role` | `aria-live` |
|---|---|---|
| `'assertive'` | `alert` | `assertive` |
| `'polite'` | `status` | `polite` |
| unset | `alert` | from the variant, as above |

```tsx
// A sentence worth hearing, that is not worth interrupting for.
<Alert variant="info" announce="polite" description="Mais 1 pessoa está nesta mesa agora." showIcon={false} />
```

An explicit `role` or `aria-live` still wins over `announce`, so a call site
that already spells either by hand keeps exactly what it spelled.

## Best Practices

1. Use appropriate variants for message severity
2. Keep alert messages concise and actionable
3. Provide close functionality for non-critical alerts
4. Use custom actions sparingly to avoid overwhelming users
5. Consider animation effects for attention but don't overuse
6. Test with screen readers for accessibility compliance

## Theming

The Alert component integrates with the MUI theme system and responds to:
- Primary/secondary color palette
- Typography variants
- Spacing tokens
- Border radius settings
- Shadow/elevation tokens

### Where the icon sits — `uiAlert.iconPlacement`

A house style, so the host states it ONCE on its theme rather than at each call:

```ts
createTheme({ uiAlert: { iconPlacement: 'title' } });
```

| value | layout |
|---|---|
| `'gutter'` (default) | the icon has a column of its own; title and description start to its right |
| `'title'` | the icon sits on the title's line; the description starts at the alert's edge and uses the whole line |

An alert with no title, or with `showIcon={false}`, has no title line for the
icon, so `'title'` renders as `'gutter'`. A call site that must differ passes
`iconPlacement`, which wins over the theme. Web only.

In the gutter the alert's own icon is 22px and sits on the first line, 14px from
the words, in every variant; on the web it does not move on mount. An `icon` you
pass is drawn at the size you gave it.

## Testing

### Test IDs

| Test ID | Element | Description |
|---------|---------|-------------|
| `alert` | Alert container | Main alert wrapper element |
| `alert-icon` | Icon | Alert severity icon |
| `alert-title` | Title | Alert title text |
| `alert-message` | Message | Alert message content |
| `alert-title-row` | Row | Icon and title together (`iconPlacement: 'title'` only) |
| `alert-close` | Button | Close button (when closable) |

Custom test IDs can be provided via the `dataTestId` prop:
```typescript
<Alert dataTestId="custom-alert" />
// Results in: custom-alert, custom-alert-icon, custom-alert-title, etc.
```

### Testing Best Practices

**Wait for Component to Render:**
```typescript
const alert = await canvas.findByTestId('alert');
expect(alert).toBeInTheDocument();
```

**Test Close Interaction:**
```typescript
const closeButton = await canvas.findByTestId('alert-close');
await userEvent.click(closeButton);
expect(onClose).toHaveBeenCalled();
```

**Test Different Severities:**
```typescript
const alert = await canvas.findByTestId('alert');
expect(alert).toHaveAttribute('role', 'alert');
expect(alert).toHaveClass('MuiAlert-standardSuccess');
```

### Common Test Scenarios

1. **Basic Rendering** - Verify alert renders with message
2. **Severity Variants** - Test all severity types (success, error, warning, info)
3. **Closable Alert** - Test close button functionality
4. **With Title** - Verify title renders correctly
5. **Accessibility** - Verify ARIA attributes and role