import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import HomeIcon from '@mui/icons-material/Home';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PaymentIcon from '@mui/icons-material/Payment';
import PersonIcon from '@mui/icons-material/Person';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { WorkflowStep } from './WorkflowStep';
import type { WorkflowStepItem } from './WorkflowStep.types';
import { StoryPanel } from './__tests__/story-panel';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof WorkflowStep> = {
  title: 'Navigation/WorkflowStep',
  component: WorkflowStep,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: 'An advanced workflow visualization component that displays multi-step processes with clear visual progression indicators. Supports multiple orientations, interactive navigation, and comprehensive accessibility features.',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    steps: {
      description: 'Array of step objects with title, description, status, and optional icons',
      control: 'object',
    },
    currentStep: {
      description: 'Index of the currently active step (0-based)',
      control: { type: 'number', min: 0 },
    },
    variant: {
      description: 'Visual style variant',
      control: { type: 'select' },
      options: ['default', 'minimal', 'outlined', 'filled'],
    },
    orientation: {
      description: 'Layout orientation',
      control: { type: 'select' },
      options: ['horizontal', 'vertical'],
    },
    color: {
      description: 'Theme color',
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      description: 'Size of step indicators',
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    showProgress: {
      description: 'Whether to show progress bar between steps',
      control: 'boolean',
    },
    animated: {
      description: 'Enable transition animations',
      control: 'boolean',
    },
    interactive: {
      description: 'Allow clicking on steps to navigate',
      control: 'boolean',
    },
    showNumbers: {
      description: 'Show step numbers in indicators',
      control: 'boolean',
    },
    showIcons: {
      description: 'Show custom icons for each step',
      control: 'boolean',
    },
    disabled: {
      description: 'Disable all interactions',
      control: 'boolean',
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Sample step data
const basicSteps: WorkflowStepItem[] = [
  { title: 'Personal Information', description: 'Enter your basic details', status: 'completed' },
  { title: 'Address Details', description: 'Provide delivery address', status: 'current' },
  { title: 'Payment Method', description: 'Choose payment option', status: 'pending' },
  { title: 'Confirmation', description: 'Review and confirm order', status: 'pending' },
];

const iconSteps: WorkflowStepItem[] = [
  { 
    title: 'Profile Setup', 
    description: 'Complete your profile', 
    status: 'completed',
    icon: <PersonIcon />
  },
  { 
    title: 'Location', 
    description: 'Set delivery address', 
    status: 'current',
    icon: <LocationOnIcon />
  },
  { 
    title: 'Payment', 
    description: 'Add payment method', 
    status: 'pending',
    icon: <PaymentIcon />
  },
  { 
    title: 'Complete', 
    description: 'Finish setup', 
    status: 'pending',
    icon: <CheckCircleIcon />
  },
];

const orderTrackingSteps: WorkflowStepItem[] = [
  { 
    title: 'Order Placed', 
    description: 'Your order has been received', 
    status: 'completed',
    icon: <ShoppingCartIcon />
  },
  { 
    title: 'Processing', 
    description: 'Order is being prepared', 
    status: 'completed',
    icon: <PersonIcon />
  },
  { 
    title: 'Shipped', 
    description: 'Package is on its way', 
    status: 'current',
    icon: <LocalShippingIcon />
  },
  { 
    title: 'Delivered', 
    description: 'Package has arrived', 
    status: 'pending',
    icon: <HomeIcon />
  },
];

const errorSteps: WorkflowStepItem[] = [
  { title: 'Validation', description: 'Validate input data', status: 'completed' },
  { title: 'Processing', description: 'Process the request', status: 'error' },
  { title: 'Completion', description: 'Finalize the process', status: 'pending' },
];

export const Default: Story = {
  args: {
    steps: basicSteps,
    currentStep: 1,
  },
};

export const AllVariants: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 800 }}>
      <StoryPanel title="Default Variant">
        <WorkflowStep steps={basicSteps} currentStep={1} variant="default" />
      </StoryPanel>
      
      <StoryPanel title="Minimal Variant">
        <WorkflowStep steps={basicSteps} currentStep={1} variant="minimal" />
      </StoryPanel>
      
      <StoryPanel title="Outlined Variant">
        <WorkflowStep steps={basicSteps} currentStep={1} variant="outlined" />
      </StoryPanel>
      
      <StoryPanel title="Filled Variant">
        <WorkflowStep steps={basicSteps} currentStep={1} variant="filled" />
      </StoryPanel>
    </Box>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 800 }}>
      <StoryPanel title="Extra Small (xs)">
        <WorkflowStep steps={basicSteps} currentStep={1} size="xs" />
      </StoryPanel>
      
      <StoryPanel title="Small (sm)">
        <WorkflowStep steps={basicSteps} currentStep={1} size="sm" />
      </StoryPanel>
      
      <StoryPanel title="Medium (md) - Default">
        <WorkflowStep steps={basicSteps} currentStep={1} size="md" />
      </StoryPanel>
      
      <StoryPanel title="Large (lg)">
        <WorkflowStep steps={basicSteps} currentStep={1} size="lg" />
      </StoryPanel>
      
      <StoryPanel title="Extra Large (xl)">
        <WorkflowStep steps={basicSteps} currentStep={1} size="xl" />
      </StoryPanel>
    </Box>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 800 }}>
      <StoryPanel title="Normal Progress">
        <WorkflowStep steps={basicSteps} currentStep={1} />
      </StoryPanel>
      
      <StoryPanel title="With Error State">
        <WorkflowStep steps={errorSteps} currentStep={1} />
      </StoryPanel>
      
      <StoryPanel title="All Completed">
        <WorkflowStep 
          steps={basicSteps.map(step => ({ ...step, status: 'completed' as const }))} 
          currentStep={3} 
        />
      </StoryPanel>
      
      <StoryPanel title="Disabled State">
        <WorkflowStep steps={basicSteps} currentStep={1} disabled />
      </StoryPanel>
    </Box>
  ),
};

export const InteractiveStates: Story = {
  args: {
    steps: basicSteps,
    currentStep: 1,
    interactive: true,
    onStepClick: (stepIndex, step) => {
      // eslint-disable-next-line no-console -- demo output for the Storybook docs page
      console.log(`Clicked step ${stepIndex}:`, step.title);
    },
  },
};

export const WithIcons: Story = {
  args: {
    steps: iconSteps,
    currentStep: 1,
    showIcons: true,
    variant: 'filled',
  },
};

export const OrderTracking: Story = {
  args: {
    steps: orderTrackingSteps,
    currentStep: 2,
    showIcons: true,
    variant: 'outlined',
    color: 'success',
  },
};

export const VerticalOrientation: Story = {
  render: () => (
    <Box sx={{ display: 'flex', gap: 4, minHeight: 400 }}>
      <StoryPanel title="Vertical Default" fit="grow">
        <WorkflowStep 
          steps={iconSteps} 
          currentStep={1} 
          orientation="vertical"
          showIcons
        />
      </StoryPanel>
      
      <StoryPanel title="Vertical Minimal" fit="grow">
        <WorkflowStep 
          steps={basicSteps} 
          currentStep={1} 
          orientation="vertical"
          variant="minimal"
        />
      </StoryPanel>
    </Box>
  ),
};

export const ColorVariations: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 800 }}>
      {COLOR_VALUES.map((color) => (
        <StoryPanel key={color} title={`${color.charAt(0).toUpperCase() + color.slice(1)} Color`}>
          <WorkflowStep 
            steps={basicSteps} 
            currentStep={1} 
            color={color}
            variant="filled"
          />
        </StoryPanel>
      ))}
    </Box>
  ),
};

export const CustomIcons: Story = {
  args: {
    steps: iconSteps,
    currentStep: 1,
    showIcons: true,
    completedIcon: <CheckCircleIcon />,
    errorIcon: <ErrorIcon />,
    variant: 'outlined',
  },
};

export const WithoutProgress: Story = {
  args: {
    steps: basicSteps,
    currentStep: 1,
    showProgress: false,
    variant: 'minimal',
  },
};

export const WithoutNumbers: Story = {
  args: {
    steps: iconSteps,
    currentStep: 1,
    showNumbers: false,
    showIcons: true,
    variant: 'filled',
  },
};

export const LongContent: Story = {
  args: {
    steps: [
      { 
        title: 'Very Long Step Title That Might Overflow', 
        description: 'This is a very long description that demonstrates how the component handles text overflow and wrapping in different scenarios',
        status: 'completed' as const
      },
      { 
        title: 'Another Long Title', 
        description: 'More descriptive text that is quite lengthy',
        status: 'current' as const
      },
      { 
        title: 'Final Step', 
        description: 'Short desc',
        status: 'pending' as const
      },
    ],
    currentStep: 1,
  },
};

export const Responsive: Story = {
  render: () => (
    <Box>
      <StoryPanel title="Desktop View (Horizontal)" fit="spaced">
        <Box sx={{ minWidth: 600 }}>
          <WorkflowStep steps={basicSteps} currentStep={1} />
        </Box>
      </StoryPanel>
      
      <StoryPanel title="Mobile View (Vertical)">
        <Box sx={{ maxWidth: 300 }}>
          <WorkflowStep 
            steps={basicSteps} 
            currentStep={1}
            orientation="vertical"
            size="sm"
          />
        </Box>
      </StoryPanel>
    </Box>
  ),
};

export const GlassEffect: Story = {
  render: () => (
    <Box 
      sx={{ 
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        p: 4,
        minHeight: 300,
        borderRadius: 2,
      }}
    >
      <Paper 
        elevation={0}
        sx={{ 
          p: 3,
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          borderRadius: 2,
        }}
      >
        <h3 style={{ color: 'white', marginTop: 0 }}>Glass Morphism Effect</h3>
        <WorkflowStep 
          steps={iconSteps} 
          currentStep={1} 
          showIcons
          variant="filled"
          color="secondary"
        />
      </Paper>
    </Box>
  ),
};