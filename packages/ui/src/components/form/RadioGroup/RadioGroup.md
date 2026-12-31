# RadioGroup

A versatile radio button group component with multiple visual variants, animations, and customization options.

## Features

- **Multiple Variants**: Default, Cards, Buttons, and Segments
- **Color Themes**: Primary, Secondary, Success, Warning, Danger, Neutral
- **Size Options**: XS, SM, MD, LG, XL
- **Special Effects**: Glass morphism, Gradient, Glow effects
- **Animations**: Slide, scale, and ripple animations
- **Icons Support**: Display icons alongside labels
- **Descriptions**: Optional description text for each option
- **Flexible Layout**: Row or column direction
- **Accessibility**: Full keyboard navigation and screen reader support
- **Error States**: Built-in error handling and helper text

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `'default' \| 'cards' \| 'buttons' \| 'segments'` | `'default'` | Visual style variant |
| `color` | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'neutral'` | `'primary'` | Color theme |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Size of the radio group. `cards` at `xs`/`sm` are compact: the card's padding only, tighter gaps, a body-sized label — four fit on one row in a form. They are also flat: a 1 px divider edge, a 10 px radius, a plain tint and edge in the colour when chosen, the name in ink, no elevation, wash, glow or scale |
| `options` | `RadioOption[]` | - | Array of radio options (required) |
| `label` | `string` | - | Label for the radio group |
| `value` | `string` | - | Currently selected value |
| `onChange` | `(event, value) => void` | - | Change handler |
| `error` | `boolean` | `false` | Whether the radio group has an error |
| `helperText` | `string` | - | Help text below the radio group |
| `glassLabel` | `boolean` | `false` | Glass effect for label |
| `glow` | `boolean` | `false` | Glow effect for selected items |
| `glass` | `boolean` | `false` | Glass morphism effect |
| `gradient` | `boolean` | `false` | Gradient effect |
| `direction` | `'row' \| 'column'` | `'column'` | Layout direction |
| `columns` | `number` | — | `default` and `cards`: the options in this many equal columns, row by row (`direction` is then not read). A group with a label over 24 characters takes one column while the group is narrower than 480px, and keeps its columns from there up; short labels keep them at every width. Pick the count from the form's own width (`layout/WidthQuery`). On the web a group with a long label is an `inline-size` container, so give it a definite width (a block or a stretched flex child), not a shrink-to-fit parent |
| `showDescriptions` | `boolean` | `true` | Show option descriptions |
| `indicator` | `boolean` | `false` | `cards` only: a visible radio before each card's label (the card itself is the radio) |
| `dataTestId` | `string` | - | Test ID for component testing |

## RadioOption Interface

```typescript
interface RadioOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}
```

## Usage

### Basic Usage

```tsx
import { RadioGroup } from '@app-services-monitoring/ui';

const options = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3' },
];

<RadioGroup
  options={options}
  value={selectedValue}
  onChange={(e, value) => setSelectedValue(value)}
  label="Select an option"
/>
```

### Card Variant with Icons

```tsx
import { CreditCard, Smartphone, Banknote } from 'lucide-react';

const paymentOptions = [
  {
    value: 'card',
    label: 'Credit Card',
    icon: <CreditCard size={20} />,
    description: 'Pay with your credit or debit card',
  },
  {
    value: 'mobile',
    label: 'Mobile Pay',
    icon: <Smartphone size={20} />,
    description: 'Use your mobile wallet',
  },
  {
    value: 'cash',
    label: 'Cash',
    icon: <Banknote size={20} />,
    description: 'Pay with cash on delivery',
  },
];

<RadioGroup
  variant="cards"
  options={paymentOptions}
  value={paymentMethod}
  onChange={(e, value) => setPaymentMethod(value)}
  label="Payment Method"
  color="primary"
/>
```

### Button Variant

```tsx
import { Shield, Star, Zap } from 'lucide-react';

const priorityOptions = [
  { value: 'low', label: 'Low', icon: <Shield size={16} /> },
  { value: 'medium', label: 'Medium', icon: <Star size={16} /> },
  { value: 'high', label: 'High', icon: <Zap size={16} /> },
];

<RadioGroup
  variant="buttons"
  options={priorityOptions}
  value={priority}
  onChange={(e, value) => setPriority(value)}
  direction="row"
  color="success"
/>
```

### Segment Variant

```tsx
<RadioGroup
  variant="segments"
  options={[
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ]}
  value={period}
  onChange={(e, value) => setPeriod(value)}
  color="primary"
/>
```

### With Special Effects

```tsx
<RadioGroup
  variant="cards"
  options={options}
  value={selected}
  onChange={(e, value) => setSelected(value)}
  glass
  gradient
  glow
  glassLabel
  label="Premium Selection"
  color="primary"
/>
```

### Error State

```tsx
<RadioGroup
  options={options}
  value={selected}
  onChange={(e, value) => setSelected(value)}
  label="Required Selection"
  error={!selected}
  helperText={!selected ? 'Please select an option' : ''}
/>
```

### Disabled Options

```tsx
const options = [
  { value: 'option1', label: 'Available Option' },
  { value: 'option2', label: 'Disabled Option', disabled: true },
  { value: 'option3', label: 'Another Available Option' },
];

<RadioGroup
  options={options}
  value={selected}
  onChange={(e, value) => setSelected(value)}
/>
```

## Variants

### Default
Standard Material-UI radio buttons with labels and optional descriptions.

### Cards
Visual card-based selection with hover effects, perfect for presenting detailed options.

### Buttons
Button-style radio group with smooth transitions and active states.

### Segments
Segmented control style, ideal for compact horizontal selections.

## Accessibility

- **Every word and mark reads at the number the theme declares** (`contrast`), in the five looks, at rest, under a pointer and pressed: `tokens/radio-paint.ts` calculates each ink on what the option paints and what lies around it, and `tokens/__tests__/radio-paint.test.ts` measures it. `color` is a role of the theme; no look takes a colour of its own.
- **The picked card's description reads on its tint**, quieter than the label; `__tests__/radio-group-cards-contrast.test.tsx` measures it.
- **A disabled option is dimmed in every look**, by the theme's disabled ink. Its description keeps the ink of any other: it may say why the option is off.
- **A pressed `buttons` or `segments` option** is answered by a wash under its words; MUI's ripple, which lies over them, is not drawn. The keyboard's focus draws a ring inside the option.

- Full keyboard navigation support (Arrow keys, Space, Tab)
- ARIA labels and roles properly implemented
- Screen reader friendly
- Focus management and visible focus indicators
- Proper radio group semantics

### `cards` is a radio group

The cards variant is a `radiogroup` named by `label` (or `aria-label`), and each card is a `radio` with `aria-checked`. One Tab stop: the checked card, else the first enabled one. The arrows, Home and End move AND choose, as native radios do; Space or Enter chooses the focused card; a disabled card is skipped and announced `aria-disabled`; the focused card shows a ring in the group's colour. `indicator` adds a visible radio mark, hidden from assistive technology. An option's own `dataTestId` names its card in place of the index-based `<dataTestId>-card-<n>`; in the `default` variant it names the option's native radio input, so a test can read `checked` and click it.

## Testing

The RadioGroup component includes comprehensive test coverage with data-testid attributes for reliable automated testing.

### Test IDs Structure

When you provide a `dataTestId` prop, the component generates the following test IDs:

#### All Variants
- `{dataTestId}` - Root container
- `{dataTestId}-label` - Group label (if label prop is provided)
- `{dataTestId}-helper-text` - Helper text element (if helperText prop is provided)

#### Default Variant
- `{dataTestId}-group` - MUI RadioGroup wrapper
- `{dataTestId}-option-{index}` - FormControlLabel for each option
- `{dataTestId}-radio-{index}` - Radio button element
- `{dataTestId}-label-{index}` - Label content for each option

#### Cards Variant
- `{dataTestId}-container` - Cards container
- `{dataTestId}-card-{index}` - Individual card element
- `{dataTestId}-label-{index}` - Label text within card

#### Buttons Variant
- `{dataTestId}-container` - Buttons container
- `{dataTestId}-button-{index}` - Individual button element
- `{dataTestId}-label-{index}` - Label content within button

#### Segments Variant
- `{dataTestId}-container` - Segment container
- `{dataTestId}-segment-{index}` - Individual segment button
- `{dataTestId}-label-{index}` - Label content within segment

### Testing Examples

#### Basic Interaction Test

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RadioGroup } from './RadioGroup';

test('selects radio option on click', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'option1', label: 'Option 1' },
    { value: 'option2', label: 'Option 2' },
  ];

  render(
    <RadioGroup
      options={options}
      value=""
      onChange={onChange}
      dataTestId="my-radio"
    />
  );

  // Find radio button by test ID
  const radio1 = screen.getByTestId('my-radio-radio-0');
  await userEvent.click(radio1);

  expect(onChange).toHaveBeenCalledWith(
    expect.anything(),
    'option1'
  );
});
```

#### Card Variant Test

```tsx
test('selects card option on click', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'card1', label: 'Card 1' },
    { value: 'card2', label: 'Card 2' },
  ];

  render(
    <RadioGroup
      variant="cards"
      options={options}
      value=""
      onChange={onChange}
      dataTestId="card-radio"
    />
  );

  // Find card by test ID
  const card1 = screen.getByTestId('card-radio-card-0');
  await userEvent.click(card1);

  expect(onChange).toHaveBeenCalledWith(
    expect.anything(),
    'card1'
  );
});
```

#### Error State Test

```tsx
test('displays error state and helper text', () => {
  const options = [
    { value: 'option1', label: 'Option 1' },
  ];

  render(
    <RadioGroup
      options={options}
      value=""
      error
      helperText="This field is required"
      dataTestId="error-radio"
    />
  );

  // Verify helper text is displayed
  const helperText = screen.getByTestId('error-radio-helper-text');
  expect(helperText).toHaveTextContent('This field is required');
});
```

#### Accessibility Test

```tsx
test('supports keyboard navigation', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'option1', label: 'Option 1' },
    { value: 'option2', label: 'Option 2' },
    { value: 'option3', label: 'Option 3' },
  ];

  render(
    <RadioGroup
      options={options}
      value=""
      onChange={onChange}
      dataTestId="keyboard-radio"
    />
  );

  const radio1 = screen.getByTestId('keyboard-radio-radio-0');
  const radio2 = screen.getByTestId('keyboard-radio-radio-1');

  // Focus first radio
  radio1.focus();
  expect(radio1).toHaveFocus();

  // Arrow down to next radio
  await userEvent.keyboard('{ArrowDown}');
  expect(radio2).toHaveFocus();
});
```

#### Button Variant Test

```tsx
test('button variant selection works', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'btn1', label: 'Button 1' },
    { value: 'btn2', label: 'Button 2' },
  ];

  render(
    <RadioGroup
      variant="buttons"
      options={options}
      value=""
      onChange={onChange}
      dataTestId="button-radio"
    />
  );

  const button1 = screen.getByTestId('button-radio-button-0');
  await userEvent.click(button1);

  expect(onChange).toHaveBeenCalledWith(
    expect.anything(),
    'btn1'
  );
});
```

#### Segment Variant Test

```tsx
test('segment variant selection works', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'seg1', label: 'Segment 1' },
    { value: 'seg2', label: 'Segment 2' },
  ];

  render(
    <RadioGroup
      variant="segments"
      options={options}
      value=""
      onChange={onChange}
      dataTestId="segment-radio"
    />
  );

  const segment1 = screen.getByTestId('segment-radio-segment-0');
  await userEvent.click(segment1);

  expect(onChange).toHaveBeenCalledWith(
    expect.anything(),
    'seg1'
  );
});
```

### Playwright Example

```typescript
import { test, expect } from '@playwright/test';

test('radio group interaction', async ({ page }) => {
  await page.goto('/radio-group-demo');

  // Click first option
  await page.getByTestId('payment-radio-card-0').click();

  // Verify selection
  const selectedCard = page.getByTestId('payment-radio-card-0');
  await expect(selectedCard).toHaveAttribute('data-selected', 'true');
});
```

### Testing Best Practices

1. **Always use dataTestId**: Provide a unique `dataTestId` for reliable test selection
2. **Test all variants**: Ensure tests cover default, cards, buttons, and segments variants
3. **Verify interactions**: Test clicks, keyboard navigation, and focus management
4. **Check accessibility**: Validate ARIA attributes and screen reader compatibility
5. **Test error states**: Verify error and helper text display correctly
6. **Test disabled states**: Ensure disabled options cannot be selected

## Styling

The component supports all standard Material-UI styling approaches:
- `sx` prop
- Theme customization
- Styled components
- CSS classes

## Performance

- Optimized rendering for large option lists
- Smooth animations with CSS transitions
- Minimal re-renders using React best practices
- Efficient event handling

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
