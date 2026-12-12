import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { InputOTP } from './InputOTP';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof InputOTP> = {
  title: 'Form/InputOTP',
  component: InputOTP,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs', 'component:InputOTP'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['numeric', 'alphanumeric', 'masked'],
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    length: {
      control: { type: 'number', min: 3, max: 10 },
    },
    groupSize: {
      control: { type: 'number', min: 1, max: 9 },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    variant: 'numeric',
    size: 'md',
    color: 'primary',
    length: 6,
    autoFocus: true,
  },
};

const VariantsComponent = () => {
  const [values, setValues] = useState({
    numeric: '',
    alphanumeric: '',
    masked: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          Numeric (6 digits)
        </Typography>
        <InputOTP
          variant="numeric"
          length={6}
          value={values.numeric}
          onChange={(value) => setValues((prev) => ({ ...prev, numeric: value }))}
          onComplete={(value) => {
            // OTP Complete: value
            void value;
          }}
        />
      </Box>
    </Box>
  );
};

export const Variants: Story = {
  render: () => <VariantsComponent />,
};

const ColorsComponent = () => {
  const [value, setValue] = useState('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
      {COLOR_VALUES.map((color) => (
        <Box key={color} sx={{ textAlign: 'center' }}>
          <Typography variant="subtitle1" gutterBottom sx={{ textTransform: 'capitalize' }}>
            {color}
          </Typography>
          <InputOTP color={color} length={4} value={value} onChange={setValue} />
        </Box>
      ))}
    </Box>
  );
};

export const Colors: Story = {
  render: () => <ColorsComponent />,
};

const SizesComponent = () => {
  const [value, setValue] = useState('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
      {SIZE_VALUES.map((size) => (
        <Box key={size} sx={{ textAlign: 'center' }}>
          <Typography variant="subtitle1" gutterBottom>
            Size: {size.toUpperCase()}
          </Typography>
          <InputOTP size={size} length={4} value={value} onChange={setValue} />
        </Box>
      ))}
    </Box>
  );
};

export const Sizes: Story = {
  render: () => <SizesComponent />,
};

const SpecialEffectsComponent = () => {
  const [values, setValues] = useState({
    glass: '',
    gradient: '',
    combined: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          Glass Morphism
        </Typography>
        <InputOTP
          glass
          length={6}
          value={values.glass}
          onChange={(value) => setValues((prev) => ({ ...prev, glass: value }))}
        />
      </Box>

      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          Gradient
        </Typography>
        <InputOTP
          gradient
          color="secondary"
          length={6}
          value={values.gradient}
          onChange={(value) => setValues((prev) => ({ ...prev, gradient: value }))}
        />
      </Box>

      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          Combined Effects
        </Typography>
        <InputOTP
          glass
          gradient
          color="success"
          size="lg"
          length={4}
          value={values.combined}
          onChange={(value) => setValues((prev) => ({ ...prev, combined: value }))}
        />
      </Box>
    </Box>
  );
};

export const SpecialEffects: Story = {
  render: () => <SpecialEffectsComponent />,
};

const ErrorStateComponent = () => {
  const [value, setValue] = useState('');

  return (
    <Box sx={{ textAlign: 'center' }}>
      <Typography variant="h6" gutterBottom>
        Error State
      </Typography>
      <InputOTP error length={6} value={value} onChange={setValue} />
      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
        Invalid verification code
      </Typography>
    </Box>
  );
};

export const ErrorState: Story = {
  render: () => <ErrorStateComponent />,
};

const DifferentLengthsComponent = () => {
  const [values, setValues] = useState({
    short: '',
    medium: '',
    long: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          4 Digits (SMS Code)
        </Typography>
        <InputOTP
          length={4}
          color="primary"
          value={values.short}
          onChange={(value) => setValues((prev) => ({ ...prev, short: value }))}
        />
      </Box>

      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          6 Digits (Authenticator)
        </Typography>
        <InputOTP
          length={6}
          color="secondary"
          value={values.medium}
          onChange={(value) => setValues((prev) => ({ ...prev, medium: value }))}
        />
      </Box>

      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          8 Characters (Custom)
        </Typography>
        <InputOTP
          variant="alphanumeric"
          length={8}
          color="success"
          size="sm"
          value={values.long}
          onChange={(value) => setValues((prev) => ({ ...prev, long: value }))}
        />
      </Box>
    </Box>
  );
};

export const DifferentLengths: Story = {
  render: () => <DifferentLengthsComponent />,
};

export const Playground: Story = {
  args: {
    variant: 'numeric',
    color: 'primary',
    size: 'md',
    length: 6,
    autoFocus: true,
    glass: false,
    gradient: false,
    error: false,
    disabled: false,
  },
};

// Additional static stories for comprehensive coverage

export const NumericVariant: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'primary',
    autoFocus: true,
  },
};

export const AlphanumericVariant: Story = {
  args: {
    variant: 'alphanumeric',
    length: 8,
    color: 'secondary',
  },
};

export const MaskedVariant: Story = {
  args: {
    variant: 'masked',
    length: 6,
    color: 'primary',
    value: '123456',
  },
};

export const DisabledState: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    disabled: true,
    value: '123',
  },
};

export const AutoFocusEnabled: Story = {
  args: {
    variant: 'numeric',
    length: 4,
    autoFocus: true,
    color: 'success',
  },
};

export const GlassEffect: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    glass: true,
    color: 'primary',
  },
};

export const GradientEffect: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    gradient: true,
    color: 'secondary',
  },
};

export const CombinedEffects: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    glass: true,
    gradient: true,
    color: 'success',
  },
};

export const XSmallSize: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    size: 'xs',
  },
};

export const SmallSize: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    size: 'sm',
  },
};

export const MediumSize: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    size: 'md',
  },
};

export const LargeSize: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    size: 'lg',
  },
};

export const XLargeSize: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    size: 'xl',
  },
};

export const PrimaryColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'primary',
  },
};

export const SecondaryColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'secondary',
  },
};

export const SuccessColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'success',
  },
};

export const WarningColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'warning',
  },
};

export const DangerColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'danger',
  },
};

export const NeutralColor: Story = {
  args: {
    variant: 'numeric',
    length: 6,
    color: 'neutral',
  },
};

export const FourDigits: Story = {
  args: {
    variant: 'numeric',
    length: 4,
    color: 'primary',
  },
};

export const FiveDigits: Story = {
  args: {
    variant: 'numeric',
    length: 5,
    color: 'secondary',
  },
};

export const EightDigits: Story = {
  args: {
    variant: 'numeric',
    length: 8,
    color: 'success',
  },
};

// Required comprehensive story exports for validation

const AllVariantsComponent = () => {
  const [values, setValues] = useState({
    numeric: '',
    alphanumeric: '',
    masked: '123456',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, p: 4 }}>
      <Typography variant="h5" gutterBottom>
        All InputOTP Variants
      </Typography>
      
      <Box>
        <Typography variant="subtitle1" gutterBottom>
          Numeric (digits only)
        </Typography>
        <InputOTP
          variant="numeric"
          length={6}
          value={values.numeric}
          onChange={(value) => setValues((prev) => ({ ...prev, numeric: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle1" gutterBottom>
          Alphanumeric (letters and numbers)
        </Typography>
        <InputOTP
          variant="alphanumeric"
          length={8}
          value={values.alphanumeric}
          onChange={(value) => setValues((prev) => ({ ...prev, alphanumeric: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle1" gutterBottom>
          Masked (hidden input)
        </Typography>
        <InputOTP
          variant="masked"
          length={6}
          value={values.masked}
          onChange={(value) => setValues((prev) => ({ ...prev, masked: value }))}
        />
      </Box>
    </Box>
  );
};

export const AllVariants: Story = {
  render: () => <AllVariantsComponent />,
};

const AllSizesComponent = () => {
  const sizes = SIZE_VALUES;
  const [value, setValue] = useState('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 4 }}>
      <Typography variant="h5" gutterBottom>
        All InputOTP Sizes
      </Typography>
      {sizes.map((size) => (
        <Box key={size}>
          <Typography variant="subtitle2" gutterBottom>
            Size: {size.toUpperCase()}
          </Typography>
          <InputOTP
            size={size}
            length={6}
            value={value}
            onChange={setValue}
          />
        </Box>
      ))}
    </Box>
  );
};

export const AllSizes: Story = {
  render: () => <AllSizesComponent />,
};

const AllStatesComponent = () => {
  const [values, setValues] = useState({
    default: '',
    disabled: '123',
    error: '456',
    glass: '',
    gradient: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 4 }}>
      <Typography variant="h5" gutterBottom>
        All InputOTP States
      </Typography>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Default State
        </Typography>
        <InputOTP
          length={6}
          value={values.default}
          onChange={(value) => setValues((prev) => ({ ...prev, default: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Disabled State
        </Typography>
        <InputOTP
          length={6}
          disabled
          value={values.disabled}
          onChange={(value) => setValues((prev) => ({ ...prev, disabled: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Error State
        </Typography>
        <InputOTP
          length={6}
          error
          value={values.error}
          onChange={(value) => setValues((prev) => ({ ...prev, error: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Glass Morphism
        </Typography>
        <InputOTP
          length={6}
          glass
          value={values.glass}
          onChange={(value) => setValues((prev) => ({ ...prev, glass: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Gradient Effect
        </Typography>
        <InputOTP
          length={6}
          gradient
          value={values.gradient}
          onChange={(value) => setValues((prev) => ({ ...prev, gradient: value }))}
        />
      </Box>
    </Box>
  );
};

export const AllStates: Story = {
  render: () => <AllStatesComponent />,
};

const InteractiveStatesComponent = () => {
  const [values, setValues] = useState({
    hover: '',
    focus: '',
    active: '',
    complete: '',
  });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 4 }}>
      <Typography variant="h5" gutterBottom>
        Interactive States Demo
      </Typography>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Hover over the inputs
        </Typography>
        <InputOTP
          length={4}
          color="primary"
          value={values.hover}
          onChange={(value) => setValues((prev) => ({ ...prev, hover: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Focus state (click to focus)
        </Typography>
        <InputOTP
          length={4}
          color="secondary"
          value={values.focus}
          onChange={(value) => setValues((prev) => ({ ...prev, focus: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Active state (type to see)
        </Typography>
        <InputOTP
          length={4}
          color="success"
          value={values.active}
          onChange={(value) => setValues((prev) => ({ ...prev, active: value }))}
        />
      </Box>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Complete state (fill all inputs)
        </Typography>
        <InputOTP
          length={4}
          color="warning"
          value={values.complete}
          onChange={(value) => setValues((prev) => ({ ...prev, complete: value }))}
          onComplete={(value) => {
            // Completed with value
            void value;
          }}
        />
      </Box>
    </Box>
  );
};

export const InteractiveStates: Story = {
  render: () => <InteractiveStatesComponent />,
};

const ResponsiveComponent = () => {
  const [value, setValue] = useState('');

  return (
    <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
      <Typography variant="h5" gutterBottom>
        Responsive InputOTP
      </Typography>
      
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Mobile View (xs-sm)
          </Typography>
          <Box sx={{ maxWidth: '320px' }}>
            <InputOTP
              size="sm"
              length={4}
              value={value}
              onChange={setValue}
            />
          </Box>
        </Box>

        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Tablet View (md)
          </Typography>
          <Box sx={{ maxWidth: '768px' }}>
            <InputOTP
              size="md"
              length={6}
              value={value}
              onChange={setValue}
            />
          </Box>
        </Box>

        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Desktop View (lg-xl)
          </Typography>
          <Box sx={{ maxWidth: '1200px' }}>
            <InputOTP
              size="lg"
              length={8}
              value={value}
              onChange={setValue}
            />
          </Box>
        </Box>

        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Responsive with MUI Breakpoints
          </Typography>
          <Box
            sx={{
              '& .MuiInputBase-root': {
                fontSize: { xs: '14px', sm: '16px', md: '18px' },
              },
            }}
          >
            <InputOTP
              length={6}
              value={value}
              onChange={setValue}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export const Responsive: Story = {
  render: () => <ResponsiveComponent />,
};

/** The rows of a 320, 360 and 390 phone's sheet: the screen less 24 on each side. */
const FIT_ROWS = [
  { phone: 320, row: 272 },
  { phone: 360, row: 312 },
  { phone: 390, row: 342 },
] as const;

const FitWidthComponent = () => {
  const [value, setValue] = useState('482913');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {FIT_ROWS.map(({ phone, row }) => (
        <Box key={phone} sx={{ width: row, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="subtitle2">
            {phone}px phone, {row}px row
          </Typography>
          <InputOTP
            fit="width"
            size="lg"
            length={6}
            value={value}
            onChange={setValue}
            aria-label={`Code, ${phone}px row`}
            dataTestId={`otp-fit-${phone}`}
          />
        </Box>
      ))}
    </Box>
  );
};

/**
 * `fit="width"` (FUT-4585): the boxes keep the size's height and type and
 * narrow to share the row — portrait on a 320 phone, square once the row has
 * room — instead of dropping to `xs`.
 */
export const FitWidth: Story = {
  render: () => <FitWidthComponent />,
};

/**
 * The phone rows 8 grouped boxes fit under `fit="width"`: they need
 * 8 x 32 + 8 x 6 + 6 = 310px at the 32px floor, so a 320 phone's 272px row
 * (24px padding) is too narrow — see `InputOTP.md`, "Grouping the boxes".
 */
const GROUPED_FIT_ROWS = FIT_ROWS.filter(({ row }) => row >= 310);

/** The states the device install code is seen in, each as its own row. */
const GROUPED_STATES = [
  { label: 'Empty', value: '', error: false },
  { label: 'Typing', value: '48217', error: false },
  { label: 'Filled', value: '48217305', error: false },
  { label: 'Error', value: '48217305', error: true },
] as const;

const GroupedComponent = () => {
  const [value, setValue] = useState('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Interactive: 8 boxes in groups of 4
        </Typography>
        <InputOTP
          length={8}
          groupSize={4}
          value={value}
          onChange={setValue}
          aria-label="Install code"
          dataTestId="otp-grouped"
        />
      </Box>
      {GROUPED_STATES.map(({ label, value: shown, error }) => (
        <Box key={label}>
          <Typography variant="subtitle2" gutterBottom>
            {label}
          </Typography>
          <InputOTP length={8} groupSize={4} value={shown} error={error} aria-label={`Install code, ${label}`} />
        </Box>
      ))}
      {GROUPED_FIT_ROWS.map(({ phone, row }) => (
        <Box key={phone} sx={{ width: row, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="subtitle2">
            fit="width", {phone}px phone, {row}px row
          </Typography>
          <InputOTP
            fit="width"
            length={8}
            groupSize={4}
            value="48217305"
            aria-label={`Install code, ${phone}px row`}
            dataTestId={`otp-grouped-fit-${phone}`}
          />
        </Box>
      ))}
    </Box>
  );
};

/**
 * `groupSize` (FUT-6875): 8 boxes drawn as two groups of 4 ("XXXX XXXX"), the
 * device install code. Typing, paste and Backspace run across the separator;
 * without the prop the row is drawn as before.
 */
export const Grouped: Story = {
  render: () => <GroupedComponent />,
};
