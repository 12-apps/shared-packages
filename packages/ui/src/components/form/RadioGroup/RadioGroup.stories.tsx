import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Banknote, CreditCard, Globe, Heart, Shield,Smartphone, Star, Zap } from 'lucide-react';
import { useState } from 'react';

import { RadioGroup } from './RadioGroup';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof RadioGroup> = {
  title: 'Form/RadioGroup',
  component: RadioGroup,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs', 'component:RadioGroup'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['default', 'cards', 'buttons', 'segments'],
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    direction: {
      control: { type: 'select' },
      options: ['row', 'column'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

const paymentOptions = [
  {
    value: 'card',
    label: 'Credit Card',
    icon: <CreditCard size={20} />,
    description: 'Pay with your credit or debit card',
  },
  {
    value: 'cash',
    label: 'Cash',
    icon: <Banknote size={20} />,
    description: 'Pay with cash on delivery',
  },
  {
    value: 'mobile',
    label: 'Mobile Pay',
    icon: <Smartphone size={20} />,
    description: 'Use your mobile wallet',
  },
  {
    value: 'online',
    label: 'Online Banking',
    icon: <Globe size={20} />,
    description: 'Transfer from your bank account',
  },
];

const simpleOptions = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3' },
];

const priorityOptions = [
  { value: 'low', label: 'Low', icon: <Shield size={16} /> },
  { value: 'medium', label: 'Medium', icon: <Star size={16} /> },
  { value: 'high', label: 'High', icon: <Zap size={16} /> },
  { value: 'critical', label: 'Critical', icon: <Heart size={16} /> },
];

export const Default: Story = {
  args: {
    options: simpleOptions,
    label: 'Select an option',
    variant: 'default',
  },
};

/**
 * `rows`: one bordered row per option, the label on the left and its
 * description on the right; the chosen row takes the colour's edge and tint,
 * a disabled row is greyed with its description as a tag. Below
 * `descriptionsFrom` px of group width, only disabled rows keep theirs.
 */
const RowsComponent = () => {
  const [value, setValue] = useState('r1');
  return (
    <Box sx={{ maxWidth: 560 }}>
      <RadioGroup
        variant="rows"
        aria-label="Which till is this?"
        descriptionsFrom={432}
        value={value}
        onChange={(_event, next) => setValue(next)}
        options={[
          { value: 'r1', label: 'Till 1', description: 'no station yet' },
          { value: 'r2', label: 'Till 2', description: 'already FRONT-PC', disabled: true },
          { value: 'r3', label: 'Till 3', description: 'last used yesterday' },
        ]}
        dataTestId="rows"
      />
    </Box>
  );
};

export const Rows: Story = {
  render: () => <RowsComponent />,
};

/** `tiles`: a washed tile per option, its description tight under the label; a disabled tile fades whole. */
const TilesComponent = () => {
  const [value, setValue] = useState('off');
  return (
    <Box sx={{ maxWidth: 360 }}>
      <RadioGroup
        variant="tiles"
        color="neutral"
        aria-label="Sound"
        value={value}
        onChange={(_event, next) => setValue(next)}
        options={[
          { value: 'off', label: 'Off', description: 'This device stays silent' },
          { value: 'late', label: 'Only late ones', description: 'One sound when something waits too long' },
          { value: 'all', label: 'Everything', description: 'Not supported on this device', disabled: true },
        ]}
        dataTestId="tiles"
      />
    </Box>
  );
};

export const Tiles: Story = {
  render: () => <TilesComponent />,
};

const VariantsComponent = () => {
  const [values, setValues] = useState<Record<string, string>>({
    default: '',
    cards: '',
    buttons: '',
    segments: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Default
        </Typography>
        <RadioGroup
          variant="default"
          options={paymentOptions}
          value={values.default}
          onChange={(e) => setValues((prev) => ({ ...prev, default: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Cards
        </Typography>
        <RadioGroup
          variant="cards"
          options={paymentOptions}
          value={values.cards}
          onChange={(e) => setValues((prev) => ({ ...prev, cards: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Buttons
        </Typography>
        <RadioGroup
          variant="buttons"
          options={priorityOptions}
          direction="row"
          value={values.buttons}
          onChange={(e) => setValues((prev) => ({ ...prev, buttons: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Segments
        </Typography>
        <RadioGroup
          variant="segments"
          options={priorityOptions}
          value={values.segments}
          onChange={(e) => setValues((prev) => ({ ...prev, segments: e.target.value }))}
        />
      </Box>
    </Box>
  );
};

export const Variants: Story = {
  render: () => <VariantsComponent />,
};

const ColorsComponent = () => {
  const [values, setValues] = useState({
    primary: '',
    secondary: '',
    success: '',
    warning: '',
    info: '',
    danger: '',
    neutral: '',
  });

  const colors = COLOR_VALUES;

  return (
    <Box
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 3 }}
    >
      {colors.map((color) => (
        <Box key={color}>
          <Typography variant="h6" gutterBottom sx={{ textTransform: 'capitalize' }}>
            {color}
          </Typography>
          <RadioGroup
            variant="buttons"
            color={color}
            options={priorityOptions}
            direction="row"
            value={values[color]}
            onChange={(e) => setValues((prev) => ({ ...prev, [color]: e.target.value }))}
          />
        </Box>
      ))}
    </Box>
  );
};

export const Colors: Story = {
  render: () => <ColorsComponent />,
};

const SizesComponent = () => {
  const [values, setValues] = useState({
    xs: '',
    sm: '',
    md: '',
    lg: '',
    xl: '',
  });

  const sizes = SIZE_VALUES;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {sizes.map((size) => (
        <Box key={size}>
          <Typography variant="h6" gutterBottom>
            Size: {size.toUpperCase()}
          </Typography>
          <RadioGroup
            variant="buttons"
            size={size}
            options={priorityOptions}
            direction="row"
            value={values[size]}
            onChange={(e) => setValues((prev) => ({ ...prev, [size]: e.target.value }))}
          />
        </Box>
      ))}
    </Box>
  );
};

export const Sizes: Story = {
  render: () => <SizesComponent />,
};

const CardVariantComponent = () => {
  const [value, setValue] = useState('');

  return (
    <RadioGroup
      variant="cards"
      label="Payment Method"
      options={paymentOptions}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      showDescriptions
      // A radio mark in each card; Tab reaches the group once, the arrows choose.
      indicator
    />
  );
};

export const CardVariant: Story = {
  render: () => <CardVariantComponent />,
};

const SpecialEffectsComponent = () => {
  const [values, setValues] = useState({
    glass: '',
    gradient: '',
    glow: '',
    glassLabel: '',
  });

  return (
    <Box
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 3 }}
    >
      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Morphism
        </Typography>
        <RadioGroup
          variant="cards"
          glass
          options={priorityOptions}
          value={values.glass}
          onChange={(e) => setValues((prev) => ({ ...prev, glass: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Gradient
        </Typography>
        <RadioGroup
          variant="buttons"
          gradient
          color="secondary"
          options={priorityOptions}
          direction="row"
          value={values.gradient}
          onChange={(e) => setValues((prev) => ({ ...prev, gradient: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glow Effect
        </Typography>
        <RadioGroup
          variant="cards"
          glow
          color="success"
          options={priorityOptions}
          value={values.glow}
          onChange={(e) => setValues((prev) => ({ ...prev, glow: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Label
        </Typography>
        <RadioGroup
          variant="segments"
          glassLabel
          label="Priority Level"
          options={priorityOptions}
          value={values.glassLabel}
          onChange={(e) => setValues((prev) => ({ ...prev, glassLabel: e.target.value }))}
        />
      </Box>
    </Box>
  );
};

export const SpecialEffects: Story = {
  render: () => <SpecialEffectsComponent />,
};

const WithDirectionsComponent = () => {
  const [values, setValues] = useState({
    column: '',
    row: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Column Layout
        </Typography>
        <RadioGroup
          variant="buttons"
          direction="column"
          options={priorityOptions}
          value={values.column}
          onChange={(e) => setValues((prev) => ({ ...prev, column: e.target.value }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Row Layout
        </Typography>
        <RadioGroup
          variant="buttons"
          direction="row"
          options={priorityOptions}
          value={values.row}
          onChange={(e) => setValues((prev) => ({ ...prev, row: e.target.value }))}
        />
      </Box>
    </Box>
  );
};

export const WithDirections: Story = {
  render: () => <WithDirectionsComponent />,
};

const ErrorStateComponent = () => {
  const [value, setValue] = useState('');

  return (
    <RadioGroup
      variant="cards"
      label="Required Selection"
      options={paymentOptions}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      error
      helperText="Please select a payment method"
      showDescriptions
    />
  );
};

export const ErrorState: Story = {
  render: () => <ErrorStateComponent />,
};

export const Playground: Story = {
  args: {
    options: paymentOptions,
    label: 'Payment Method',
    helperText: 'Choose your preferred payment method',
    variant: 'cards',
    color: 'primary',
    size: 'md',
    direction: 'column',
    showDescriptions: true,
    glass: false,
    gradient: false,
    glow: false,
    glassLabel: false,
    error: false,
  },
};

// Required story exports for validation
export const AllVariants: Story = {
  render: () => <VariantsComponent />,
};

export const AllSizes: Story = {
  render: () => <SizesComponent />,
};

export const AllStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Normal State
        </Typography>
        <RadioGroup options={priorityOptions} variant="buttons" direction="row" />
      </Box>
      <Box>
        <Typography variant="h6" gutterBottom>
          With Selection
        </Typography>
        <RadioGroup options={priorityOptions} variant="buttons" direction="row" value="medium" />
      </Box>
      <Box>
        <Typography variant="h6" gutterBottom>
          With Disabled Option
        </Typography>
        <RadioGroup
          options={[
            { value: 'option1', label: 'Option 1' },
            { value: 'option2', label: 'Option 2', disabled: true },
            { value: 'option3', label: 'Option 3' },
          ]}
          variant="buttons"
          direction="row"
        />
      </Box>
      <Box>
        <Typography variant="h6" gutterBottom>
          Error State
        </Typography>
        <RadioGroup
          options={priorityOptions}
          variant="cards"
          error
          helperText="Selection required"
        />
      </Box>
    </Box>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Hover and Focus States
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Try hovering and using keyboard navigation on the options below
        </Typography>
        <RadioGroup options={priorityOptions} variant="buttons" direction="row" color="primary" />
      </Box>
      <Box>
        <Typography variant="h6" gutterBottom>
          Card Variant Interactions
        </Typography>
        <RadioGroup options={paymentOptions} variant="cards" showDescriptions />
      </Box>
    </Box>
  ),
};

export const Responsive: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Responsive Button Layout
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Buttons stack on mobile, inline on desktop
        </Typography>
        <RadioGroup
          options={priorityOptions}
          variant="buttons"
          direction="row"
          sx={{
            flexDirection: { xs: 'column', sm: 'row' },
            gap: 1,
          }}
        />
      </Box>
      <Box>
        <Typography variant="h6" gutterBottom>
          Responsive Card Grid
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Cards adapt to screen size
        </Typography>
        <RadioGroup
          options={paymentOptions}
          variant="cards"
          showDescriptions
          sx={{
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              md: 'repeat(4, 1fr)',
            },
          }}
        />
      </Box>
    </Box>
  ),
};

/**
 * `columns`: a list of options in equal tracks, row by row. The caller picks
 * the count from its own width (`layout/WidthQuery`); a group holding a label
 * over 24 characters takes one column while it is under 480px wide.
 */
export const Columns: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, width: 600 }}>
      <RadioGroup
        aria-label="A TV mostra"
        columns={3}
        value="grelha"
        options={[
          { value: 'grelha', label: 'Grelha' },
          { value: 'fritura', label: 'Fritura' },
          { value: 'saladas', label: 'Saladas' },
          { value: 'bebidas', label: 'Bebidas' },
        ]}
      />
      <Box sx={{ width: 360 }}>
        <RadioGroup
          aria-label="A TV mostra"
          columns={2}
          value="grelha"
          options={[
            { value: 'grelha', label: 'Grelha' },
            { value: 'fritura', label: 'Fritura' },
            { value: 'expo', label: 'Expedição “Expedição Delivery”' },
          ]}
        />
      </Box>
    </Box>
  ),
};
