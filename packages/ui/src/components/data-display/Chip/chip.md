# Chip Component

**Purpose:** Compact tag/label with optional avatar, selection, and deletion.

```ts
interface ChipProps {
  label: string;
  variant?: 'filled' | 'outlined' | 'soft';
  size?: SizeValue; // all five stops; MUI's two heights, xs/sm small and md up medium
  /**
   * The house vocabulary, identical to Button's. `danger` and `neutral` are
   * ours and are translated at the MUI boundary. See `ColorValue`.
   */
  color?: ColorValue;
  avatarSrc?: string; // or avatar node via `avatar`
  avatar?: React.ReactNode;
  icon?: React.ReactNode; // leading icon
  selected?: boolean;
  selectable?: boolean;
  deletable?: boolean;
  disabled?: boolean;
  weight?: 'bold' | 'extrabold'; // label in 700 or 800, web and React Native (Text's names)
  labelSize?: number; // label type in design px (rem on the web, dp on native); default 13
  wrapLabel?: boolean; // a label that does not fit takes more lines and the chip grows, web and React Native
  inline?: boolean; // a pill set in a running line of text, web and React Native
  dashed?: boolean; // outlined only: the border dashed, web and React Native
  tapFloor?: boolean; // an acting chip at least 40px tall below `sm` on the web, its own height above; on native its press area reaches 40px

  onClick?: () => void; // select/toggle
  onDelete?: () => void; // shown when deletable
  deleteLabel?: string; // the delete control's accessible name, web and React Native; default `delete` (UI_LABELS[locale].common.delete)
  className?: string;
}
```

**Features**

- Filled/Outlined/Soft variants; optional avatar or icon. `soft` is a status chip: the colour's tint for a ground and, for ink, the role's own wash ink. `filled` paints the role's `main` exactly as the theme states it, and rings it with the role's `outline` where the page would swallow it. In every variant the words are held at the theme's `contrast.text`, and the border, icon and delete glyph at `contrast.nonText`, on the ground each state paints (rest, hover, focus, selected; pressed on React Native), over the page, the paper and a hovered or selected row (FUT-8232).
- Selectable (toggle) and/or deletable (× button).
- `weight="bold"` sets the label in 700 on both renderers: a chip that names where a sequence stands (a step, a status) rather than one tag among many; `extrabold` sets it in 800, for a label read from across a room.
- `wrapLabel` breaks a label that does not fit onto more lines, a word wider than the chip included, and the pill grows from its own height up: a long pt-BR status read whole at 320px. Unset, the label is one line ending in an ellipsis. It needs a parent that caps its width. With `inline`, the pill's corners are the plain chip's 16px, so many lines stay clear of them. The name and meaning of `Button`'s and `Link`'s.
- `inline` sets the chip in a running line of text: a pill as tall as its label (`labelSize` grows it), 10px from the word before it and raised 4px off the baseline, 12px of side padding on the pill and none on the label. An OUTLINED inline chip rings its label 2px wide in the label's own ink: a status inside a sentence, `2× Pizza grande (Cancelado)`. Native draws the raise as a 4px shift up (Yoga has no baseline to raise off); put the chip in a row with the text, or nest it in a `Text`.
- `dashed` dashes an OUTLINED chip's border, in the same mark as a solid border, at full strength (a `neutral` chip's in `text.secondary`): a tag for something not live. The label says that state too (the dash is never the only cue: it reaches no screen reader). Ignored on `filled` and `soft`. Every colour reads at 3:1 on the page, light and dark.
- Keyboard: Space/Enter activates; Delete/Backspace triggers remove when focused. A chip whose root takes focus (clickable, or deletable with `onDelete`) shows keyboard focus with the two-tone ring on the web, at once (it is never animated), with no prop: a 2px `text.primary` outline 2px off the pill, inside a 6px `background.paper` halo, 3:1 or more on any ground, light and dark (FUT-9291; MUI's ground change alone was 1.3:1 to 1.4:1). An accented `soft` chip keeps its ring in its own ink, held at 3:1 on the page. A disabled chip of any kind, a deletable one included, is not a tab stop (FUT-9636). Native has no keyboard focus.

**A11y**

- `role="option"` when in a listbox; otherwise `button` if clickable.
- The delete control is a `role="button"` named by `deleteLabel` (pass `"Remove <label>"` when chips sit side by side), with a 40px hit area centred on the glyph; the chip's own box is unchanged. It is its own tab stop: Enter and Space delete, with a two-tone focus ring (ink inside a page-surface halo, 3:1 on any ground), and a disabled chip takes it out of the tab order.

**Stories / Tests**

- Filled/Outlined; Dashed; With avatar; Selectable; Deletable; Disabled; Keyboard remove; Focus ring (`Tests/FocusRing`); Tap floor.

## Testing

### Test IDs

The Chip component provides test IDs for all interactive and visual elements:

| Element | Default Test ID | With Custom dataTestId |
|---------|----------------|----------------------|
| Chip container | `chip` | `{dataTestId}` |
| Chip icon | `chip-icon` | `{dataTestId}-icon` |
| Chip label | `chip-label` | `{dataTestId}-label` |
| Delete button | `chip-delete` | `{dataTestId}-delete` |

**Usage Example:**

```tsx
<Chip
  label="Status: Active"
  dataTestId="status-chip"
  deletable
  icon={<CheckIcon />}
/>

// Query in tests:
getByTestId('status-chip')          // Chip container
getByTestId('status-chip-icon')     // Icon element
getByTestId('status-chip-label')    // Label text
getByTestId('status-chip-delete')   // Delete button
```

### Testing Best Practices

#### 1. Test Chip Interactions

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Chip } from './Chip';

test('handles click interactions', async () => {
  const user = userEvent.setup();
  const handleClick = vi.fn();

  render(
    <Chip
      label="Clickable"
      dataTestId="test-chip"
      onClick={handleClick}
    />
  );

  const chip = screen.getByTestId('test-chip');
  await user.click(chip);

  expect(handleClick).toHaveBeenCalledTimes(1);
});
```

#### 2. Test Deletion Functionality

```tsx
test('handles delete action', async () => {
  const user = userEvent.setup();
  const handleDelete = vi.fn();

  render(
    <Chip
      label="Removable"
      dataTestId="remove-chip"
      deletable
      onDelete={handleDelete}
    />
  );

  const deleteButton = screen.getByTestId('remove-chip-delete');
  await user.click(deleteButton);

  expect(handleDelete).toHaveBeenCalled();
});
```

#### 3. Test Keyboard Navigation

```tsx
test('supports keyboard deletion', async () => {
  const user = userEvent.setup();
  const handleDelete = vi.fn();

  render(
    <Chip
      label="Keyboard Test"
      dataTestId="kb-chip"
      deletable
      onDelete={handleDelete}
    />
  );

  const chip = screen.getByTestId('kb-chip');
  chip.focus();
  await user.keyboard('{Delete}');

  expect(handleDelete).toHaveBeenCalled();
});
```

#### 4. Test Selection State

```tsx
test('reflects selection state', () => {
  const { rerender } = render(
    <Chip
      label="Selectable"
      dataTestId="select-chip"
      selectable
      selected={false}
    />
  );

  const chip = screen.getByTestId('select-chip');
  expect(chip).toHaveAttribute('aria-selected', 'false');

  rerender(
    <Chip
      label="Selectable"
      dataTestId="select-chip"
      selectable
      selected={true}
    />
  );

  expect(chip).toHaveAttribute('aria-selected', 'true');
});
```

#### 5. Test Icon and Avatar Rendering

```tsx
test('renders icon correctly', () => {
  render(
    <Chip
      label="With Icon"
      dataTestId="icon-chip"
      icon={<span>🎨</span>}
    />
  );

  const icon = screen.getByTestId('icon-chip-icon');
  expect(icon).toBeInTheDocument();
});

test('renders avatar correctly', () => {
  render(
    <Chip
      label="User"
      dataTestId="avatar-chip"
      avatarSrc="/avatar.jpg"
    />
  );

  const chip = screen.getByTestId('avatar-chip');
  expect(chip).toBeInTheDocument();
});
```

#### 6. Test Disabled State

```tsx
test('disables interactions when disabled', async () => {
  const user = userEvent.setup();
  const handleClick = vi.fn();

  render(
    <Chip
      label="Disabled"
      dataTestId="disabled-chip"
      disabled
      onClick={handleClick}
    />
  );

  const chip = screen.getByTestId('disabled-chip');
  await user.click(chip);

  expect(handleClick).not.toHaveBeenCalled();
  expect(chip).toHaveAttribute('disabled');
});
```

### Common Test Scenarios

#### Filter Chips

```tsx
test('filter chip group interaction', async () => {
  const user = userEvent.setup();
  const filters = ['All', 'Active', 'Inactive'];
  const [selected, setSelected] = React.useState('All');

  render(
    <div>
      {filters.map(filter => (
        <Chip
          key={filter}
          label={filter}
          dataTestId={`filter-${filter.toLowerCase()}`}
          selectable
          selected={selected === filter}
          onClick={() => setSelected(filter)}
        />
      ))}
    </div>
  );

  const activeChip = screen.getByTestId('filter-active');
  await user.click(activeChip);

  expect(activeChip).toHaveAttribute('aria-selected', 'true');
});
```

#### Tag Management

```tsx
test('tag removal in list', async () => {
  const user = userEvent.setup();
  const tags = ['React', 'TypeScript', 'Testing'];
  const [currentTags, setCurrentTags] = React.useState(tags);

  const handleRemove = (tag: string) => {
    setCurrentTags(prev => prev.filter(t => t !== tag));
  };

  render(
    <div>
      {currentTags.map(tag => (
        <Chip
          key={tag}
          label={tag}
          dataTestId={`tag-${tag.toLowerCase()}`}
          deletable
          onDelete={() => handleRemove(tag)}
        />
      ))}
    </div>
  );

  const deleteButton = screen.getByTestId('tag-react-delete');
  await user.click(deleteButton);

  expect(screen.queryByTestId('tag-react')).not.toBeInTheDocument();
});
```

#### Status Indicators

```tsx
test('status chip with color coding', () => {
  const statuses = [
    { label: 'Success', color: 'success', testId: 'status-success' },
    { label: 'Error', color: 'danger', testId: 'status-error' },
    { label: 'Warning', color: 'warning', testId: 'status-warning' },
  ];

  render(
    <div>
      {statuses.map(status => (
        <Chip
          key={status.testId}
          label={status.label}
          color={status.color}
          dataTestId={status.testId}
        />
      ))}
    </div>
  );

  expect(screen.getByTestId('status-success')).toBeInTheDocument();
  expect(screen.getByTestId('status-error')).toBeInTheDocument();
  expect(screen.getByTestId('status-warning')).toBeInTheDocument();
});
```

### Accessibility Testing

```tsx
test('has correct ARIA attributes', () => {
  render(
    <Chip
      label="Accessible"
      dataTestId="a11y-chip"
      selectable
      selected={true}
    />
  );

  const chip = screen.getByTestId('a11y-chip');
  expect(chip).toHaveAttribute('role', 'option');
  expect(chip).toHaveAttribute('aria-selected', 'true');
});

test('delete button is accessible', () => {
  render(
    <Chip
      label="Remove Me"
      dataTestId="delete-chip"
      deletable
      onDelete={() => {}}
    />
  );

  const deleteButton = screen.getByTestId('delete-chip-delete');
  expect(deleteButton).toBeInTheDocument();
});
```

### Integration Testing

```tsx
test('works within a chip group', async () => {
  const user = userEvent.setup();
  const options = ['Option 1', 'Option 2', 'Option 3'];
  const [selectedOptions, setSelectedOptions] = React.useState<string[]>([]);

  const toggleOption = (option: string) => {
    setSelectedOptions(prev =>
      prev.includes(option)
        ? prev.filter(o => o !== option)
        : [...prev, option]
    );
  };

  render(
    <div role="listbox">
      {options.map(option => (
        <Chip
          key={option}
          label={option}
          dataTestId={`option-${option.replace(/\s/g, '-').toLowerCase()}`}
          selectable
          selected={selectedOptions.includes(option)}
          onClick={() => toggleOption(option)}
        />
      ))}
    </div>
  );

  const option1 = screen.getByTestId('option-option-1');
  await user.click(option1);
  expect(option1).toHaveAttribute('aria-selected', 'true');

  const option2 = screen.getByTestId('option-option-2');
  await user.click(option2);
  expect(option2).toHaveAttribute('aria-selected', 'true');
  expect(option1).toHaveAttribute('aria-selected', 'true');
});
```
