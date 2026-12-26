import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Bookmark,
  Clock,
  CreditCard,
  Heart,
  Italic,
  LayoutGrid,
  Monitor,
  Moon,
  Star,
  Sun,
  TriangleAlert,
  Underline,
} from 'lucide-react';
import React from 'react';
import { expect, fn,userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../test-utils/must';

import { ToggleGroup } from './ToggleGroup';
import { SIZE_VALUES } from '../../../tokens/scales';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';

const meta: Meta<typeof ToggleGroup> = {
  title: 'Form/ToggleGroup/Tests',
  component: ToggleGroup,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:ToggleGroup'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Test options for different scenarios
const formatOptions = [
  { value: 'bold', label: 'Bold', icon: <Bold size={16} /> },
  { value: 'italic', label: 'Italic', icon: <Italic size={16} /> },
  { value: 'underline', label: 'Underline', icon: <Underline size={16} /> },
];

const alignOptions = [
  { value: 'left', label: 'Left', icon: <AlignLeft size={16} /> },
  { value: 'center', label: 'Center', icon: <AlignCenter size={16} /> },
  { value: 'right', label: 'Right', icon: <AlignRight size={16} /> },
];

const themeOptions = [
  { value: 'light', label: 'Light', icon: <Sun size={16} /> },
  { value: 'dark', label: 'Dark', icon: <Moon size={16} /> },
  { value: 'system', label: 'System', icon: <Monitor size={16} /> },
];

const actionOptions = [
  { value: 'like', label: 'Like', icon: <Heart size={16} /> },
  { value: 'star', label: 'Star', icon: <Star size={16} /> },
  { value: 'bookmark', label: 'Save', icon: <Bookmark size={16} /> },
];

const optionsWithDisabled = [
  { value: 'option1', label: 'Available', icon: <Star size={16} /> },
  { value: 'option2', label: 'Disabled', icon: <Heart size={16} />, disabled: true },
  { value: 'option3', label: 'Available', icon: <Bookmark size={16} /> },
];

// Component for controlled testing
const ControlledBasicInteraction = () => {
  const [value, setValue] = React.useState<string>('');
  
  return (
    <ToggleGroup
      options={alignOptions}
      variant="single"
      value={value}
      onChange={(_, newValue) => setValue(newValue || '')}
    />
  );
};

// 1. Basic Interaction Tests
export const BasicInteraction: Story = {
  render: () => <ControlledBasicInteraction />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test initial state
    const toggleButtons = canvas.getAllByRole('button');
    expect(toggleButtons).toHaveLength(3);

    // Test clicking a button
    await userEvent.click(must(toggleButtons[0]));

    // Verify button state changes 
    await waitFor(() => {
      expect(toggleButtons[0]).toHaveAttribute('aria-pressed', 'true');
    });
  },
};

// 2. Form Interaction Tests
export const FormInteraction: Story = {
  args: {
    options: formatOptions,
    variant: 'multiple',
    onChange: fn(),
    value: [],
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    const toggleButtons = canvas.getAllByRole('button');

    // Test multiple selection
    await userEvent.click(must(toggleButtons[0])); // Bold
    await userEvent.click(must(toggleButtons[2])); // Underline

    // Verify both calls were made
    await waitFor(() => {
      expect(args.onChange).toHaveBeenCalledTimes(2);
    });

    // Test deselection
    await userEvent.click(must(toggleButtons[0])); // Unselect Bold

    await waitFor(() => {
      expect(args.onChange).toHaveBeenCalledTimes(3);
    });
  },
};

// 3. Keyboard Navigation Tests
export const KeyboardNavigation: Story = {
  args: {
    options: alignOptions,
    variant: 'single',
    onChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    const firstButton = must(canvas.getAllByRole('button')[0]);

    // Focus the first button without activating it — a click here would
    // fire onChange itself, and the assertions below count the calls made
    // by Space and Enter.
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- clicking would perform the action under test
    firstButton.focus();
    await waitFor(() => {
      expect(firstButton).toHaveFocus();
    });

    // Test Tab navigation between buttons (MUI default behavior)
    await userEvent.tab();
    const secondButton = canvas.getAllByRole('button')[1];
    await waitFor(() => {
      expect(secondButton).toHaveFocus();
    });

    // Test Space key activation
    await userEvent.keyboard(' ');
    await waitFor(() => {
      expect(args.onChange).toHaveBeenCalled();
    });

    // Test Enter key activation
    await userEvent.keyboard('{Enter}');
    await waitFor(() => {
      expect(args.onChange).toHaveBeenCalledTimes(2);
    });
  },
};

// 4. Screen Reader Tests
export const ScreenReader: Story = {
  args: {
    options: themeOptions,
    variant: 'single',
    'aria-label': 'Theme selector',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test ARIA attributes
    const toggleGroup = canvas.getByRole('group');
    expect(toggleGroup).toBeInTheDocument();

    // Test button roles and labels
    const buttons = canvas.getAllByRole('button');

    buttons.forEach((button, index) => {
      // MUI ToggleButton doesn't explicitly set role="button" as it's implicit
      expect(button.tagName.toLowerCase()).toBe('button');
      expect(button).toHaveAttribute('aria-pressed');

      // Verify accessible names
      const option = must(themeOptions[index]);
      expect(button).toHaveAccessibleName(expect.stringContaining(option.label));
    });
  },
};

// 5. Focus Management Tests
export const FocusManagement: Story = {
  args: {
    options: actionOptions,
    variant: 'single',
    onChange: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Named rather than indexed: a positional lookup silently follows whatever
    // order the options happen to render in, so it keeps passing after a
    // reorder while no longer testing what it says it does.
    const likeButton = canvas.getByRole('button', { name: /like/i });
    const starButton = canvas.getByRole('button', { name: /star/i });

    // Test initial focus
    await userEvent.click(likeButton);
    await waitFor(() => {
      expect(likeButton).toHaveFocus();
    });

    // Test focus moves correctly with tab navigation
    await userEvent.tab();
    await waitFor(() => {
      expect(starButton).toHaveFocus();
    });

    // Test focus doesn't get lost after selection
    await userEvent.click(starButton);
    await waitFor(() => {
      expect(starButton).toHaveFocus();
    });
  },
};

// 6. Responsive Design Tests
export const ResponsiveDesign: Story = {
  args: {
    options: formatOptions,
    size: 'md',
  },
  globals: { viewport: { value: 'xxs', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test component renders on small screens
    const toggleGroup = canvas.getByRole('group');
    expect(toggleGroup).toBeInTheDocument();

    // Test buttons are still accessible
    const buttons = canvas.getAllByRole('button');
    expect(buttons).toHaveLength(3);

    // Test buttons maintain minimum touch target size (44px)
    buttons.forEach((button) => {
      const styles = window.getComputedStyle(button);
      const height = parseInt(styles.height);
      expect(height).toBeGreaterThanOrEqual(40); // Allow some margin for borders/padding
    });
  },
};

// 7. Theme Variations Tests
export const ThemeVariations: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {(['primary', 'secondary', 'success', 'warning', 'danger'] as const).map((color) => (
        <Box key={color}>
          <Typography variant="h6" gutterBottom sx={{ textTransform: 'capitalize' }}>
            {color}
          </Typography>
          <ToggleGroup color={color} options={alignOptions} data-testid={`toggle-group-${color}`} />
        </Box>
      ))}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test each color variant renders
    const colors = ['primary', 'secondary', 'success', 'warning', 'danger'];

    for (const color of colors) {
      const toggleGroup = canvas.getByTestId(`toggle-group-${color}`);
      expect(toggleGroup).toBeInTheDocument();

      // Test buttons within each color variant
      const buttons = within(toggleGroup).getAllByRole('button');
      expect(buttons).toHaveLength(3);
    }
  },
};

// 8. Visual States Tests
export const VisualStates: Story = {
  // Reads the glass frame's CSS backdrop blur, which React Native core does not have (NATIVE-NOTES.md).
  tags: ['native-skip'],
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Normal State
        </Typography>
        <ToggleGroup options={alignOptions} data-testid="normal" />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          With Disabled Options
        </Typography>
        <ToggleGroup options={optionsWithDisabled} data-testid="disabled" />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Effect
        </Typography>
        <ToggleGroup options={themeOptions} glass data-testid="glass" />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Gradient Effect
        </Typography>
        <ToggleGroup options={actionOptions} gradient color="secondary" data-testid="gradient" />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Size Variations
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {(SIZE_VALUES).map((size) => (
            <ToggleGroup
              key={size}
              options={formatOptions}
              size={size}
              data-testid={`size-${size}`}
            />
          ))}
        </Box>
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test normal state
    const normalGroup = canvas.getByTestId('normal');
    expect(normalGroup).toBeInTheDocument();

    // Test disabled options
    const disabledGroup = canvas.getByTestId('disabled');
    const disabledButtons = within(disabledGroup).getAllByRole('button');
    expect(disabledButtons[1]).toBeDisabled();
    expect(disabledButtons[0]).not.toBeDisabled();
    expect(disabledButtons[2]).not.toBeDisabled();

    // Test glass effect - verify backdrop filter and styling
    const glassGroup = canvas.getByTestId('glass');
    expect(glassGroup).toBeInTheDocument();
    
    // Verify glass effect styling is applied
    const styles = window.getComputedStyle(glassGroup);
    expect(styles.backdropFilter).toContain('blur');
    expect(styles.backgroundColor).not.toBe('transparent');
    expect(parseInt(styles.padding)).toBeGreaterThan(0);

    // Test gradient effect
    const gradientGroup = canvas.getByTestId('gradient');
    expect(gradientGroup).toBeInTheDocument();

    // Test size variations
    const sizes = SIZE_VALUES;
    for (const size of sizes) {
      const sizeGroup = canvas.getByTestId(`size-${size}`);
      expect(sizeGroup).toBeInTheDocument();

      const buttons = within(sizeGroup).getAllByRole('button');
      expect(buttons).toHaveLength(3);
    }
  },
};

// 9. Performance Tests
const performanceOptions = Array.from({ length: 20 }, (_, i) => ({
  value: `option-${i}`,
  label: `Option ${i + 1}`,
  icon: <Star size={16} />,
}));

// ToggleGroup has no internal state of its own — it renders whatever `value`
// it is given. Storybook's default args-driven render never updates that
// value on click, so, like the other controlled stories above, this one
// holds it in useState.
const ControlledPerformance = () => {
  const [value, setValue] = React.useState<string[]>([]);

  return (
    <ToggleGroup
      options={performanceOptions}
      variant="multiple"
      value={value}
      onChange={(_, newValue) => setValue((newValue as string[]) ?? [])}
    />
  );
};

export const Performance: Story = {
  render: () => <ControlledPerformance />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // All twenty options render — the assertion the wall-clock budgets that used
    // to sit here were standing in for. A millisecond threshold measures the
    // machine running the story, not the component, and the timings were
    // already padded to 100ms and 600ms to survive CI.
    const buttons = canvas.getAllByRole('button');
    expect(buttons).toHaveLength(20);

    // Clicking a spread of them, by name, still exercises the multi-select path.
    for (const label of ['Option 1', 'Option 6', 'Option 11']) {
      await userEvent.click(canvas.getByRole('button', { name: new RegExp(label + '$') }));
    }

    await waitFor(() => {
      expect(canvas.getByRole('button', { name: /Option 11$/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  },
};

// 10. Edge Cases Tests
export const EdgeCases: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Single Option
        </Typography>
        <ToggleGroup
          options={[{ value: 'only', label: 'Only Option' }]}
          data-testid="single-option"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Empty Labels
        </Typography>
        <ToggleGroup
          options={[
            { value: 'icon1', label: '', icon: <Heart size={16} /> },
            { value: 'icon2', label: '', icon: <Star size={16} /> },
          ]}
          data-testid="empty-labels"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Long Labels
        </Typography>
        <ToggleGroup
          options={[
            { value: 'long1', label: 'This is a very long label that might wrap' },
            { value: 'long2', label: 'Another extremely long label for testing purposes' },
          ]}
          data-testid="long-labels"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          All Disabled
        </Typography>
        <ToggleGroup
          options={[
            { value: 'dis1', label: 'Disabled 1', disabled: true },
            { value: 'dis2', label: 'Disabled 2', disabled: true },
          ]}
          data-testid="all-disabled"
        />
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test single option
    const singleOption = canvas.getByTestId('single-option');
    const singleButtons = within(singleOption).getAllByRole('button');
    expect(singleButtons).toHaveLength(1);

    // Test empty labels (icon-only buttons)
    const emptyLabels = canvas.getByTestId('empty-labels');
    const emptyLabelButtons = within(emptyLabels).getAllByRole('button');
    expect(emptyLabelButtons).toHaveLength(2);

    // Test long labels
    const longLabels = canvas.getByTestId('long-labels');
    const longLabelButtons = within(longLabels).getAllByRole('button');
    expect(longLabelButtons).toHaveLength(2);

    // Test all disabled
    const allDisabled = canvas.getByTestId('all-disabled');
    const disabledButtons = within(allDisabled).getAllByRole('button');
    expect(disabledButtons).toHaveLength(2);
    disabledButtons.forEach((button) => {
      expect(button).toBeDisabled();
    });
  },
};

// Component for controlled glow testing
const ControlledGlowTest = () => {
  const [normalValue, setNormalValue] = React.useState<string>('');
  const [glassValue, setGlassValue] = React.useState<string>('');
  const [gradientValue, setGradientValue] = React.useState<string>('');
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, p: 4, backgroundColor: '#f0f0f0' }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Normal Toggle Group
        </Typography>
        <ToggleGroup 
          options={alignOptions} 
          data-testid="normal-group"
          value={normalValue}
          onChange={(_, newValue) => setNormalValue(newValue || '')}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Effect Toggle Group
        </Typography>
        <ToggleGroup 
          options={alignOptions} 
          glass
          data-testid="glass-group"
          value={glassValue}
          onChange={(_, newValue) => setGlassValue(newValue || '')}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glass + Gradient Toggle Group
        </Typography>
        <ToggleGroup 
          options={themeOptions}
          glass
          gradient
          color="secondary"
          data-testid="glass-gradient-group"
          value={gradientValue}
          onChange={(_, newValue) => setGradientValue(newValue || '')}
        />
      </Box>
    </Box>
  );
};

// 11. Glow Effect Tests
export const GlowEffectTest: Story = {
  // Reads the glass frame's CSS backdrop blur, which React Native core does not have (NATIVE-NOTES.md).
  tags: ['native-skip'],
  render: () => <ControlledGlowTest />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test normal group (no glass)
    const normalGroup = canvas.getByTestId('normal-group');
    const normalStyles = window.getComputedStyle(normalGroup);
    expect(normalStyles.backdropFilter).toBe('none');
    // CSS transparent can be rendered as rgba(0, 0, 0, 0)
    expect(normalStyles.backgroundColor).toMatch(/transparent|rgba\(0,\s*0,\s*0,\s*0\)/);

    // Test glass effect group
    const glassGroup = canvas.getByTestId('glass-group');
    const glassStyles = window.getComputedStyle(glassGroup);
    
    // Verify glass-specific styling
    expect(glassStyles.backdropFilter).toContain('blur(20px)');
    expect(glassStyles.backgroundColor).toContain('rgba');
    expect(parseInt(glassStyles.padding)).toBe(4);
    expect(glassStyles.borderRadius).not.toBe('0px');
    expect(glassStyles.border).toContain('1px solid');

    // Test glass + gradient combination
    const glassGradientGroup = canvas.getByTestId('glass-gradient-group');
    const glassGradientStyles = window.getComputedStyle(glassGradientGroup);
    
    // Verify glass effect is still applied
    expect(glassGradientStyles.backdropFilter).toContain('blur(20px)');
    expect(glassGradientStyles.backgroundColor).toContain('rgba');

    // Test interaction with glass effect
    const glassButtons = within(glassGroup).getAllByRole('button');
    
    // Click a button and verify glass effect is maintained
    await userEvent.click(must(glassButtons[1]));
    
    await waitFor(() => {
      const updatedStyles = window.getComputedStyle(glassGroup);
      expect(updatedStyles.backdropFilter).toContain('blur(20px)');
      // For uncontrolled mode, check aria-pressed
      expect(glassButtons[1]).toHaveAttribute('aria-pressed', 'true');
    });

    // Test that gradient effect works on selected button
    const gradientButtons = within(glassGradientGroup).getAllByRole('button');
    await userEvent.click(must(gradientButtons[0]));
    
    await waitFor(() => {
      const buttonStyles = window.getComputedStyle(must(gradientButtons[0]));
      // Selected button should have gradient (linear-gradient in background)
      expect(buttonStyles.background).toContain('linear-gradient');
    });
  },
};

// 12. Integration Tests
const IntegrationComponent = () => {
  const [singleValue, setSingleValue] = React.useState<string>('');
  const [multipleValue, setMultipleValue] = React.useState<string[]>([]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Text Alignment
        </Typography>
        <ToggleGroup
          variant="single"
          options={alignOptions}
          value={singleValue}
          onChange={(_, value) => setSingleValue(value || '')}
          data-testid="alignment-group"
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Selected: {singleValue || 'None'}
        </Typography>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Text Formatting
        </Typography>
        <ToggleGroup
          variant="multiple"
          options={formatOptions}
          value={multipleValue}
          onChange={(_, value) => setMultipleValue(value || [])}
          color="secondary"
          data-testid="formatting-group"
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Selected: {multipleValue.join(', ') || 'None'}
        </Typography>
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Preview Text
        </Typography>
        <Typography
          variant="body1"
          sx={{
            fontWeight: multipleValue.includes('bold') ? 'bold' : 'normal',
            fontStyle: multipleValue.includes('italic') ? 'italic' : 'normal',
            textDecoration: multipleValue.includes('underline') ? 'underline' : 'none',
            textAlign: (singleValue as 'left' | 'center' | 'right' | undefined) || 'left',
            border: 1,
            borderColor: 'divider',
            p: 2,
            borderRadius: 1,
          }}
          data-testid="preview-text"
        >
          This is preview text showing the applied formatting and alignment.
        </Typography>
      </Box>
    </Box>
  );
};

export const Integration: Story = {
  render: () => <IntegrationComponent />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test alignment integration
    const alignmentGroup = canvas.getByTestId('alignment-group');
    const alignButtons = within(alignmentGroup).getAllByRole('button');

    await userEvent.click(must(alignButtons[1])); // Center align

    const previewText = canvas.getByTestId('preview-text');
    await waitFor(() => {
      const styles = window.getComputedStyle(previewText);
      expect(styles.textAlign).toBe('center');
    });

    // Test formatting integration
    const formattingGroup = canvas.getByTestId('formatting-group');
    const formatButtons = within(formattingGroup).getAllByRole('button');

    await userEvent.click(must(formatButtons[0])); // Bold
    await waitFor(() => {
      const styles = window.getComputedStyle(previewText);
      expect(styles.fontWeight).toBe('700');
    });

    await userEvent.click(must(formatButtons[1])); // Italic
    await waitFor(() => {
      const styles = window.getComputedStyle(previewText);
      expect(styles.fontStyle).toBe('italic');
    });
  },
};

// 13. TestId Tests
export const TestIds: Story = {
  render: () => {
    const TestIdComponent = () => {
      const [defaultValue, setDefaultValue] = React.useState<string>('');
      const [customValue, setCustomValue] = React.useState<string>('');
      const [iconValue, setIconValue] = React.useState<string>('');
      const [disabledValue, setDisabledValue] = React.useState<string>('');

      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Box>
            <Typography variant="h6" gutterBottom>
              Default TestId
            </Typography>
            <ToggleGroup
              options={alignOptions}
              value={defaultValue}
              onChange={(_, val) => setDefaultValue(val || '')}
            />
          </Box>

          <Box>
            <Typography variant="h6" gutterBottom>
              Custom TestId
            </Typography>
            <ToggleGroup
              options={formatOptions}
              dataTestId="custom-toggle"
              value={customValue}
              onChange={(_, val) => setCustomValue(val || '')}
            />
          </Box>

          <Box>
            <Typography variant="h6" gutterBottom>
              TestId with Icons
            </Typography>
            <ToggleGroup
              options={themeOptions}
              dataTestId="icon-toggle"
              value={iconValue}
              onChange={(_, val) => setIconValue(val || '')}
            />
          </Box>

          <Box>
            <Typography variant="h6" gutterBottom>
              TestId with Disabled Options
            </Typography>
            <ToggleGroup
              options={optionsWithDisabled}
              dataTestId="disabled-toggle"
              value={disabledValue}
              onChange={(_, val) => setDisabledValue(val || '')}
            />
          </Box>
        </Box>
      );
    };

    return <TestIdComponent />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test default testId
    const defaultGroup = canvas.getByTestId('toggle-group');
    expect(defaultGroup).toBeInTheDocument();

    // Test default item testIds
    expect(canvas.getByTestId('toggle-group-item-left')).toBeInTheDocument();
    expect(canvas.getByTestId('toggle-group-item-center')).toBeInTheDocument();
    expect(canvas.getByTestId('toggle-group-item-right')).toBeInTheDocument();

    // Test custom testId
    const customGroup = canvas.getByTestId('custom-toggle');
    expect(customGroup).toBeInTheDocument();

    // Test custom item testIds
    expect(canvas.getByTestId('custom-toggle-item-bold')).toBeInTheDocument();
    expect(canvas.getByTestId('custom-toggle-item-italic')).toBeInTheDocument();
    expect(canvas.getByTestId('custom-toggle-item-underline')).toBeInTheDocument();

    // Test testIds with icons
    const iconGroup = canvas.getByTestId('icon-toggle');
    expect(iconGroup).toBeInTheDocument();
    expect(canvas.getByTestId('icon-toggle-item-light')).toBeInTheDocument();
    expect(canvas.getByTestId('icon-toggle-item-dark')).toBeInTheDocument();
    expect(canvas.getByTestId('icon-toggle-item-system')).toBeInTheDocument();

    // Test testIds with disabled options
    const disabledGroup = canvas.getByTestId('disabled-toggle');
    expect(disabledGroup).toBeInTheDocument();

    const enabledItem = canvas.getByTestId('disabled-toggle-item-option1');
    const disabledItem = canvas.getByTestId('disabled-toggle-item-option2');
    const anotherEnabledItem = canvas.getByTestId('disabled-toggle-item-option3');

    expect(enabledItem).not.toBeDisabled();
    expect(disabledItem).toBeDisabled();
    expect(anotherEnabledItem).not.toBeDisabled();

    // Test interaction with testIds
    await userEvent.click(enabledItem);
    await waitFor(() => {
      expect(enabledItem).toHaveAttribute('aria-pressed', 'true');
    });

    // Verify disabled item remains disabled and cannot be interacted with
    // Note: We don't attempt to click disabled items as they have pointer-events: none
    await waitFor(() => {
      expect(disabledItem).toHaveAttribute('aria-pressed', 'false');
      expect(disabledItem).toBeDisabled();
    });
  },
};

// Component for controlled testId testing
const ControlledTestIdComponent = () => {
  const [value, setValue] = React.useState<string>('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Controlled Toggle with TestId
        </Typography>
        <ToggleGroup
          variant="single"
          options={alignOptions}
          value={value}
          onChange={(_, newValue) => setValue(newValue || '')}
          dataTestId="controlled-toggle"
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Selected: {value || 'None'}
        </Typography>
      </Box>
    </Box>
  );
};

// 14. TestId Controlled Component Test
export const TestIdControlled: Story = {
  render: () => <ControlledTestIdComponent />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test controlled component with testIds
    const group = canvas.getByTestId('controlled-toggle');
    expect(group).toBeInTheDocument();

    // Test items are accessible by testId
    const leftButton = canvas.getByTestId('controlled-toggle-item-left');
    const centerButton = canvas.getByTestId('controlled-toggle-item-center');
    const rightButton = canvas.getByTestId('controlled-toggle-item-right');

    expect(leftButton).toBeInTheDocument();
    expect(centerButton).toBeInTheDocument();
    expect(rightButton).toBeInTheDocument();

    // Test clicking via testId updates state
    await userEvent.click(leftButton);
    await waitFor(() => {
      expect(leftButton).toHaveAttribute('aria-pressed', 'true');
    });

    // Test clicking another button
    await userEvent.click(centerButton);
    await waitFor(() => {
      expect(centerButton).toHaveAttribute('aria-pressed', 'true');
      expect(leftButton).toHaveAttribute('aria-pressed', 'false');
    });

    // Test clicking the same button deselects in single mode
    await userEvent.click(centerButton);
    await waitFor(() => {
      expect(centerButton).toHaveAttribute('aria-pressed', 'false');
    });
  },
};

// 15. TestId with Special Characters
export const TestIdSpecialCharacters: Story = {
  args: {
    options: [
      { value: 'option-with-dash', label: 'With Dash' },
      { value: 'option_with_underscore', label: 'With Underscore' },
      { value: 'option.with.dots', label: 'With Dots' },
      { value: 'option123', label: 'With Numbers' },
    ],
    dataTestId: 'special-chars-toggle',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test group testId
    const group = canvas.getByTestId('special-chars-toggle');
    expect(group).toBeInTheDocument();

    // Test items with special characters in values
    expect(canvas.getByTestId('special-chars-toggle-item-option-with-dash')).toBeInTheDocument();
    expect(canvas.getByTestId('special-chars-toggle-item-option_with_underscore')).toBeInTheDocument();
    expect(canvas.getByTestId('special-chars-toggle-item-option.with.dots')).toBeInTheDocument();
    expect(canvas.getByTestId('special-chars-toggle-item-option123')).toBeInTheDocument();
  },
};

// 16. The selected option keeps its colour hovered and focused (FUT-3831)
function SelectedFillComponent(): React.JSX.Element {
  const [value, setValue] = React.useState<string | null>('week');
  return (
    <ToggleGroup
      options={[
        { value: 'week', label: 'Semana' },
        { value: 'day', label: 'Dia' },
      ]}
      value={value}
      onChange={(_event, next: string | null) => setValue(next)}
      dataTestId="selected-fill"
    />
  );
}

/** "rgb(r, g, b)" / "rgba(r, g, b, a)" → its alpha (1 when opaque). */
const alphaOf = (colour: string): number => {
  const parts = colour.match(/[\d.]+/g) ?? [];
  return parts.length === 4 ? Number(parts[3]) : 1;
};

export const SelectedKeepsItsFill: Story = {
  render: () => <SelectedFillComponent />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const day = canvas.getByTestId('selected-fill-item-day');
    await userEvent.click(day);
    await waitFor(() => expect(day).toHaveAttribute('aria-pressed', 'true'));
    const resting = getComputedStyle(day);
    // Clicked, the option is focused AND under the pointer: before the fix MUI's selected-hover
    // grey (a translucent fill) replaced the colour's own opaque fill.
    await userEvent.hover(day);
    await waitFor(() => expect(alphaOf(getComputedStyle(day).backgroundColor)).toBe(1));
    expect(getComputedStyle(day).color).toBe(resting.color);
    await userEvent.unhover(day);
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await waitFor(() => expect(alphaOf(getComputedStyle(day).backgroundColor)).toBe(1));
  },
};

/** FUT-4063: the chosen option drawn neutral, whatever the brand colour. */
export const QuietSelection: Story = {
  // Reads the quiet ring as a CSS inset box-shadow; native draws it as a 1px border (NATIVE-NOTES.md).
  tags: ['native-skip'],
  args: {
    variant: 'exclusive',
    selection: 'quiet',
    size: 'sm',
    options: [
      { value: 'day', label: 'Dia' },
      { value: 'week', label: 'Semana' },
    ],
    value: 'week',
    dataTestId: 'quiet-grain',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await step('The chosen option is pressed and ringed in the text ink, not filled', async () => {
      const week = canvas.getByTestId('quiet-grain-item-week');
      await expect(week).toHaveAttribute('aria-pressed', 'true');
      const style = getComputedStyle(week);
      await expect(style.boxShadow).toContain('inset');
      // Neutral: the ink's channels are equal (a grey), never a hue.
      const [r = 0, g = 0, b = 0] = (style.color.match(/\d+(\.\d+)?/g) ?? []).map(Number);
      await expect(r === g && g === b).toBe(true);
    });
  },
};

const FLOOR_CHOICES = [
  { value: 'pending', label: 'Pendentes', count: 3, Glyph: Clock },
  { value: 'urgent', label: 'Urgentes', count: 1, Glyph: TriangleAlert },
  { value: 'all', label: 'Todas', count: 12, Glyph: LayoutGrid },
  { value: 'cards', label: 'Comandas', count: 4, Glyph: CreditCard },
];

/** A floor filter as a screen asks for it: three choices at the box's width, or four that never shrink under their names. */
const FloorFilter = ({ choices, id, width }: { choices: number; id: string; width: number }) => {
  const [value, setValue] = React.useState<string | null>('pending');
  const options = FLOOR_CHOICES.slice(0, choices).map(({ Glyph, count, ...option }) => {
    const ink = option.value === value ? 'inverseDefault' as const : 'main' as const;
    return {
      ...option,
      icon: (
        <Stack direction="row" align="center" gap={0.5} dataTestId={`${id}-glyph-${option.value}`}>
          <Text ink={ink} lineHeight={1}><Glyph size={16} aria-hidden /></Text>
          <Text ink={ink} size="sm" weight="bold">{count}</Text>
        </Stack>
      ),
    };
  });
  return (
    <Box data-testid={`${id}-box`} sx={{ width, overflowX: 'auto' }}>
      <ToggleGroup
        look="framed"
        variant="exclusive"
        frame="raised"
        selection="inverse"
        iconPosition="top"
        labelWeight="regular"
        labelSize={12}
        partMinHeight={46}
        partPaddingX={0.75}
        partMinWidth={choices === 4 ? 'content' : undefined}
        options={options}
        value={value}
        onChange={(_, next: string | null) => setValue(next ?? value)}
        aria-label={`Filtro do salão, ${choices} escolhas`}
        dataTestId={id}
      />
    </Box>
  );
};

const edges = (element: Element) => element.getBoundingClientRect();

/** How wide an element's own words are drawn, whatever its box cuts. */
function inkWidth(element: Element): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
}

/**
 * FUT-9158: the floor's filter on the framed look. Both renderers draw the
 * same box model here, so the measures hold in the native Storybook too.
 */
export const FramedFloorFilter: Story = {
  render: () => (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <FloorFilter choices={3} id="floor-three" width={300} />
      <FloorFilter choices={4} id="floor-four" width={240} />
    </Box>
  ),
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'aria-allowed-attr', enabled: true },
          { id: 'aria-valid-attr-value', enabled: true },
          { id: 'button-name', enabled: true },
        ],
      },
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const part = (id: string, value: string) => canvas.getByTestId(`${id}-item-${value}`);

    await step('Each choice is named by its label and says whether it is chosen', async () => {
      await expect(part('floor-three', 'pending')).toHaveAccessibleName(expect.stringContaining('Pendentes'));
      await expect(part('floor-three', 'pending')).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(part('floor-three', 'all'));
      await waitFor(() => expect(part('floor-three', 'all')).toHaveAttribute('aria-pressed', 'true'));
      await expect(part('floor-three', 'pending')).toHaveAttribute('aria-pressed', 'false');
    });

    await step('The icon and count sit above the label, 1px over it', async () => {
      const glyph = edges(canvas.getByTestId('floor-three-glyph-urgent'));
      const label = edges(within(part('floor-three', 'urgent')).getByText('Urgentes'));
      await expect(Math.round(label.top - glyph.bottom)).toBe(1);
      await expect(Math.abs((glyph.left + glyph.right) / 2 - (label.left + label.right) / 2)).toBeLessThan(1);
    });

    await step('Measured: a part sits 8px inside the frame\'s border, and two parts 8px apart', async () => {
      const frame = edges(canvas.getByTestId('floor-three'));
      const first = edges(part('floor-three', 'pending'));
      const second = edges(part('floor-three', 'urgent'));
      // The frame's 1px border, its 4px padding and the part's 4px margin; the two margins between parts.
      await expect(Math.round(first.left - frame.left)).toBe(9);
      await expect(Math.round(first.top - frame.top)).toBe(9);
      await expect(Math.round(second.left - first.right)).toBe(8);
    });

    await step('Three choices fill the box in equal parts', async () => {
      const widths = ['pending', 'urgent', 'all'].map((value) => edges(part('floor-three', value)).width);
      await expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
      await expect(Math.round(edges(canvas.getByTestId('floor-three')).width)).toBe(300);
    });

    await step('Four choices keep every label whole, so the strip is wider than its box and scrolls', async () => {
      const box = canvas.getByTestId('floor-four-box');
      await waitFor(() => expect(edges(canvas.getByTestId('floor-four')).width).toBeGreaterThan(edges(box).width));
      for (const { value, label } of FLOOR_CHOICES) {
        const words = within(part('floor-four', value)).getByText(label);
        await expect(inkWidth(words)).toBeLessThanOrEqual(edges(words).width + 0.5);
      }
    });
  },
};
