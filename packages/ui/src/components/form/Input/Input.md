# Input Component

## Purpose
The Input component provides a flexible text input field with comprehensive validation, styling options, and accessibility features. It supports various input types, states, and integration with form libraries.

## Features
- Multiple visual variants (outlined, filled, glass, underline, gradient)
- Three size options (sm, md, lg)
- Support for different input types (text, email, password, number, tel, url)
- Loading states with spinner indicator
- Error states with helper text
- Floating label animations
- Visual effects (glow, pulse)
- Start and end adornments for icons
- Full keyboard navigation support
- Screen reader compatibility
- Responsive design

## Props Documentation

### Core Props
- `variant`: Visual variant of the input ('outlined' | 'filled' | 'glass' | 'underline' | 'gradient')
- `size`: Size of the input ('sm' | 'md' | 'lg')
- `label`: Label text for the input
- `placeholder`: Placeholder text
- `value`: Controlled input value
- `defaultValue`: Uncontrolled default value
- `onChange`: Change event handler
- `name`: The field's name in a web form: the key its value is sent under, and what a password manager reads. It reaches the `<input>` itself. A device has no form, so natively it is accepted, for a screen shared by both, and does nothing

### State Props
- `disabled`: Disables the input
- `readOnly`: Makes input read-only. On the web it reaches the `<input>` itself (not the field's root `<div>`); an `inputProps.readOnly` wins over it. Natively it makes the `TextInput` non-editable
- `maxLength`: The most characters the field takes; typing past it is refused, on the web and natively. On the web it reaches the `<input>` itself; an `inputProps.maxLength` wins over it
- `required`: Marks input as required
- `focusOnMount`: Focuses the field once when it mounts. On the web it asks frame after frame (up to 30, about half a second) until the field has the focus, so it holds while a sheet or a popover slides in; natively it asks the `TextInput` once, as it mounts on a page, or once its `Modal` is shown when it sits in a `Dialog`, `Drawer` or `Sheet` (on Android a moment after `onShow`, as `useFocusOnShow` does), and never blurs the field to ask again. It never takes the focus back once given
- `onSubmit`: The person's Enter. On the web it fires on a bare Enter keydown in the field's own input, after the caller's own `onKeyDown`. Shift, Ctrl, Alt or Meta+Enter is not a submit, and neither is an Enter the caller prevented, one an input method is still composing (`isComposing`, or keyCode 229), or one on an adornment's button, which stays that button's. A multiline field never submits, so its Enter is a new line, and a read-only, disabled or loading field never submits, on either platform. The Enter that submits is prevented so a form around the field does not submit it again. Natively it fires on the keyboard's return key (`onSubmitEditing`, after the caller's own), and the field keeps the focus. With `type="search"` a device labels that key "search".
- `error`: Error state flag
- `tone`: `'error' | 'warning'`. `'warning'` paints the border, the label and the helper text in the theme's warning colour (light and dark) for a value that is in doubt but still accepted. It is not announced as invalid: no `aria-invalid`. `error` is unchanged and wins when both are set. Web (every variant that draws an error edge) and native
- `helperText`: Helper or error text displayed below input
- `loading`: Shows loading spinner and disables input
- `loadingLabel`: React Native only — the busy spinner's accessible name (`string`, default `loading`; `UI_LABELS[locale].common.loading`)

### Visual Props
- `fullWidth`: Makes input take full container width (default: true)
- `floating`: Enables floating label animation
- `glow`: Adds glow effect on focus
- `pulse`: Adds pulse animation
- `align`: Where the value sits across the field, `'start' | 'center' | 'end'`. The same prop `Text` has. Unset is the platform's start side
- `weight`: How heavy the value is drawn, `'light' | 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold' | 'black'`. The same prop `Text` has. Unset is the field's regular type
- `tabularNums`: Draws every digit of the value the same width, so an amount does not jitter as it is typed. The same prop `Text` has

`align`, `weight` and `tabularNums` reach the typed value and the placeholder, never the label or the helper text, on the web and natively.

A heavy `weight` (`semibold` and up) can make a field with `fullWidth={false}` a little wider, because its width follows its font. A full-width field keeps its width.

### Adornment Props
- `startAdornment`: Content to display at the start of the input
- `endAdornment`: Content to display at the end of the input

## Usage Examples

### Basic Input
```tsx
<Input
  label="Name"
  placeholder="Enter your name"
  onChange={(e) => console.log(e.target.value)}
/>
```

### With Validation
```tsx
<Input
  label="Email"
  type="email"
  error={!isValidEmail}
  helperText={!isValidEmail ? "Please enter a valid email" : ""}
  required
/>
```

### An Amount of Money
```tsx
<Input
  variant="underline"
  aria-label="Amount in cash"
  inputMode="decimal"
  startAdornment="$"
  align="end"
  weight="medium"
  tabularNums
/>
```

### With a Warning Tone
```tsx
<Input
  label="CEP"
  tone="warning"
  helperText="We could not confirm this CEP; check it"
/>
```

### With Icons
```tsx
<Input
  label="Search"
  placeholder="Search..."
  startAdornment={<SearchIcon />}
  endAdornment={
    <IconButton onClick={handleClear}>
      <ClearIcon />
    </IconButton>
  }
/>
```

### Password Input with Toggle
```tsx
<Input
  label="Password"
  type={showPassword ? 'text' : 'password'}
  startAdornment={<LockIcon />}
  endAdornment={
    <IconButton onClick={() => setShowPassword(!showPassword)}>
      {showPassword ? <VisibilityOff /> : <Visibility />}
    </IconButton>
  }
/>
```

### Glass Morphism Style

The label of a glass field reads the page, or the `Box` it stands on: state that ground with `bg`. A ground
drawn with `sx`, a `style`, a raw `Paper` or a raw `View` is unknown to the field, so its label is held on the page
and can be unreadable there ([words on a fill](../../layout/Box/Box.md)). Measured in the dark: 2.0:1 to 3.0:1 on a
light grey panel drawn with a `style`, at least 4.5:1 on a `Box` that states its `bg`.

```tsx
<Input
  variant="glass"
  label="Glass Input"
  glow
  floating
  placeholder="Modern glass effect"
/>
```

### Loading State
```tsx
<Input
  label="Processing"
  loading
  placeholder="Please wait..."
/>
```

## The outlined entry: `@12-apps/ui/form/Input/outlined`

The same `Input`, with the same props, styles and DOM, built on a field that imports MUI's `OutlinedInput` and no other MUI input (FUT-1054).

The generic `@12-apps/ui/form/Input` chooses MUI's input at runtime from `variant`. A bundler therefore ships `OutlinedInput`, `FilledInput` and `Input` (about 7 KB raw for the last two) to every screen that renders one. The outlined entry ships only the first.

```tsx
import { Input } from '@12-apps/ui/form/Input/outlined';

<Input type="search" size="sm" aria-label="Buscar produtos" />
```

**When to use it:** a control that only ever renders the outlined family (`outlined`, `glass` or `gradient`, the variants `muiVariantFor` draws as an outline), and that sits where its bytes matter: a storefront header, a first screen, or a library component such as `CepField`.

**What it refuses:** `variant="filled"` and `variant="underline"` are type errors. They need the inputs this entry exists to leave out, so use the generic entry for them.

**What stays the same:** `__tests__/outlined-entry.test.tsx` renders both entries from the same props and compares the DOM. `__tests__/outlined-reachability.test.ts` fails if `FilledInput` or MUI's `Input` becomes reachable from this entry or from `CepField`.

**On React Native** the same subpath resolves to the native `Input` with the same three variants, and `onChange` answers `event.target.value` there too. What it leaves out is in `outlined/NATIVE-NOTES.md`.

**Reachable only through this subpath.** The entry is not re-exported from `form/Input` or from the `form` barrel, where a second `Input` would collide.

## Accessibility

### ARIA Attributes
- Proper label association with `aria-label` or `aria-labelledby`
- `aria-invalid` for error states
- `aria-required` for required fields
- `aria-describedby` for helper text association

### Keyboard Navigation
- Tab/Shift+Tab for focus navigation
- Standard text editing keyboard shortcuts
- Enter key support for form submission

### Screen Reader Support
- Clear label announcements
- Error state announcements
- Helper text announcements
- Loading state announcements

## Best Practices

1. **Always provide labels**: Use the `label` prop for accessibility
2. **Error handling**: Provide clear error messages in `helperText`
3. **Loading states**: Use `loading` prop during async operations
4. **Icon usage**: Use meaningful icons that enhance UX
5. **Validation**: Validate on blur rather than on every keystroke
6. **Required fields**: Mark required fields clearly
7. **Placeholder text**: Use placeholders as hints, not labels
8. **Size consistency**: Use consistent sizes across forms

## Performance Considerations

- The component uses React.forwardRef for proper ref forwarding
- Styled components are memoized to prevent unnecessary re-renders
- Event handlers are optimized to prevent excessive updates
- Loading state properly disables interactions

## Browser Support
- All modern browsers (Chrome, Firefox, Safari, Edge)
- Mobile browsers (iOS Safari, Chrome Mobile)
- Responsive design for all screen sizes
- Touch-friendly interaction areas
- The browser's own controls inside the field (the `type="search"` clear ×, date and number pickers) are drawn for the theme's mode: the web input declares `color-scheme` from `palette.mode`, so a dark theme gets the light × (18.7:1 on the dark field, where the light-scheme × read 3.7:1, FUT-9251). The native renderer draws no ×: TextInput shows none without `clearButtonMode`, and react-native-web's reset hides the browser's.

## Testing

### Test IDs

The Input component includes `data-testid` attributes for reliable testing:

| Test ID | Element | Description |
|---------|---------|-------------|
| `{dataTestId}` | Input field | The actual input element (passed via inputProps) |

**Note:** The `data-testid` is applied to the `<input>` element itself, not the TextField wrapper. When querying, use `findByTestId` to target the input element directly.

### Testing Best Practices

**Wait for Input to Render:**
```typescript
const input = await canvas.findByTestId('email-input');
expect(input).toBeInTheDocument();
```

**Test User Input:**
```typescript
const input = await canvas.findByTestId('name-input');
await userEvent.type(input, 'John Doe');
expect(input).toHaveValue('John Doe');
```

**Test Disabled State:**
```typescript
const input = await canvas.findByTestId('disabled-input');
expect(input).toBeDisabled();
```

**Test Loading State:**
```typescript
// Input is disabled when loading
const loadingInput = await canvas.findByTestId('loading-input');
expect(loadingInput).toBeDisabled();

// Loading spinner appears
const spinner = canvasElement.querySelector('.MuiCircularProgress-root');
expect(spinner).toBeInTheDocument();
```

**Test Error State:**
```typescript
const input = await canvas.findByTestId('error-input');
const container = input.closest('.MuiFormControl-root');

// Check error styling
expect(container?.querySelector('.Mui-error')).toBeInTheDocument();

// Verify helper text
const helperText = container?.querySelector('.MuiFormHelperText-root');
expect(helperText).toHaveTextContent('Error message');
```

**Test with Adornments:**
```typescript
// Input with start/end adornments
const input = await canvas.findByTestId('search-input');
const container = input.closest('.MuiFormControl-root');

const startAdornment = container?.querySelector('.MuiInputAdornment-positionStart');
const endAdornment = container?.querySelector('.MuiInputAdornment-positionEnd');

expect(startAdornment).toBeInTheDocument();
expect(endAdornment).toBeInTheDocument();
```

**Test Form Integration:**
```typescript
const input = await canvas.findByTestId('form-input');
await userEvent.type(input, 'test@example.com');
await userEvent.keyboard('{Enter}');
expect(onSubmit).toHaveBeenCalled();
```

### Common Test Scenarios

1. **Basic Rendering** - Verify input renders with label and placeholder
2. **User Input** - Test typing and value changes
3. **Variants** - Test outlined, filled, glass, underline, gradient styles
4. **Sizes** - Test sm, md, lg sizing
5. **States** - Test disabled, error, loading, readonly states
6. **Adornments** - Test start/end icons and buttons
7. **Validation** - Test error states and helper text
8. **Floating Labels** - Test label animation on focus/blur
9. **Visual Effects** - Test glow and pulse animations
10. **Keyboard Navigation** - Test Tab navigation and Enter key
11. **Accessibility** - Verify ARIA attributes and screen reader support
12. **Form Integration** - Test with form libraries like React Hook Form