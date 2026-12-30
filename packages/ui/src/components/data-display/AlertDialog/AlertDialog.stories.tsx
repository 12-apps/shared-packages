import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { AlertDialog } from './AlertDialog';
import Logout from '../../../icons/glyphs/Logout';
import { Icon } from '../../../icons/Icon';
import { Button } from '../../form/Button';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';

const meta: Meta<typeof AlertDialog> = {
  title: 'Overlays/AlertDialog',
  component: AlertDialog,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs', 'component:AlertDialog'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['default', 'destructive', 'glass'],
    },
    glow: {
      control: { type: 'boolean' },
    },
    pulse: {
      control: { type: 'boolean' },
    },
    loading: {
      control: { type: 'boolean' },
    },
    confirmDisabled: {
      control: { type: 'boolean' },
    },
    showCancel: {
      control: { type: 'boolean' },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Wrapper component to manage dialog state
const DialogWrapper = ({
  children,
  ...props
}: { children?: React.ReactNode } & Record<string, unknown>) => {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        Open Dialog
      </Button>
      <AlertDialog
        {...props}
        open={open}
        onClose={() => setOpen(false)}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
        }}
      >
        {children}
      </AlertDialog>
    </>
  );
};

// Basic variants
export const Default: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    title: 'Confirm Action',
    description: 'Are you sure you want to perform this action? This cannot be undone.',
  },
};

export const Destructive: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'destructive',
    title: 'Delete Account',
    description:
      'This action cannot be undone. This will permanently delete your account and remove all associated data.',
    confirmText: 'Delete Account',
    cancelText: 'Cancel',
  },
};

export const Glass: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'glass',
    title: 'Glass Effect Dialog',
    description: 'This dialog uses glassmorphism design with backdrop blur effects.',
    confirmText: 'Confirm',
  },
};

// With custom icons
export const WithCustomIcon: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'destructive',
    title: 'Delete Item',
    description: 'Are you sure you want to delete this item? This action cannot be undone.',
    icon: <Icon name="Delete" color="danger" />,
    confirmText: 'Delete',
  },
};

export const LogoutConfirmation: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    title: 'Sign Out',
    description: 'Are you sure you want to sign out of your account?',
    icon: <Icon glyph={Logout} color="primary" />,
    confirmText: 'Sign Out',
    cancelText: 'Stay Signed In',
  },
};

// Cancel as the primary: the confirm is the loss, so keeping the work is the
// filled button. The labels are long on purpose — on a phone the row stacks,
// primary on top, instead of breaking a label inside its button.
export const CancelEmphasis: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'destructive',
    emphasis: 'cancel',
    initialFocus: 'cancel',
    title: 'Discard this order?',
    description: 'You have already written 3 items. Leave now and the order is deleted.',
    confirmText: 'Discard',
    cancelText: 'Keep writing the order',
  },
};

// Without cancel button
export const WithoutCancel: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    title: 'Information',
    description: 'This is an informational dialog that only has a confirm button.',
    showCancel: false,
    confirmText: 'Got It',
  },
};

// Loading state
export const Loading: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    title: 'Processing Request',
    description: 'Please wait while we process your request...',
    loading: true,
    confirmText: 'Processing...',
  },
};

// With effects
export const WithGlow: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'default',
    glow: true,
    title: 'Important Notice',
    description: 'This dialog has a glowing effect to grab attention.',
    confirmText: 'Understood',
  },
};

export const WithPulse: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'destructive',
    pulse: true,
    title: 'Critical Action',
    description: 'This dialog pulses to indicate a critical action.',
    icon: <Icon name="Warning" color="danger" />,
    confirmText: 'Proceed',
  },
};

export const WithGlowAndPulse: Story = {
  render: (args) => <DialogWrapper {...args} />,
  args: {
    variant: 'glass',
    glow: true,
    pulse: true,
    title: 'Premium Feature',
    description: 'This dialog combines glow and pulse effects with glass morphism.',
    confirmText: 'Upgrade',
    cancelText: 'Maybe Later',
  },
};

// Interactive examples
export const AllVariants: Story = {
  render: () => (
    <Stack gap={2} direction="row" wrap>
      <DialogWrapper
        variant="default"
        title="Default Dialog"
        description="This is a default confirmation dialog."
        confirmText="Confirm"
      />
      <DialogWrapper
        variant="destructive"
        title="Delete Confirmation"
        description="This action will permanently delete the item."
        confirmText="Delete"
        icon={<Icon name="Delete" />}
      />
      <DialogWrapper
        variant="glass"
        title="Glass Dialog"
        description="This dialog uses glassmorphism effects."
        confirmText="Continue"
      />
    </Stack>
  ),
};

// Complex content example
export const WithCustomContent: Story = {
  render: (args) => (
    <DialogWrapper {...args}>
      <Stack gap={2} mt={2}>
        <Text weight="bold">Additional Information:</Text>
        <Stack>
          <Text>• All data will be permanently deleted</Text>
          <Text>• This action cannot be reversed</Text>
          <Text>• You will receive a confirmation email</Text>
        </Stack>
      </Stack>
    </DialogWrapper>
  ),
  args: {
    variant: 'destructive',
    title: 'Delete Account',
    description: 'Please review the following before proceeding:',
    confirmText: 'I Understand, Delete Account',
    cancelText: 'Cancel',
  },
};

// Required story exports for validation
export const AllSizes: Story = {
  render: () => (
    <Stack gap={3} align="center">
      <DialogWrapper
        title="Default Size Dialog"
        description="This is the standard dialog size that fits content automatically."
        confirmText="Confirm"
      />
      <DialogWrapper
        title="Dialog with Long Content"
        description="This dialog has a longer description to demonstrate how the dialog adjusts its size based on content. The dialog will expand to accommodate longer text while maintaining proper spacing and readability. It ensures that all content is visible without requiring scrolling for reasonable amounts of text."
        confirmText="Confirm"
      />
      <DialogWrapper
        title="Compact"
        description="Short message."
        confirmText="OK"
        showCancel={false}
      />
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack gap={2} direction="row" wrap>
      <DialogWrapper
        title="Normal State"
        description="Dialog in normal interactive state."
        confirmText="Confirm"
      />
      <DialogWrapper
        title="Loading State"
        description="Dialog with loading confirmation."
        loading={true}
        confirmText="Processing..."
      />
      <DialogWrapper
        title="Disabled Confirm"
        description="Dialog with disabled confirm button."
        confirmDisabled={true}
        confirmText="Cannot Confirm"
      />
      <DialogWrapper
        title="No Cancel Button"
        description="Information only dialog."
        showCancel={false}
        confirmText="OK"
      />
    </Stack>
  ),
};

// Component for interactive states demo
const InteractiveStatesDemo = () => {
  const [loadingDialog, setLoadingDialog] = React.useState(false);

  return (
    <Stack gap={2} direction="row" wrap>
      <DialogWrapper
        title="Hover Effects"
        description="Hover over the buttons to see their hover states."
        glow={true}
        confirmText="Hover Me"
      />
      <DialogWrapper
        title="Focus States"
        description="Tab through the dialog to see focus indicators."
        confirmText="Focus Me"
      />
      <>
        <Button onClick={() => setLoadingDialog(true)}>
          Open Loading Dialog
        </Button>
        <AlertDialog
          open={loadingDialog}
          title="Processing"
          description="Simulating a loading state..."
          loading={true}
          confirmText="Processing..."
          onClose={() => setLoadingDialog(false)}
          onCancel={() => setLoadingDialog(false)}
          onConfirm={() => {
            window.setTimeout(() => setLoadingDialog(false), 2000);
          }}
        />
      </>
      <DialogWrapper
        variant="destructive"
        pulse={true}
        title="Animated State"
        description="This dialog has pulse animation."
        confirmText="Animated"
      />
    </Stack>
  );
};

export const InteractiveStates: Story = {
  render: () => <InteractiveStatesDemo />,
};

export const Responsive: Story = {
  render: () => (
    <Stack gap={2}>
      <DialogWrapper
        title="Responsive Dialog"
        description="This dialog adapts to different screen sizes. On mobile devices, it takes up more of the viewport width, while on desktop it maintains a comfortable centered layout."
        confirmText="Confirm"
      />
      <DialogWrapper
        variant="glass"
        title="Mobile-Optimized"
        description="The touch targets are optimized for mobile interaction with appropriate spacing."
        confirmText="Continue"
      />
    </Stack>
  ),
  parameters: {
    chromatic: {
      viewports: [320, 768, 1200],
    },
  },
};

/** The question inside a side panel: it rises from the panel's foot and its veil covers the panel alone. */
function FootOfAPanel(): React.JSX.Element {
  const [panel, setPanel] = React.useState<HTMLDivElement | null>(null);
  const [open, setOpen] = React.useState(false);
  const close = () => setOpen(false);
  return (
    <div ref={setPanel} style={{ position: 'relative', width: 'min(100%, 640px)', height: 480 }}>
      <Button onClick={() => setOpen(true)}>Leave the panel</Button>
      <AlertDialog
        open={open}
        placement="foot"
        contentMaxWidth={480}
        container={panel}
        emphasis="cancel"
        title="Leave this product behind?"
        description="What you chose is lost."
        cancelText="Keep choosing"
        confirmText="Leave"
        onClose={close}
        onCancel={close}
        onConfirm={close}
      />
    </div>
  );
}

export const AtTheFoot: Story = {
  parameters: { layout: 'padded' },
  render: () => <FootOfAPanel />,
};
