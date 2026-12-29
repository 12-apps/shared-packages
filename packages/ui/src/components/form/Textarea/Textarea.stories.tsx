import type { Meta, StoryObj } from '@storybook/react-vite';
import { Edit3, FileText, MessageCircle, Star } from 'lucide-react';

import { Textarea } from './Textarea';
import { PT_BR_RICH_EDITOR_TOOLBAR_COPY } from '../../../pt-BR';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';
import { Box } from '../../layout/Box/Box';
import { Columns } from '../../layout/Columns/Columns';
import { Stack } from '../../layout/Stack/Stack';
import { Heading } from '../../typography/Heading/Heading';

const meta = {
  title: 'Form/Textarea',
  component: Textarea,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs', 'component:Textarea'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['default', 'autosize', 'resizable', 'rich'],
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    iconPosition: {
      control: { type: 'select' },
      options: ['start', 'end'],
    },
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    placeholder: 'Enter your message...',
    variant: 'default',
    size: 'md',
    color: 'primary',
  },
};

export const WithLabel: Story = {
  args: {
    label: 'Your Message',
    placeholder: 'Type your message here...',
    helperText: 'This field is required',
  },
};

/** `labelWeight`: the label's weight, by the names `Text` has; medium when unset. */
export const LabelWeight: Story = {
  args: {
    label: 'Alguma observação?',
    labelWeight: 'bold',
    placeholder: 'Ex.: sem cebola',
  },
};

export const Variants: Story = {
  // `rich` is a DOM editor and `resizable` a mouse drag: the native types have neither.
  tags: ['native-skip'],
  render: () => (
    <Stack gap={3}>
      <Stack gap={1}>
        <Heading level="h6">Default</Heading>
        <Textarea placeholder="Default textarea..." />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Autosize</Heading>
        <Textarea
          variant="autosize"
          placeholder="This textarea will grow as you type..."
          minRows={2}
          maxRows={6}
        />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Resizable</Heading>
        <Textarea variant="resizable" placeholder="You can manually resize this textarea..." />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Rich Text Editor</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          placeholder="Rich text editor with formatting tools..."
          label="Rich Text Editor"
          helperText="Format your content with bold, italic, lists, and more"
        />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Rich Text with Glass Effect</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          glass
          placeholder="Rich textarea with glass effect..."
          label="Glass Rich Editor"
        />
      </Stack>
    </Stack>
  ),
};

export const Colors: Story = {
  render: () => (
    <Columns columns={[1, 1]} from={620} gap={2}>
      <Textarea color="primary" placeholder="Primary color" label="Primary" />
      <Textarea color="secondary" placeholder="Secondary color" label="Secondary" />
      <Textarea color="success" placeholder="Success color" label="Success" />
      <Textarea color="warning" placeholder="Warning color" label="Warning" />
      <Textarea color="danger" placeholder="Danger color" label="Danger" />
      <Textarea color="neutral" placeholder="Neutral color" label="Neutral" />
    </Columns>
  ),
};

export const Sizes: Story = {
  render: () => (
    <Stack gap={2}>
      <Textarea size="xs" placeholder="Extra small textarea" label="Extra Small (xs)" />
      <Textarea size="sm" placeholder="Small textarea" label="Small (sm)" />
      <Textarea size="md" placeholder="Medium textarea" label="Medium (md)" />
      <Textarea size="lg" placeholder="Large textarea" label="Large (lg)" />
      <Textarea size="xl" placeholder="Extra large textarea" label="Extra Large (xl)" />
    </Stack>
  ),
};

export const WithIcons: Story = {
  // `icon` is absent from the native types, and these are DOM `<svg>`s.
  tags: ['native-skip'],
  render: () => (
    <Stack gap={3}>
      <Textarea
        icon={<MessageCircle size={20} />}
        placeholder="Message with start icon..."
        label="Start Icon"
      />

      <Textarea
        icon={<Edit3 size={20} />}
        iconPosition="end"
        placeholder="Message with end icon..."
        label="End Icon"
      />

      <Textarea
        icon={<FileText size={20} />}
        glass
        placeholder="Glass effect with icon..."
        label="Glass + Icon"
      />
    </Stack>
  ),
};

export const SpecialEffects: Story = {
  // `glass`, `gradient`, `glow` and `glassLabel` are absent from the native types.
  tags: ['native-skip'],
  render: () => (
    <Columns columns={[1, 1]} from={620} gap={3}>
      <Stack gap={1}>
        <Heading level="h6">Glass Morphism</Heading>
        <Textarea glass placeholder="Glass morphism effect..." icon={<Star size={20} />} />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Gradient Border</Heading>
        <Textarea gradient placeholder="Gradient border effect..." color="secondary" />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Glow Effect</Heading>
        <Textarea glow placeholder="Glowing textarea..." color="success" />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Glass Label</Heading>
        <Textarea glassLabel label="Glass Label" placeholder="Textarea with glass label..." />
      </Stack>
    </Columns>
  ),
};

export const ErrorStates: Story = {
  render: () => (
    <Stack gap={3}>
      <Textarea
        error
        label="Error State"
        placeholder="This field has an error..."
        helperText="This field is required"
      />

      <Textarea
        error
        glass
        label="Glass + Error"
        placeholder="Glass effect with error..."
        helperText="Please fix this error"
        icon={<MessageCircle size={20} />}
      />
    </Stack>
  ),
};

export const RichTextShowcase: Story = {
  // `rich` is a DOM editor, absent from the native types.
  tags: ['native-skip'],
  render: () => (
    <Stack gap={3}>
      <Stack gap={1}>
        <Heading level="h6">Rich Text Editor - Primary</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          color="primary"
          placeholder="Start writing your content..."
          label="Content Editor"
          helperText="Use the toolbar to format your text"
        />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Rich Text with Character Limit</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          color="secondary"
          placeholder="Limited character content..."
          label="Limited Editor"
          maxLength={500}
          helperText="Maximum 500 characters"
        />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Glass Rich Editor</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          glass
          glassLabel
          color="success"
          placeholder="Beautiful glass effect editor..."
          label="Premium Editor"
        />
      </Stack>
    </Stack>
  ),
};

export const Playground: Story = {
  args: {
    placeholder: 'Playground textarea...',
    label: 'Playground',
    helperText: 'Try different combinations',
    variant: 'default',
    size: 'md',
    color: 'primary',
    glass: false,
    gradient: false,
    glow: false,
    glassLabel: false,
    error: false,
    iconPosition: 'start',
  },
};

// Required story exports for validation
export const AllVariants: Story = {
  // `rich` is a DOM editor and `resizable` a mouse drag: the native types have neither.
  tags: ['native-skip'],
  render: () => (
    <Stack gap={3}>
      <Stack gap={1}>
        <Heading level="h6">Default</Heading>
        <Textarea placeholder="Default textarea..." />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Autosize</Heading>
        <Textarea
          variant="autosize"
          placeholder="This textarea will grow as you type..."
          minRows={2}
          maxRows={6}
        />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Resizable</Heading>
        <Textarea variant="resizable" placeholder="You can manually resize this textarea..." />
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Rich Text Editor</Heading>
        <Textarea
          variant="rich"
          richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY}
          placeholder="Rich text editor with formatting tools..."
          label="Rich Text Editor"
          helperText="Format your content with bold, italic, lists, and more"
        />
      </Stack>
    </Stack>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Stack gap={2}>
      <Textarea size="xs" placeholder="Extra small textarea" label="Extra Small (xs)" />
      <Textarea size="sm" placeholder="Small textarea" label="Small (sm)" />
      <Textarea size="md" placeholder="Medium textarea" label="Medium (md)" />
      <Textarea size="lg" placeholder="Large textarea" label="Large (lg)" />
      <Textarea size="xl" placeholder="Extra large textarea" label="Extra Large (xl)" />
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack gap={3}>
      <Textarea
        label="Normal State"
        placeholder="Normal state textarea..."
        helperText="Normal helper text"
      />

      <Textarea
        disabled
        label="Disabled State"
        placeholder="Disabled textarea..."
        helperText="This field is disabled"
      />

      <Textarea
        readOnly
        label="Read Only State"
        value="This content is read-only"
        helperText="Read-only field"
      />

      <Textarea
        error
        label="Error State"
        placeholder="This field has an error..."
        helperText="This field is required"
      />

      <Textarea
        required
        label="Required State"
        placeholder="This field is required..."
        helperText="Please fill this field"
      />
    </Stack>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <Stack gap={3}>
      <Textarea
        label="Hover State"
        placeholder="Hover over this textarea..."
        helperText="Hover effect active"
      />

      <Textarea
        autoFocus
        label="Focus State"
        placeholder="This textarea is focused..."
        helperText="Focus effect active"
      />

      <Textarea
        label="Active State"
        placeholder="Type in this textarea..."
        helperText="Interactive state demonstration"
      />

      <Textarea
        glass
        label="Glass Interactive"
        placeholder="Glass effect with interactions..."
        helperText="Glass morphism with hover effects"
      />
    </Stack>
  ),
};

export const Responsive: Story = {
  render: () => (
    <Stack gap={3}>
      <Stack gap={1}>
        <Heading level="h6">Mobile (xs)</Heading>
        <Box maxWidth={320}>
          <Textarea
            size="sm"
            placeholder="Mobile optimized textarea..."
            label="Mobile Size"
            helperText="Optimized for mobile devices"
          />
        </Box>
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Tablet (md)</Heading>
        <Box maxWidth={768}>
          <Textarea
            size="md"
            placeholder="Tablet optimized textarea..."
            label="Tablet Size"
            helperText="Optimized for tablet devices"
          />
        </Box>
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Desktop (lg)</Heading>
        <Box maxWidth={1024}>
          <Textarea
            size="lg"
            placeholder="Desktop optimized textarea..."
            label="Desktop Size"
            helperText="Optimized for desktop devices"
          />
        </Box>
      </Stack>

      <Stack gap={1}>
        <Heading level="h6">Full Width Responsive</Heading>
        <Textarea
          variant="autosize"
          placeholder="This textarea adapts to container width..."
          label="Responsive Textarea"
          helperText="Adapts to container width and content height"
        />
      </Stack>
    </Stack>
  ),
};

const OBSERVATION =
  'Sem cebola e sem coentro, por favor. O portão da garagem está quebrado: entregue na portaria do bloco B e avise pelo interfone, porque a campainha do apartamento não funciona depois das 22h.';
const numbered = (count: number): string =>
  Array.from({ length: count }, (_, index) => `${index + 1}. Item do pedido`).join('\n');

/** The box is as tall as its own lines, down to `minRows`; only `autosize` stops at `maxRows`. */
export const Rows: Story = {
  render: () => (
    <Stack gap={3}>
      <Textarea label="Uma linha" minRows={1} defaultValue="Sem cebola" />
      <Textarea
        label="Observações do pedido para a cozinha e para o entregador"
        defaultValue={`${OBSERVATION} ${OBSERVATION}`}
        helperText="Este texto aparece na comanda da cozinha e no aplicativo do entregador."
      />
      <Textarea label="Oito linhas, sem limite" defaultValue={numbered(8)} />
      <Textarea
        label="Oito linhas, limite de cinco"
        variant="autosize"
        minRows={2}
        maxRows={5}
        defaultValue={numbered(8)}
      />
    </Stack>
  ),
};
