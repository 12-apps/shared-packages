import Email from '@mui/icons-material/Email';
import Lock from '@mui/icons-material/Lock';
import Search from '@mui/icons-material/Search';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import IconButton from '@mui/material/IconButton/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Input } from './Input';
import { SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Input> = {
  title: 'Form/Input',
  component: Input,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs', 'component:Input'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['outlined', 'filled', 'glass', 'underline', 'gradient'],
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    type: {
      control: { type: 'select' },
      options: ['text', 'email', 'password', 'number', 'tel', 'url'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    placeholder: 'Enter text...',
  },
};

export const WithLabel: Story = {
  args: {
    label: 'Full Name',
    placeholder: 'John Doe',
  },
};

// Required story export: AllVariants
export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input variant="outlined" label="Outlined" placeholder="Outlined input" />
      <Input variant="filled" label="Filled" placeholder="Filled input" />
      <Input variant="glass" label="Glass" placeholder="Glass morphism input" />
      <Input variant="underline" label="Underline" placeholder="Underline input" />
      <Input variant="gradient" label="Gradient" placeholder="Gradient border input" />
    </div>
  ),
};

// Backward compatibility alias
export const Variants = AllVariants;

// Required story export: AllSizes
export const AllSizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input size="sm" label="Small" placeholder="Small input" />
      <Input size="md" label="Medium" placeholder="Medium input" />
      <Input size="lg" label="Large" placeholder="Large input" />
    </div>
  ),
};

// Backward compatibility alias
export const Sizes = AllSizes;

export const WithAdornments: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input label="Search" placeholder="Search..." startAdornment={<Search />} />
      <Input label="Email" type="email" placeholder="john@example.com" startAdornment={<Email />} />
      <PasswordInput />
    </div>
  ),
};

// Password input with visibility toggle
function PasswordInput() {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Input
      label="Password"
      type={showPassword ? 'text' : 'password'}
      placeholder="Enter password"
      startAdornment={<Lock />}
      endAdornment={
        <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
          {showPassword ? <VisibilityOff /> : <Visibility />}
        </IconButton>
      }
    />
  );
}

export const FloatingLabels: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input floating label="Floating Label" placeholder="Type here..." />
      <Input floating variant="glass" label="Glass with Float" />
      <Input floating variant="filled" label="Filled with Float" />
    </div>
  ),
};

export const ErrorStates: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input
        label="Email"
        error
        helperText="Please enter a valid email address"
        defaultValue="invalid-email"
      />
      <Input variant="glass" label="Required Field" error helperText="This field is required" />
    </div>
  ),
};

export const WarningTone: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input label="CEP" tone="warning" defaultValue="01001-000" helperText="Could not confirm this CEP" />
      <Input label="CEP (disabled)" tone="warning" disabled helperText="Could not confirm this CEP" />
      <Input label="Error wins" tone="warning" error helperText="Both set: error wins" />
    </div>
  ),
};

/**
 * Glass and gradient fields in a tone: the border is the tone's `.main` at rest and
 * its `.dark` on focus, and glass thickens from 1 to 2 px without the box growing
 * (FUT-8116). The play focuses the first field, so the story opens on the focused mark.
 */
export const ToneOnFocus: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input variant="glass" label="Glass, error" error helperText="This field is required" />
      <Input variant="glass" label="Glass, warning" tone="warning" helperText="This value is in doubt" />
      <Input variant="gradient" label="Gradient, error" error helperText="This field is required" />
      <Input variant="gradient" label="Gradient, warning" tone="warning" helperText="This value is in doubt" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByLabelText('Glass, error');
    await userEvent.click(field);
    await expect(field).toHaveFocus();
  },
};

/** An amount of money: `align`, `weight` and `tabularNums`, the props `Text` has, on the typed value. */
export const ValueType: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input label="Unset" defaultValue="1.111,11" />
      <Input label="Centred" align="center" defaultValue="8888" />
      <Input label="End, medium, tabular" align="end" weight="medium" tabularNums defaultValue="1.111,11" />
      <Input label="End, medium, tabular" align="end" weight="medium" tabularNums defaultValue="8.888,88" />
      <Input
        variant="underline"
        aria-label="Amount in cash"
        startAdornment="R$"
        align="end"
        weight="medium"
        tabularNums
        defaultValue="148,13"
      />
      <Input label="Placeholder" align="end" placeholder="0,00" />
    </div>
  ),
};

// Enhanced Visual Effects Stories
export const VisualEffects: Story = {
  render: () => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        width: '300px',
        backgroundColor: '#f5f5f5',
        padding: '24px',
        borderRadius: '8px',
      }}
    >
      <Input variant="glass" label="Glow Effect" placeholder="Focus me!" glow />
      <Input variant="outlined" label="Pulse Animation" placeholder="Watch me pulse" pulse />
      <Input variant="gradient" label="Loading State" placeholder="Processing..." loading />
      <Input variant="glass" label="Combined Effects" placeholder="Glow + Float" glow floating />
    </div>
  ),
};

// Required story export: AllStates
export const AllStates: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input label="Default State" placeholder="Type here..." />
      <Input label="Focused State" placeholder="Focus me" autoFocus />
      <Input label="Hover State" placeholder="Hover over me" />
      <Input label="Disabled State" placeholder="Cannot type" disabled />
      <Input label="Readonly State" placeholder="Read only" value="Cannot change this" readOnly />
      <Input
        label="Error State"
        placeholder="Has error"
        error
        helperText="This field has an error"
      />
      <Input label="Warning State" placeholder="In doubt" tone="warning" helperText="This value is in doubt" />
      <Input label="Required Field" placeholder="This is required" required />
      <Input label="Loading State" placeholder="Loading..." loading />
    </div>
  ),
};

// Backward compatibility alias
export const InteractiveStates = AllStates;

// Different Input Types
export const InputTypes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input type="text" label="Text Input" placeholder="Enter text" />
      <Input type="email" label="Email Input" placeholder="email@example.com" />
      <Input type="password" label="Password Input" placeholder="Enter password" />
      <Input type="number" label="Number Input" placeholder="123" />
      <Input type="tel" label="Phone Input" placeholder="+1 (555) 123-4567" />
      <Input type="url" label="URL Input" placeholder="https://example.com" />
    </div>
  ),
};

// Edge Cases
export const EdgeCases: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '300px' }}>
      <Input
        label="Long Text Overflow"
        defaultValue="This is a very long text that should show how the input handles overflow and long content gracefully"
      />
      <Input label="Empty with Floating" floating placeholder="Floating label behavior" />
      <Input label="No Full Width" fullWidth={false} placeholder="Not full width" />
      <Input
        variant="glass"
        label="Glass + All Props"
        placeholder="Kitchen sink example"
        glow
        pulse
        floating
        helperText="This has all visual effects enabled"
      />
    </div>
  ),
};

// Required story export: Responsive
export const Responsive: Story = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
        gap: '16px',
      }}
    >
      <Input variant="outlined" label="Responsive 1" placeholder="Resize window" />
      <Input variant="glass" label="Responsive 2" placeholder="Watch layout" />
      <Input variant="gradient" label="Responsive 3" placeholder="Adapt to screen" />
    </div>
  ),
  parameters: {
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1200px', height: '800px' } },
      },
    },
  },
};

// Backward compatibility alias
export const ResponsiveDemo = Responsive;

export const Playground: Story = {
  args: {
    variant: 'outlined',
    size: 'md',
    label: 'Playground Input',
    placeholder: 'Type something...',
    fullWidth: true,
    floating: false,
    glow: false,
    pulse: false,
    loading: false,
    error: false,
    helperText: 'This is helper text',
  },
};

/** `focusOnMount`: the field takes the focus once when it appears, also inside a sheet still sliding in. */
export const FocusOnMount: Story = {
  args: {
    label: 'Buscar unidade',
    placeholder: 'Nome da unidade',
    focusOnMount: true,
  },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByLabelText('Buscar unidade');
    await waitFor(() => expect(field).toHaveFocus());
  },
};

/** `onSubmit`: the person's Enter (a device's return key); here it shows what the search would open. */
export const Submit: Story = {
  render: function SubmitStory(args) {
    const [sent, setSent] = useState('');
    const [typed, setTyped] = useState('');
    return (
      <div>
        <Input {...args} value={typed} onChange={(event) => setTyped(event.target.value)} onSubmit={() => setSent(typed)} />
        <p data-testid="submitted">{sent === '' ? 'Nada buscado' : `Buscado: ${sent}`}</p>
      </div>
    );
  },
  args: {
    label: 'Buscar unidade',
    placeholder: 'Nome da unidade',
    type: 'search',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('Buscar unidade'), 'Centro{Enter}');
    await waitFor(() => expect(canvas.getByTestId('submitted')).toHaveTextContent('Buscado: Centro'));
  },
};

/** `name`: the key a web form sends the value under. */
export const NamedInAForm: Story = {
  // Reads the value from a DOM form by its key; React Native has no form to send a field in, and `Input.name.native.test.tsx` covers `name` there.
  tags: ['native-skip'],
  render: function NamedInAFormStory(args) {
    const [sent, setSent] = useState('');
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSent(String(new FormData(event.currentTarget).get('email')));
        }}
      >
        <Input {...args} />
        <p data-testid="sent">{sent === '' ? 'Nada enviado' : `Enviado: ${sent}`}</p>
      </form>
    );
  },
  args: {
    label: 'E-mail',
    name: 'email',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText('E-mail'), 'ana@exemplo.com{Enter}');
    await waitFor(() => expect(canvas.getByTestId('sent')).toHaveTextContent('Enviado: ana@exemplo.com'));
  },
};
