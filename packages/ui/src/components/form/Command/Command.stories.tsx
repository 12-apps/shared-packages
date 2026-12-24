import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';

import { Command } from './Command';
import type { CommandItem,CommandProps } from './Command.types';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';
import type { ColorValue } from '../../../tokens/scales';
import { Icon } from '../../../icons/Icon';
import AddIcon from '../../../icons/glyphs/Add';
import DeleteIcon from '../../../icons/glyphs/Delete';
import EditIcon from '../../../icons/glyphs/Edit';
import FileOpenIcon from '../../../icons/glyphs/FileOpen';
import FolderIcon from '../../../icons/glyphs/Folder';
import HomeIcon from '../../../icons/glyphs/Home';
import PersonIcon from '../../../icons/glyphs/Person';
import SaveIcon from '../../../icons/glyphs/Save';
import SearchIcon from '../../../icons/glyphs/Search';
import SettingsIcon from '../../../icons/glyphs/Settings';
import { useUiTheme } from '../../../provider/use-ui-theme';

// MUI's own `Button.color` never adopted this package's colour vocabulary —
// it has no `danger` or `neutral`, only `error` and `inherit`. The demo
// trigger button below is a plain MUI `Button`, so it needs the translation
// `Command` itself (which DOES take `ColorValue`) does not.
const muiButtonColor = (color: ColorValue): 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error' | 'inherit' =>
  color === 'danger' ? 'error' : color === 'neutral' ? 'inherit' : color;

const meta: Meta<typeof Command> = {
  title: 'Navigation/Command',
  component: Command,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs', 'component:Command'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['default', 'glass', 'gradient', 'minimal', 'elevated'],
    },
    size: {
      control: 'select',
      options: SIZE_VALUES,
    },
    color: {
      control: 'select',
      options: COLOR_VALUES,
    },
  },
};

export default meta;
type Story = StoryObj<typeof Command>;

const sampleItems: CommandItem[] = [
  // Navigation
  {
    id: '1',
    label: 'Home',
    icon: <Icon glyph={HomeIcon} />,
    shortcut: '⌘H',
    category: 'Navigation',
    action: () => {
      /* Home action */
    },
    description: 'Navigate to home page',
  },
  {
    id: '2',
    label: 'Settings',
    icon: <Icon glyph={SettingsIcon} />,
    shortcut: '⌘,',
    category: 'Navigation',
    action: () => {
      /* Settings action */
    },
    description: 'Open application settings',
  },
  {
    id: '3',
    label: 'Profile',
    icon: <Icon glyph={PersonIcon} />,
    shortcut: '⌘P',
    category: 'Navigation',
    action: () => {
      /* Profile action */
    },
    description: 'View user profile',
  },

  // Actions
  {
    id: '4',
    label: 'Search',
    icon: <Icon glyph={SearchIcon} />,
    shortcut: '⌘K',
    category: 'Actions',
    action: () => {
      /* Search action */
    },
    description: 'Open search dialog',
  },
  {
    id: '5',
    label: 'Add New Item',
    icon: <Icon glyph={AddIcon} />,
    shortcut: '⌘N',
    category: 'Actions',
    action: () => {
      /* Add action */
    },
    description: 'Create a new item',
  },
  {
    id: '6',
    label: 'Edit',
    icon: <Icon glyph={EditIcon} />,
    shortcut: '⌘E',
    category: 'Actions',
    action: () => {
      /* Edit action */
    },
    description: 'Edit current selection',
  },
  {
    id: '7',
    label: 'Delete',
    icon: <Icon glyph={DeleteIcon} />,
    shortcut: '⌘⌫',
    category: 'Actions',
    action: () => {
      /* Delete action */
    },
    description: 'Delete current selection',
    keywords: ['remove', 'trash'],
  },

  // File Operations
  {
    id: '8',
    label: 'Save',
    icon: <Icon glyph={SaveIcon} />,
    shortcut: '⌘S',
    category: 'File',
    action: () => {
      /* Save action */
    },
    description: 'Save current document',
  },
  {
    id: '9',
    label: 'Open File',
    icon: <Icon glyph={FileOpenIcon} />,
    shortcut: '⌘O',
    category: 'File',
    action: () => {
      /* Open action */
    },
    description: 'Open existing file',
  },
  {
    id: '10',
    label: 'New Folder',
    icon: <Icon glyph={FolderIcon} />,
    shortcut: '⇧⌘N',
    category: 'File',
    action: () => {
      /* Folder action */
    },
    description: 'Create new folder',
  },

  // Disabled item for testing
  {
    id: '11',
    label: 'Disabled Action',
    icon: <Icon glyph={EditIcon} />,
    shortcut: '⌘D',
    category: 'Actions',
    disabled: true,
    description: 'This action is currently disabled',
  },
];

const CommandWrapper: React.FC<CommandProps> = (props) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="contained" onClick={() => setOpen(true)}>
        Open Command Palette
      </Button>
      <Command {...props} open={open} onOpenChange={setOpen} />
    </>
  );
};

export const Default: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    placeholder: 'Type a command or search...',
    showCategories: true,
    showShortcuts: true,
    showDescriptions: true,
  },
};

export const Glass: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    variant: 'glass',
    glow: true,
    placeholder: 'Type a command...',
    showCategories: true,
    showShortcuts: true,
  },
};

/** The rows for a `gradient` palette: a device has no `currentColor`, so each icon names the surface's ink. */
const useGradientItems = (color: ColorValue = 'primary'): CommandItem[] => {
  const ink = useUiTheme().palette[color].contrastText;
  return sampleItems.map((item) => ({
    ...item,
    icon: React.isValidElement<{ color?: string }>(item.icon) ? React.cloneElement(item.icon, { color: ink }) : item.icon,
  }));
};

export const Gradient: Story = {
  render: function GradientComponent(args) {
    return <CommandWrapper {...args} items={useGradientItems(args.color)} />;
  },
  args: {
    variant: 'gradient',
    color: 'primary',
    placeholder: 'Search commands...',
    showCategories: true,
  },
};

export const WithPulse: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    variant: 'elevated',
    pulse: true,
    glow: true,
    color: 'secondary',
  },
};

export const Minimal: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    variant: 'minimal',
    showCategories: false,
    showShortcuts: false,
    showDescriptions: false,
  },
};

export const Loading: Story = {
  render: (args) => <CommandWrapper {...args} />,
  args: {
    loading: true,
    placeholder: 'Loading commands...',
  },
};

export const Empty: Story = {
  render: (args) => <CommandWrapper {...args} />,
  args: {
    items: [],
    emptyMessage: 'No commands available',
  },
};

const SizesComponent = () => {
  const [openSize, setOpenSize] = useState<string | null>(null);

  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
      {(SIZE_VALUES).map((size) => (
        <React.Fragment key={size}>
          <Button variant="outlined" onClick={() => setOpenSize(size)}>
            Size: {size.toUpperCase()}
          </Button>
          <Command
            open={openSize === size}
            onOpenChange={(open) => !open && setOpenSize(null)}
            items={sampleItems}
            size={size}
            placeholder={`Command palette (${size})`}
          />
        </React.Fragment>
      ))}
    </Box>
  );
};

export const Sizes: Story = {
  render: () => <SizesComponent />,
};

const ColorsComponent = () => {
  const [openColor, setOpenColor] = useState<string | null>(null);
  const colors = COLOR_VALUES;

  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
      {colors.map((color) => (
        <React.Fragment key={color}>
          <Button variant="contained" color={muiButtonColor(color)} onClick={() => setOpenColor(color)}>
            {color}
          </Button>
          <Command
            open={openColor === color}
            onOpenChange={(open) => !open && setOpenColor(null)}
            items={sampleItems}
            color={color}
            variant="glass"
            glow
          />
        </React.Fragment>
      ))}
    </Box>
  );
};

export const Colors: Story = {
  render: () => <ColorsComponent />,
};

export const CustomFilter: Story = {
  render: (args) => <CommandWrapper {...args} />,
  args: {
    items: sampleItems,
    customFilter: (item, search) => {
      // Custom filter that also searches shortcuts
      const searchLower = search.toLowerCase();
      return (
        item.label.toLowerCase().includes(searchLower) ||
        item.shortcut?.toLowerCase().includes(searchLower) ||
        false
      );
    },
    placeholder: 'Search by name or shortcut...',
  },
};

export const WithKeywords: Story = {
  render: (args) => {
    const itemsWithKeywords: CommandItem[] = sampleItems.map((item) => ({
      ...item,
      keywords: item.category ? [item.category.toLowerCase(), 'command'] : ['command'],
    }));

    return <CommandWrapper {...args} items={itemsWithKeywords} />;
  },
  args: {
    placeholder: 'Search with keywords...',
  },
};

const InteractiveComponent = () => {
  const [open, setOpen] = useState(false);
  const [lastAction, setLastAction] = useState<string>('');

  const interactiveItems: CommandItem[] = sampleItems.map((item) => ({
    ...item,
    action: () => {
      setLastAction(`Executed: ${item.label}`);
    },
  }));

  return (
    <Box sx={{ textAlign: 'center' }}>
      <Button variant="contained" onClick={() => setOpen(true)}>
        Open Interactive Command
      </Button>
      {lastAction && (
        <Typography variant="body2" sx={{ mt: 2 }}>
          Last action: {lastAction}
        </Typography>
      )}
      <Command
        open={open}
        onOpenChange={setOpen}
        items={interactiveItems}
        onSelect={(item) => {
          if (item.action) {
            item.action();
          }
          setOpen(false);
        }}
      />
    </Box>
  );
};

export const Interactive: Story = {
  render: () => <InteractiveComponent />,
};

// Edge Cases
export const LongText: Story = {
  render: (args) => {
    const longTextItems: CommandItem[] = [
      {
        id: '1',
        label: 'This is a very long command label that might overflow in narrow containers',
        description:
          'This is an extremely long description that tests how the component handles text overflow and wrapping in the description area. It should be truncated or wrapped appropriately.',
        shortcut: '⌘⇧⌥⌃L',
        category: 'Long Text Examples',
        icon: <Icon glyph={EditIcon} />,
      },
      {
        id: '2',
        label: 'Another super long command name that tests the component limits',
        description: 'Short desc',
        shortcut: '⌘L',
        category: 'Very Long Category Name That Tests Overflow',
        icon: <Icon glyph={SaveIcon} />,
      },
    ];

    return <CommandWrapper {...args} items={longTextItems} />;
  },
  args: {
    size: 'sm',
    placeholder: 'Test long text handling...',
  },
};

export const ManyItems: Story = {
  render: (args) => {
    const manyItems: CommandItem[] = Array.from({ length: 50 }, (_, i) => ({
      id: `item-${i}`,
      label: `Command ${i + 1}`,
      description: `Description for command ${i + 1}`,
      shortcut: `⌘${i + 1}`,
      category: `Category ${Math.floor(i / 10) + 1}`,
      icon: <Icon glyph={SearchIcon} />,
      action: () => {
        /* Command action */
      },
    }));

    return <CommandWrapper {...args} items={manyItems} />;
  },
  args: {
    placeholder: 'Search through many items...',
    maxHeight: 300,
  },
};

export const NoCategories: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    showCategories: false,
    placeholder: 'Flat list of commands...',
  },
};

export const NoShortcuts: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    showShortcuts: false,
    placeholder: 'Commands without shortcuts...',
  },
};

export const NoDescriptions: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    showDescriptions: false,
    placeholder: 'Minimal command view...',
  },
};

export const DisabledItems: Story = {
  render: (args) => {
    const disabledItems = sampleItems.map((item, index) => ({
      ...item,
      disabled: index % 2 === 0, // Disable every other item
    }));

    return <CommandWrapper {...args} items={disabledItems} />;
  },
  args: {
    placeholder: 'Mix of enabled and disabled items...',
  },
};

// Accessibility focused stories
export const AccessibilityTest: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    placeholder: 'Test keyboard navigation...',
    autoFocus: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Test keyboard navigation: Use Tab, Arrow keys, Enter, and Escape. Component should be fully keyboard accessible.',
      },
    },
  },
};

export const HighContrast: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    variant: 'elevated',
    color: 'primary',
  },
  parameters: {
    backgrounds: {
      default: 'dark',
    },
    docs: {
      description: {
        story: 'Test component visibility in high contrast and dark themes.',
      },
    },
  },
};

// Required exports for validation
export const AllVariants: Story = {
  render: function AllVariantsComponent() {
    const [openVariant, setOpenVariant] = useState<string | null>(null);
    const gradientItems = useGradientItems();
    const variants = ['default', 'glass', 'gradient', 'minimal', 'elevated'] as const;

    return (
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        {variants.map((variant) => (
          <React.Fragment key={variant}>
            <Button variant="outlined" onClick={() => setOpenVariant(variant)}>
              Variant: {variant}
            </Button>
            <Command
              open={openVariant === variant}
              onOpenChange={(open) => !open && setOpenVariant(null)}
              items={variant === 'gradient' ? gradientItems : sampleItems}
              variant={variant}
              placeholder={`Command palette (${variant})`}
              showCategories={true}
              showShortcuts={true}
              glow={variant === 'glass'}
            />
          </React.Fragment>
        ))}
      </Box>
    );
  },
};

export const AllSizes = Sizes;
export const AllStates: Story = {
  render: function AllStatesComponent() {
    const [openState, setOpenState] = useState<string | null>(null);
    const states = ['default', 'loading', 'empty', 'disabled'] as const;

    return (
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        {states.map((state) => (
          <React.Fragment key={state}>
            <Button variant="outlined" onClick={() => setOpenState(state)}>
              State: {state}
            </Button>
            <Command
              open={openState === state}
              onOpenChange={(open) => !open && setOpenState(null)}
              items={state === 'empty' ? [] : sampleItems}
              loading={state === 'loading'}
              disabled={state === 'disabled'}
              placeholder={`Command palette (${state})`}
            />
          </React.Fragment>
        ))}
      </Box>
    );
  },
};

export const InteractiveStates = Interactive;
export const Responsive: Story = {
  render: (args) => <CommandWrapper {...args} items={sampleItems} />,
  args: {
    placeholder: 'Responsive command palette...',
  },
  parameters: {
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1920px', height: '1080px' } },
      },
    },
  },
};
