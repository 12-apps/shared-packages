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
  List,
  ListOrdered,
  Monitor,
  Moon,
  Pause,
  Play,
  Quote,
  SkipBack,
  SkipForward,
  Star,
  Sun,
  TriangleAlert,
  Underline,
} from 'lucide-react';
import { type ComponentProps, type ReactNode, useState } from 'react';

import { ToggleGroup } from './ToggleGroup';
import { tinted } from './ToggleGroup.tint';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';

const meta: Meta<typeof ToggleGroup> = {
  title: 'Form/ToggleGroup',
  component: ToggleGroup,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs', 'component:ToggleGroup'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['single', 'multiple', 'exclusive'],
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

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

const listOptions = [
  { value: 'bullet', label: 'Bullets', icon: <List size={16} /> },
  { value: 'numbered', label: 'Numbers', icon: <ListOrdered size={16} /> },
  { value: 'quote', label: 'Quote', icon: <Quote size={16} /> },
];

const themeOptions = [
  { value: 'light', label: 'Light', icon: <Sun size={16} /> },
  { value: 'dark', label: 'Dark', icon: <Moon size={16} /> },
  { value: 'system', label: 'System', icon: <Monitor size={16} /> },
];

const mediaOptions = [
  { value: 'previous', label: '', icon: <SkipBack size={16} /> },
  { value: 'play', label: '', icon: <Play size={16} /> },
  { value: 'pause', label: '', icon: <Pause size={16} /> },
  { value: 'next', label: '', icon: <SkipForward size={16} /> },
];

const actionOptions = [
  { value: 'like', label: 'Like', icon: <Heart size={16} /> },
  { value: 'star', label: 'Star', icon: <Star size={16} /> },
  { value: 'bookmark', label: 'Save', icon: <Bookmark size={16} /> },
];

export const Default: Story = {
  args: {
    variant: 'single',
    color: 'primary',
    size: 'md',
    options: alignOptions,
  },
};

const VariantsComponent = () => {
  const [singleValue, setSingleValue] = useState<string>('');
  const [multipleValue, setMultipleValue] = useState<string[]>([]);
  const [exclusiveValue, setExclusiveValue] = useState<string>('');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Single Selection
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Only one option can be selected at a time
        </Typography>
        <ToggleGroup
          variant="single"
          options={alignOptions}
          value={singleValue}
          onChange={(event, value) => setSingleValue(value || '')}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Multiple Selection
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Multiple options can be selected
        </Typography>
        <ToggleGroup
          variant="multiple"
          color="secondary"
          options={formatOptions}
          value={multipleValue}
          onChange={(event, value) => setMultipleValue(value || [])}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Exclusive Selection
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Exactly one option must be selected
        </Typography>
        <ToggleGroup
          variant="exclusive"
          color="success"
          options={themeOptions}
          value={exclusiveValue}
          onChange={(event, value) => setExclusiveValue(value || themeOptions[0]?.value || '')}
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
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 3 }}
    >
      {colors.map((color) => (
        <Box key={color}>
          <Typography variant="h6" gutterBottom sx={{ textTransform: 'capitalize' }}>
            {color}
          </Typography>
          <ToggleGroup
            color={color}
            options={alignOptions}
            value={values[color]}
            onChange={(event, value) => setValues((prev) => ({ ...prev, [color]: value || '' }))}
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
          <ToggleGroup
            size={size}
            options={formatOptions}
            value={values[size]}
            onChange={(event, value) => setValues((prev) => ({ ...prev, [size]: value || '' }))}
          />
        </Box>
      ))}
    </Box>
  );
};

export const Sizes: Story = {
  render: () => <SizesComponent />,
};

const IconOnlyComponent = () => {
  const [mediaValue, setMediaValue] = useState('');

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Media Controls
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Icon-only toggle group for media controls
      </Typography>
      <ToggleGroup
        options={mediaOptions}
        value={mediaValue}
        onChange={(event, value) => setMediaValue(value || '')}
        color="secondary"
        size="lg"
      />
    </Box>
  );
};

export const IconOnly: Story = {
  render: () => <IconOnlyComponent />,
};

const WithLabelsComponent = () => {
  const [listValue, setListValue] = useState('');

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        List Formatting
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Toggle group with icons and labels
      </Typography>
      <ToggleGroup
        options={listOptions}
        value={listValue}
        onChange={(event, value) => setListValue(value || '')}
        color="warning"
        size="md"
      />
    </Box>
  );
};

export const WithLabels: Story = {
  render: () => <WithLabelsComponent />,
};

const SpecialEffectsComponent = () => {
  const [values, setValues] = useState({
    glass: '',
    gradient: '',
    combined: '',
  });

  return (
    <Box
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 3 }}
    >
      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Morphism
        </Typography>
        <ToggleGroup
          glass
          options={themeOptions}
          value={values.glass}
          onChange={(event, value) => setValues((prev) => ({ ...prev, glass: value || '' }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Gradient
        </Typography>
        <ToggleGroup
          gradient
          color="secondary"
          options={alignOptions}
          value={values.gradient}
          onChange={(event, value) => setValues((prev) => ({ ...prev, gradient: value || '' }))}
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Combined Effects
        </Typography>
        <ToggleGroup
          glass
          gradient
          glow
          color="success"
          size="lg"
          options={actionOptions}
          value={values.combined}
          onChange={(event, value) => setValues((prev) => ({ ...prev, combined: value || '' }))}
        />
      </Box>
    </Box>
  );
};

export const SpecialEffects: Story = {
  render: () => <SpecialEffectsComponent />,
};

const MultipleSelectionComponent = () => {
  const [formatValue, setFormatValue] = useState(['bold']);

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Text Formatting
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Multiple formatting options can be active simultaneously
      </Typography>
      <ToggleGroup
        variant="multiple"
        options={formatOptions}
        value={formatValue}
        onChange={(event, value) => setFormatValue(value || [])}
        color="primary"
        size="md"
      />

      <Box sx={{ mt: 2 }}>
        <Typography variant="body2" color="text.secondary">
          Selected: {formatValue.join(', ') || 'None'}
        </Typography>
      </Box>
    </Box>
  );
};

export const MultipleSelection: Story = {
  render: () => <MultipleSelectionComponent />,
};

const WithDisabledOptionsComponent = () => {
  const [value, setValue] = useState('');

  const optionsWithDisabled = [
    { value: 'option1', label: 'Available', icon: <Star size={16} /> },
    { value: 'option2', label: 'Disabled', icon: <Heart size={16} />, disabled: true },
    { value: 'option3', label: 'Available', icon: <Bookmark size={16} /> },
  ];

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        With Disabled Options
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Some options can be disabled
      </Typography>
      <ToggleGroup
        options={optionsWithDisabled}
        value={value}
        onChange={(event, value) => setValue(value || '')}
        color="danger"
      />
    </Box>
  );
};

export const WithDisabledOptions: Story = {
  render: () => <WithDisabledOptionsComponent />,
};

export const Playground: Story = {
  args: {
    variant: 'single',
    color: 'primary',
    size: 'md',
    options: formatOptions,
    glass: false,
    gradient: false,
    glow: false,
  },
};

// Required story exports for validation
export const AllVariants: Story = {
  render: () => <VariantsComponent />,
};

export const AllSizes: Story = {
  render: () => <SizesComponent />,
};

const StatesComponent = () => {
  const [normalValue, setNormalValue] = useState('center');
  const [disabledValue, setDisabledValue] = useState('');
  const [glasValue, setGlasValue] = useState('');
  const [gradientValue, setGradientValue] = useState('left');

  const disabledOptions = alignOptions.map((opt) => ({ ...opt, disabled: true }));

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Normal State
        </Typography>
        <ToggleGroup
          options={alignOptions}
          value={normalValue}
          onChange={(event, value) => setNormalValue(value || '')}
          color="primary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Disabled State
        </Typography>
        <ToggleGroup
          options={disabledOptions}
          value={disabledValue}
          onChange={(event, value) => setDisabledValue(value || '')}
          color="secondary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Glass Effect State
        </Typography>
        <ToggleGroup
          glass
          options={themeOptions}
          value={glasValue}
          onChange={(event, value) => setGlasValue(value || '')}
          color="success"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Gradient State
        </Typography>
        <ToggleGroup
          gradient
          options={alignOptions}
          value={gradientValue}
          onChange={(event, value) => setGradientValue(value || '')}
          color="warning"
        />
      </Box>
    </Box>
  );
};

export const AllStates: Story = {
  render: () => <StatesComponent />,
};

const InteractiveComponent = () => {
  const [hoverValue, setHoverValue] = useState('');
  const [focusValue, setFocusValue] = useState('left');
  const [activeValue, setActiveValue] = useState(['bold', 'italic']);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Hover & Focus States
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Hover over options to see hover effects
        </Typography>
        <ToggleGroup
          options={alignOptions}
          value={hoverValue}
          onChange={(event, value) => setHoverValue(value || '')}
          color="primary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Pre-selected (Active)
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Some options are pre-selected
        </Typography>
        <ToggleGroup
          variant="single"
          options={alignOptions}
          value={focusValue}
          onChange={(event, value) => setFocusValue(value || '')}
          color="secondary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Multiple Active States
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Multiple options can be active simultaneously
        </Typography>
        <ToggleGroup
          variant="multiple"
          options={formatOptions}
          value={activeValue}
          onChange={(event, value) => setActiveValue(value || [])}
          color="success"
        />
      </Box>
    </Box>
  );
};

export const InteractiveStates: Story = {
  render: () => <InteractiveComponent />,
};

const ResponsiveComponent = () => {
  const [mobileValue, setMobileValue] = useState('');
  const [tabletValue, setTabletValue] = useState(['bold']);
  const [desktopValue, setDesktopValue] = useState('center');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h6" gutterBottom>
          Mobile Layout (Small)
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Compact size with touch-friendly targets
        </Typography>
        <ToggleGroup
          size="sm"
          options={mediaOptions}
          value={mobileValue}
          onChange={(event, value) => setMobileValue(value || '')}
          color="primary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Tablet Layout (Medium)
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Medium size with balanced spacing
        </Typography>
        <ToggleGroup
          variant="multiple"
          size="md"
          options={formatOptions}
          value={tabletValue}
          onChange={(event, value) => setTabletValue(value || [])}
          color="secondary"
        />
      </Box>

      <Box>
        <Typography variant="h6" gutterBottom>
          Desktop Layout (Large)
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          Large size with comfortable spacing for mouse interaction
        </Typography>
        <ToggleGroup
          size="lg"
          options={alignOptions}
          value={desktopValue}
          onChange={(event, value) => setDesktopValue(value || '')}
          color="success"
        />
      </Box>
    </Box>
  );
};

export const Responsive: Story = {
  render: () => <ResponsiveComponent />,
};

/**
 * The segmented control (ADR 0190): equal parts in one frame, the chosen one
 * filled — on the `surface` ground (a settings question), on the `field`
 * ground as wide as its parts (a control among fields, 48px touch targets),
 * and `fit`, parts sized to their labels.
 */
export const Segmented: Story = {
  args: { options: [] },
  render: function SegmentedStory() {
    const [question, setQuestion] = useState<string | null>('station');
    const [sellsBy, setSellsBy] = useState<string | null>('unit');
    const [every, setEvery] = useState<string | null>('1');
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 420 }}>
        <ToggleGroup
          look="segmented"
          variant="exclusive"
          size="sm"
          aria-label="Seguir o horário"
          value={question}
          onChange={(_event, next: string | null) => next && setQuestion(next)}
          options={[
            { value: 'station', label: 'Estação' },
            { value: 'category', label: 'Categoria' },
            { value: 'own', label: 'Próprio' },
          ]}
          dataTestId="segmented-surface"
        />
        <ToggleGroup
          look="segmented"
          tone="field"
          fullWidth={false}
          partMinWidth={120}
          partMinHeight={48}
          partPaddingX={1.5}
          variant="exclusive"
          size="sm"
          aria-label="Como vende"
          value={sellsBy}
          onChange={(_event, next: string | null) => next && setSellsBy(next)}
          options={[
            { value: 'unit', label: 'Por unidade' },
            { value: 'kg', label: 'Por kg' },
          ]}
          dataTestId="segmented-field"
        />
        <ToggleGroup
          look="fit"
          variant="exclusive"
          size="sm"
          aria-label="Repetir"
          value={every}
          onChange={(_event, next: string | null) => next && setEvery(next)}
          options={[
            { value: '1', label: '1', ariaLabel: 'toda semana' },
            { value: '2', label: '2', ariaLabel: 'a cada 2 semanas' },
            { value: '4', label: '4', ariaLabel: 'a cada 4 semanas' },
          ]}
          dataTestId="segmented-fit"
        />
      </Box>
    );
  },
};

/**
 * A segmented group with a part held off: the off part draws the theme's
 * `text.disabled` ink on the paper ground (AA where the theme holds that ink at
 * AA), and a chosen part that is off keeps the primary ink on the disabled grey.
 * A pick the host refuses keeps its value; when the picked part comes back
 * disabled, the keyboard focus moves to the chosen part (not shown here).
 */
export const SegmentedDisabled: Story = {
  args: { options: [] },
  render: function SegmentedDisabledStory() {
    const [use, setUse] = useState<string | null>('till');
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxWidth: 420 }}>
        <ToggleGroup
          look="segmented"
          variant="exclusive"
          size="sm"
          aria-label="Use"
          value={use}
          // The host refuses `tables`: the value stays where it was.
          onChange={(_event, next: string | null) => next && next !== 'tables' && setUse(next)}
          options={[
            { value: 'till', label: 'Till' },
            { value: 'tables', label: 'Tables' },
            { value: 'market', label: 'Market', disabled: true },
          ]}
          dataTestId="segmented-disabled"
        />
        <Typography variant="caption">Tables is refused by the host; Market is off.</Typography>
      </Box>
    );
  },
};

/** The grouped look sized by the caller: a 46px group, 44px parts, 14px side padding, a 14px semibold label. */
export const GroupedSizing: Story = {
  render: () => {
    const Demo = () => {
      const [value, setValue] = useState<string | null>('all');
      return (
        <ToggleGroup
          variant="exclusive"
          options={[
            { value: 'all', label: 'Tudo' },
            { value: 'late', label: 'Atrasados' },
            { value: 'ready', label: 'Prontos' },
          ]}
          value={value}
          onChange={(_, next: string | null) => setValue(next)}
          groupHeight={46}
          partMinHeight={44}
          partPaddingX={1.75}
          labelSize={14}
          labelWeight="semibold"
          dataTestId="grouped-sizing"
        />
      );
    };
    return <Demo />;
  },
};


const SYSTEMS = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'android', label: 'Android' },
];

export const Framed: Story = {
  render: () => {
    const Case = ({ title, ...props }: { title: string } & Partial<ComponentProps<typeof ToggleGroup>>) => {
      const [value, setValue] = useState<string | null>('windows');
      return (
        <Box>
          <Typography variant="caption">{title}</Typography>
          <ToggleGroup
            look="framed"
            variant="exclusive"
            color="primary"
            labelWeight="semibold"
            options={SYSTEMS}
            value={value}
            onChange={(_, next: string | null) => setValue(next)}
            aria-label={title}
            {...props}
          />
        </Box>
      );
    };
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, maxWidth: 600 }}>
        <Case title="Chosen and unchosen" />
        <Case title="Hugging its parts" fullWidth={false} />
        <Case title="A disabled part" options={[...SYSTEMS.slice(0, 2), { ...SYSTEMS[2]!, disabled: true }]} />
        <Case title="Disabled, the chosen part included" disabled />
        <Case title="Busy" busy />
        <Case title="Quiet selection" selection="quiet" />
        <Case title="Gradient" gradient />
        <Case
          title="Too long for its part"
          options={[
            { value: 'windows', label: 'Windows 11 para computadores de balcão' },
            { value: 'linux', label: 'Linux', icon: <Monitor size={16} /> },
            { value: 'android', label: 'Android para tablets', icon: <Monitor size={16} /> },
          ]}
        />
      </Box>
    );
  },
};

const FLOOR_CHOICES = [
  { value: 'pending', label: 'Pendentes', count: 3, Glyph: Clock },
  { value: 'urgent', label: 'Urgentes', count: 1, Glyph: TriangleAlert },
  { value: 'all', label: 'Todas', count: 12, Glyph: LayoutGrid },
  { value: 'cards', label: 'Comandas', count: 4, Glyph: CreditCard },
];

/**
 * An icon and a bold count, the pair a floor filter stacks over each name. Its
 * ink is said, not inherited: a native part hands its ink to its label only,
 * so the chosen part's pair takes the page ground the inverse choice draws in.
 */
function FloorCount({ chosen, count, children }: { chosen: boolean; count: number; children: ReactNode }) {
  const ink = chosen ? 'inverseDefault' : 'main';
  return (
    <Stack direction="row" align="center" gap={0.5}>
      <Text ink={ink} lineHeight={1}>{children}</Text>
      <Text ink={ink} size="sm" weight="bold">{count}</Text>
    </Stack>
  );
}

const ANSWERS = [
  { value: 'late', label: 'Demorou' },
  { value: 'wrong', label: 'Veio errado' },
  { value: 'other', label: 'Outro motivo' },
];

/**
 * `selection={tinted}`: a short row of answers, each outlined on the paper, the
 * chosen one in a wash of the colour with its line and its dark ink.
 */
export const TintedChoice: Story = {
  render: () => {
    const Row = ({ title, ...props }: { title: string } & Partial<Omit<ComponentProps<typeof ToggleGroup>, 'ref'>>) => {
      const [value, setValue] = useState<string | null>('wrong');
      return (
        <Stack gap={0.5}>
          <Text size="sm" color="secondary">{title}</Text>
          <ToggleGroup
            selection={tinted}
            variant="exclusive"
            size="sm"
            fullWidth
            partPaddingX={0.5}
            options={ANSWERS}
            value={value}
            onChange={(_, next: string | null) => setValue(next)}
            aria-label={title}
            dataTestId={`tint-${title}`}
            {...props}
          />
        </Stack>
      );
    };
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, maxWidth: 420 }}>
        <Row title="Primário" />
        <Row title="Sucesso" color="success" />
        <Row title="Neutro" color="neutral" />
        <Row title="Uma opção desligada" options={ANSWERS.map((one) => ({ ...one, disabled: one.value === 'other' }))} />
        <Row title="Tudo desligado" disabled />
      </Box>
    );
  },
};

/**
 * The floor's filter (FUT-9158): the framed look on the raised surface, the
 * chosen part in the body ink, each icon and count above its name in a regular
 * 12px label. With four choices the parts never shrink under their names
 * (`partMinWidth="content"`), so the strip scrolls inside a narrow box instead.
 */
export const FramedFloorFilter: Story = {
  render: () => {
    const Case = ({ title, choices, id = `floor-${choices}` }: { title: string; choices: number; id?: string }) => {
      const [value, setValue] = useState<string | null>('pending');
      const options = FLOOR_CHOICES.slice(0, choices).map(({ Glyph, count, ...option }) => ({
        ...option,
        icon: (
          <FloorCount chosen={option.value === value} count={count}>
            <Glyph size={16} aria-hidden />
          </FloorCount>
        ),
      }));
      return (
        <Box>
          <Typography variant="caption">{title}</Typography>
          <Box sx={{ overflowX: 'auto' }}>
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
              aria-label={title}
              dataTestId={id}
            />
          </Box>
        </Box>
      );
    };
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, maxWidth: 420 }}>
        <Case title="Three choices" choices={3} />
        <Case title="Four choices" choices={4} />
        <Box sx={{ width: 240 }}>
          <Case title="Four choices in a narrow box: the strip scrolls" choices={4} id="floor-narrow" />
        </Box>
      </Box>
    );
  },
};
