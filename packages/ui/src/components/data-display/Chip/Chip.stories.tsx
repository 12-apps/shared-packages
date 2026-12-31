import Face from '@mui/icons-material/Face';
import Star from '@mui/icons-material/Star';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { Chip } from './Chip';
import { Text } from '../../typography/Text/Text';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Chip> = {
  title: 'Indicators/Chip',
  component: Chip,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Compact tag/label component with optional avatar, selection, and deletion functionality. Supports keyboard navigation and accessibility features.',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    label: {
      control: 'text',
      description: 'Text content displayed in the chip',
    },
    variant: {
      control: 'select',
      options: ['filled', 'outlined', 'soft'],
      description: 'Visual style variant',
    },
    size: {
      control: 'select',
      options: SIZE_VALUES,
      description: 'Size of the chip',
    },
    color: {
      control: 'select',
      options: COLOR_VALUES,
      description: 'Theme color token — a closed set; `error` is the destructive one',
    },
    avatarSrc: {
      control: 'text',
      description: 'Source URL for avatar image',
    },
    selected: {
      control: 'boolean',
      description: 'Current selection state',
    },
    selectable: {
      control: 'boolean',
      description: 'Enables selection toggle capability',
    },
    deletable: {
      control: 'boolean',
      description: 'Shows delete button',
    },
    disabled: {
      control: 'boolean',
      description: 'Disables all interactions',
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: 'Default Chip',
  },
};

export const Outlined: Story = {
  args: {
    label: 'Outlined Chip',
    variant: 'outlined',
  },
};

export const WithAvatar: Story = {
  args: {
    label: 'Avatar Chip',
    avatarSrc: 'https://mui.com/static/images/avatar/1.jpg',
  },
};

export const WithIcon: Story = {
  args: {
    label: 'Icon Chip',
    icon: <Face />,
  },
};

export const Selectable: Story = {
  args: {
    label: 'Selectable',
    selectable: true,
    selected: false,
  },
};

export const Selected: Story = {
  args: {
    label: 'Selected',
    selectable: true,
    selected: true,
  },
};

export const Deletable: Story = {
  args: {
    label: 'Deletable',
    deletable: true,
    onDelete: () => {},
  },
};

export const Disabled: Story = {
  args: {
    label: 'Disabled',
    disabled: true,
  },
};

/**
 * `tapFloor`: an acting chip is at least 40px tall below `sm` (the tap-target
 * floor), its own height above; on native its press area reaches 40px.
 */
export const TapFloor: Story = {
  args: {
    label: 'Compare plans',
    size: 'sm',
    variant: 'outlined',
    tapFloor: true,
    onClick: () => undefined,
    dataTestId: 'chip-tap-floor',
  },
};

export const SmallSize: Story = {
  args: {
    label: 'Small',
    size: 'sm',
  },
};

export const MediumSize: Story = {
  args: {
    label: 'Medium',
    size: 'md',
  },
};

export const LargeSize: Story = {
  args: {
    label: 'Large',
    size: 'lg',
  },
};

export const AllSizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      <Chip label="Small" size="sm" />
      <Chip label="Medium" size="md" />
      <Chip label="Large" size="md" />
    </div>
  ),
};

export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      <Chip label="Filled" variant="filled" />
      <Chip label="Outlined" variant="outlined" />
    </div>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
      <Chip label="Default" />
      <Chip label="Selected" selectable selected />
      <Chip label="Deletable" deletable onDelete={() => {}} />
      <Chip label="Disabled" disabled />
      <Chip label="With Avatar" avatarSrc="https://mui.com/static/images/avatar/1.jpg" />
      <Chip label="With Icon" icon={<Star />} />
    </div>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
      <Chip label="Clickable" onClick={() => {}} />
      <Chip label="Selectable" selectable />
      <Chip label="Deletable" deletable onDelete={() => {}} />
      <Chip label="Combined" selectable deletable onClick={() => {}} onDelete={() => {}} />
    </div>
  ),
};

export const Responsive: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {Array.from({ length: 10 }, (_, i) => (
          <Chip key={i} label={`Tag ${i + 1}`} size="sm" />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {Array.from({ length: 8 }, (_, i) => (
          <Chip key={i} label={`Category ${i + 1}`} size="md" deletable onDelete={() => {}} />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {Array.from({ length: 5 }, (_, i) => (
          <Chip key={i} label={`Filter ${i + 1}`} size="md" selectable />
        ))}
      </div>
    </div>
  ),
  parameters: {
    viewport: {
      viewports: {
        mobile: {
          name: 'Mobile',
          styles: { width: '375px', height: '667px' },
        },
        tablet: {
          name: 'Tablet',
          styles: { width: '768px', height: '1024px' },
        },
      },
    },
  },
};

export const LongContent: Story = {
  args: {
    label: 'This is a very long chip label that demonstrates text truncation behavior',
    deletable: true,
    onDelete: () => {},
  },
};

export const GlassEffect: Story = {
  render: () => (
    <div
      style={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        padding: '40px',
        borderRadius: '12px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <Chip label="Glass Filled" variant="filled" />
        <Chip label="Glass Outlined" variant="outlined" />
        <Chip
          label="Glass Avatar"
          variant="outlined"
          avatarSrc="https://mui.com/static/images/avatar/1.jpg"
        />
        <Chip label="Glass Deletable" variant="outlined" deletable onDelete={() => {}} />
      </div>
    </div>
  ),
};

/**
 * `dashed` on an outlined chip: the border dashed in the colour's `main`, a
 * `neutral` chip's in `text.secondary`. Ignored on `filled` and `soft` (last two).
 */
export const Dashed: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
      <Chip label="Neutral" variant="outlined" color="neutral" dashed dataTestId="dashed-neutral" />
      {(['primary', 'secondary', 'warning', 'info', 'success', 'danger'] as const).map((color) => (
        <Chip key={color} label={color} variant="outlined" color={color} dashed dataTestId={`dashed-${color}`} />
      ))}
      <Chip label="Selected" variant="outlined" color="neutral" dashed selectable selected dataTestId="dashed-selected" />
      <Chip label="Filled (ignored)" dashed dataTestId="dashed-filled" />
      <Chip label="Soft (ignored)" variant="soft" color="warning" dashed dataTestId="dashed-soft" />
    </div>
  ),
};

/**
 * `inline`: a status pill set in a running line, ringed 2px in its own ink.
 * With `labelSize` and `weight="extrabold"` it reads from across a room.
 */
export const Inline: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 16 }}>
      <Text size={34} weight="extrabold">
        2× Pizza grande
        <Chip label="Cancelado" variant="outlined" color="danger" inline labelSize={22} weight="extrabold" dataTestId="inline-cancelled" />
        <Chip label="Novo" variant="outlined" color="neutral" inline labelSize={22} weight="extrabold" dataTestId="inline-new" />
      </Text>
      <Text>
        Um status no meio da frase
        <Chip label="Rascunho" variant="outlined" color="primary" inline dataTestId="inline-body" />
      </Text>
    </div>
  ),
};

/** Wider than the story's chips, with no place of its own to break. */
const LONG_WORD = 'enderecobemcompridodeumalojaqualquer';

/** `wrapLabel`: a status too long for a phone's row, read whole. The chip beside it is cut, as without the prop. */
export const WrapLabel: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 16, width: 200 }}>
      <Chip label="Ativo, DNS ainda não aponta para cá" size="sm" variant="outlined" color="warning" wrapLabel dataTestId="wrap-small" />
      <Chip label="Ativo, DNS ainda não aponta para cá" color="warning" wrapLabel dataTestId="wrap-medium" />
      <Chip label={LONG_WORD} variant="soft" wrapLabel dataTestId="wrap-word" />
      <Chip label={LONG_WORD} icon={<Star />} deletable onDelete={() => undefined} wrapLabel dataTestId="wrap-word-parts" />
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', width: 200 }}>
        <Text>Loja</Text>
        <Chip label={`Ativo, DNS ainda não aponta para ${LONG_WORD}`} variant="outlined" inline wrapLabel dataTestId="wrap-inline" />
      </div>
      <Chip label="Ativo" size="sm" wrapLabel dataTestId="wrap-short" />
      <Chip label="Ativo, DNS ainda não aponta para cá" size="sm" variant="outlined" color="warning" dataTestId="wrap-off" />
    </div>
  ),
};
