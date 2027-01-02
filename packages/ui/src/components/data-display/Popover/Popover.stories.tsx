import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Popover, type PopoverProps } from './index';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Stack } from '../../layout/Stack';
import { Heading } from '../../typography/Heading';
import { Text } from '../../typography/Text';

const meta: Meta<typeof Popover> = {
  title: 'Overlays/Popover',
  component: Popover,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs', 'component:Popover'],
};

export default meta;
type Story = StoryObj<typeof meta>;

type DemoProps = Partial<PopoverProps> & { label?: string };

/** A button that opens its popover under itself. A `nonModal` one closes from the same button. */
const PopoverDemo = ({ children, label = 'Open Popover', ...props }: DemoProps) => {
  const [anchorEl, setAnchorEl] = React.useState<PopoverProps['anchorEl']>(null);
  return (
    <>
      <Button
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchorEl((open) => (open === null ? button : null));
        }}
      >
        {label}
      </Button>
      <Popover
        open={anchorEl !== null}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        {...props}
      >
        {children}
      </Popover>
    </>
  );
};

export const Default: Story = {
  render: () => (
    <PopoverDemo>
      <Box p={2}><Text>This is a basic popover content.</Text></Box>
    </PopoverDemo>
  ),
};

export const Variants: Story = {
  render: () => (
    <Stack direction="row" wrap gap={2}>
      <PopoverDemo variant="default">
        <Box p={2}><Text>Default variant</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="glass">
        <Box p={2}><Text>Glass variant</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="arrow">
        <Box p={2}><Text>Arrow variant</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const WithEffects: Story = {
  // `glow` and `pulse` are CSS effects of the web build; the native one draws neither.
  tags: ['native-skip'],
  render: () => (
    <Stack direction="row" wrap gap={2}>
      <PopoverDemo glow>
        <Box p={2}><Text>Glow effect</Text></Box>
      </PopoverDemo>
      <PopoverDemo pulse>
        <Box p={2}><Text>Pulse effect</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const ComplexContent: Story = {
  render: () => (
    <PopoverDemo variant="glass" maxWidth={300}>
      <Box p={2}>
        <Heading level="h6">Menu Options</Heading>
        <Stack align="start">
          <Button variant="text">Profile Settings</Button>
          <Button variant="text">Account Security</Button>
          <Button variant="text">Notifications</Button>
          <Button variant="text">Sign Out</Button>
        </Stack>
      </Box>
    </PopoverDemo>
  ),
};

export const GlassEffect: Story = {
  render: () => (
    <PopoverDemo variant="glass" glow>
      <Box p={3}><Text>Glass morphism with glow effect</Text></Box>
    </PopoverDemo>
  ),
};

export const WithArrow: Story = {
  render: () => (
    <PopoverDemo variant="arrow">
      <Box p={2}><Text>Popover with arrow pointing to anchor</Text></Box>
    </PopoverDemo>
  ),
};

export const DifferentSizes: Story = {
  render: () => (
    <Stack direction="row" wrap gap={2}>
      <PopoverDemo maxWidth={200}>
        <Box p={2}><Text>Small popover (200px max)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={400}>
        <Box p={2}><Text>Medium popover (400px max)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={600}>
        <Box p={2}><Text>Large popover (600px max)</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const CombinedEffects: Story = {
  // `glow` and `pulse` are CSS effects of the web build; the native one draws neither.
  tags: ['native-skip'],
  render: () => (
    <PopoverDemo variant="glass" glow pulse>
      <Box p={3}><Text>Combined glass, glow, and pulse effects</Text></Box>
    </PopoverDemo>
  ),
};

export const EmptyState: Story = {
  render: () => (
    <PopoverDemo>
      <Box p={3}>
        <Text color="secondary">No content available</Text>
      </Box>
    </PopoverDemo>
  ),
};

export const LoadingState: Story = {
  render: () => (
    <PopoverDemo>
      <Box p={3}>
        <Text>Loading...</Text>
      </Box>
    </PopoverDemo>
  ),
};

export const ErrorState: Story = {
  render: () => (
    <PopoverDemo>
      <Box p={3}>
        <Text color="danger">Error loading content</Text>
      </Box>
    </PopoverDemo>
  ),
};

// Required story exports for validation
export const AllVariants: Story = {
  render: () => (
    <Stack gap={4} align="center">
      <PopoverDemo variant="default">
        <Box p={2}><Text>Default variant</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="glass">
        <Box p={2}><Text>Glass variant with translucent effect</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="arrow">
        <Box p={2}><Text>Arrow variant pointing to anchor</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Stack gap={4} align="center">
      <PopoverDemo maxWidth={150}>
        <Box p={2}><Text>Extra small (150px)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={250}>
        <Box p={2}><Text>Small (250px)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={400}>
        <Box p={2}><Text>Medium (400px)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={600}>
        <Box p={3}><Text>Large (600px)</Text></Box>
      </PopoverDemo>
      <PopoverDemo maxWidth={800}>
        <Box p={4}><Text>Extra large (800px)</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack gap={4} align="center">
      <PopoverDemo>
        <Box p={2}><Text>Normal state</Text></Box>
      </PopoverDemo>
      <PopoverDemo>
        <Box p={3}>
          <Text>Loading...</Text>
        </Box>
      </PopoverDemo>
      <PopoverDemo>
        <Box p={3}>
          <Text color="danger">Error state</Text>
        </Box>
      </PopoverDemo>
      <PopoverDemo>
        <Box p={3}>
          <Text color="secondary">Empty state</Text>
        </Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <Stack direction="row" wrap gap={4} align="center">
      <PopoverDemo>
        <Box p={2}><Text>Hover over me</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="glass" glow>
        <Box p={2}><Text>Glass with glow on hover</Text></Box>
      </PopoverDemo>
      <PopoverDemo variant="arrow" pulse>
        <Box p={2}><Text>Arrow with pulse effect</Text></Box>
      </PopoverDemo>
    </Stack>
  ),
};

export const Responsive: Story = {
  parameters: {
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1280px', height: '720px' } },
      },
    },
  },
  render: () => (
    <PopoverDemo variant="glass" glow>
      <Box p={3}>
        <Heading level="h6">Responsive Popover</Heading>
        <Text>This popover adapts to different screen sizes.</Text>
        <Text size="sm" color="secondary">
          Try switching viewport sizes to see responsive behavior.
        </Text>
      </Box>
    </PopoverDemo>
  ),
};

/** The caller's own corners and caps, and a gap to the anchor, on both renderers. */
export const PaperStyle: Story = {
  render: () => (
    <PopoverDemo paperStyle={{ borderRadius: 14, borderTopLeftRadius: 2, maxWidth: 220, marginTop: 8 }}>
      <Box p={2}><Text>Rounded corners, 220 wide at most, 8 under its button</Text></Box>
    </PopoverDemo>
  ),
};

/** No ground, edge or shadow: the child draws its own box. */
export const Bare: Story = {
  render: () => (
    <PopoverDemo variant="bare" maxWidth={260} paperStyle={{ marginTop: 8 }}>
      <Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>The box around this text is the child&apos;s own</Text></Box>
    </PopoverDemo>
  ),
};

/** The raised surface: a whole divider edge and a long, soft shadow. */
export const Raised: Story = {
  render: () => (
    <PopoverDemo variant="raised" maxWidth={260} paperStyle={{ marginTop: 8 }}>
      <Box p={2}><Text>A panel that floats over a page of the same paper</Text></Box>
    </PopoverDemo>
  ),
};

/** Opens towards the larger half of the window, and a long content scrolls in the room there. */
export const FlipAndFit: Story = {
  render: () => (
    <PopoverDemo flip fit edgeGap={8} maxWidth={260} paperStyle={{ marginTop: 10 }}>
      <Stack p={2}>
        {Array.from({ length: 40 }, (_, row) => <Text key={row}>{`Row ${row + 1}`}</Text>)}
      </Stack>
    </PopoverDemo>
  ),
};

/** A notice: no backdrop, the page under it still answers, and the same button closes it. */
export const NonModal: Story = {
  render: () => (
    <PopoverDemo nonModal keepMounted label="Show or hide the notice" paperStyle={{ marginTop: 8 }}>
      <Box p={2}><Text>The button keeps working while this is open</Text></Box>
    </PopoverDemo>
  ),
};
