import Add from '@mui/icons-material/Add';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Delete from '@mui/icons-material/Delete';
import Save from '@mui/icons-material/Save';
import Stack from '@mui/material/Stack/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from './Button';
import { Box } from '../../layout/Box/Box';
import { Input } from '../Input/Input';
import { Stack as SharedStack } from '../../layout/Stack/Stack';
import { Text } from '../../typography/Text/Text';
import { oneLine, softGround } from '../../../button-extras';
import { Icon } from '../../../icons/Icon';
import ReceiptLongOutlinedIcon from '../../../icons/glyphs/ReceiptLongOutlined';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Button> = {
  title: 'Form/Button',
  component: Button,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs', 'component:Button'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'],
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
    },
    loading: {
      control: { type: 'boolean' },
    },
    glow: {
      control: { type: 'boolean' },
    },
    pulse: {
      control: { type: 'boolean' },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: 'Button',
    variant: 'solid',
  },
};

export const AllVariants: Story = {
  render: () => (
    <Stack spacing={2} direction="column">
        <h1>All Variants</h1>
        <Stack spacing={2} direction="column" alignItems="flex-start">
          <h1>Regular</h1>
          <Stack spacing={2} direction="row">
          <Button variant="solid">Solid</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="text">Text</Button>
          <Button variant="glass">Glass</Button>
          <Button variant="gradient">Gradient</Button>
        </Stack>
      </Stack>
      <Stack spacing={2} direction="column" alignItems="flex-start">
        <h1>Active</h1>
        <Stack spacing={2} direction="row">
          <Button variant="solid" active>Solid</Button>
          <Button variant="outline" active>Outline</Button>
          <Button variant="ghost" active>Ghost</Button>
          <Button variant="text" active>Text</Button>
          <Button variant="glass" active>Glass</Button>
          <Button variant="gradient" active>Gradient</Button>
        </Stack>
      </Stack>
      <Stack spacing={2} direction="column" alignItems="flex-start">
        <h1>Disabled</h1>
        <Stack spacing={2} direction="row">
          <Button variant="solid" disabled>Solid</Button>
          <Button variant="outline" disabled>Outline</Button>
          <Button variant="ghost" disabled>Ghost</Button>
          <Button variant="text" disabled>Text</Button>
          <Button variant="glass" disabled>Glass</Button>
          <Button variant="gradient" disabled>Gradient</Button>
        </Stack>
      </Stack>
      <Stack spacing={2} direction="column" alignItems="flex-start">
        <h1>Glow</h1>
        <Stack spacing={2} direction="row">
          <Button variant="solid" glow>Solid</Button>
          <Button variant="outline" glow>Outline</Button>
          <Button variant="ghost" glow>Ghost</Button>
          <Button variant="text" glow>Text</Button>
          <Button variant="glass" glow>Glass</Button>
          <Button variant="gradient" glow>Gradient</Button>
        </Stack>
      </Stack>
      <Stack spacing={2} direction="column" alignItems="flex-start">
        <h1>Pulse</h1>
        <Stack spacing={2} direction="row">
          <Button variant="solid" pulse>Solid</Button>
          <Button variant="outline" pulse>Outline</Button>
          <Button variant="ghost" pulse>Ghost</Button>
          <Button variant="text" pulse>Text</Button>
          <Button variant="glass" pulse>Glass</Button>
          <Button variant="gradient" pulse>Gradient</Button>
        </Stack>
      </Stack>
      
      <Stack spacing={2} direction="column" alignItems="flex-start">
        <h1>Glow and Pulse</h1>
        <Stack spacing={2} direction="row">
          <Button variant="solid" glow pulse>Solid</Button>
          <Button variant="outline" glow pulse>Outline</Button>
          <Button variant="ghost" glow pulse>Ghost</Button>
          <Button variant="text" glow pulse>Text</Button>
          <Button variant="glass" glow pulse>Glass</Button>
          <Button variant="gradient" glow pulse>Gradient</Button>
        </Stack>
      </Stack>
    </Stack>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Stack spacing={2} direction="row" alignItems="center">
      <Button size="xs">Extra Small</Button>
      <Button size="sm">Small</Button>
      <Button size="md">Medium</Button>
      <Button size="lg">Large</Button>
      <Button size="xl">Extra Large</Button>
    </Stack>
  ),
};

export const AllColors: Story = {
  render: () => (
    <Stack spacing={2}>
      <Stack spacing={2} direction="row">
        <Button color="primary">Primary</Button>
        <Button color="secondary">Secondary</Button>
        <Button color="success">Success</Button>
        <Button color="warning">Warning</Button>
        <Button color="danger">Danger</Button>
        <Button color="neutral">Neutral</Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button variant="outline" color="primary">
          Primary
        </Button>
        <Button variant="outline" color="secondary">
          Secondary
        </Button>
        <Button variant="outline" color="success">
          Success
        </Button>
        <Button variant="outline" color="warning">
          Warning
        </Button>
        <Button variant="outline" color="danger">
          Danger
        </Button>
        <Button variant="outline" color="neutral">
          Neutral
        </Button>
      </Stack>
    </Stack>
  ),
};

export const WithIcons: Story = {
  render: () => (
    <Stack spacing={2} direction="column">
      <Stack spacing={2} direction="row">
        <Button icon={<Save />}>Save</Button>
        <Button variant="outline" icon={<Add />} color="success">
          Add Item
        </Button>
        <Button variant="ghost" icon={<Delete />} color="danger">
          Delete
        </Button>
        <Button variant="gradient" icon={<ArrowForward />}>
          Continue
        </Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button icon={<ArrowForward />} iconPosition="right">
          Next
        </Button>
        <Button variant="outline" icon={<ArrowForward />} iconPosition="right" color="success">
          Proceed
        </Button>
        <Button variant="ghost" icon={<ArrowForward />} iconPosition="right" color="danger">
          Go Forward
        </Button>
        <Button variant="gradient" icon={<ArrowForward />} iconPosition="right">
          Continue
        </Button>
      </Stack>
    </Stack>
  ),
};

/**
 * `keepFocus` (FUT-6094): a scale station's card reader types into the field,
 * so pressing Tarar or Pesar must leave the caret where it is. Click the field,
 * then the two `keepFocus` buttons: the field keeps the focus. "Comum" is a
 * button without the prop, and takes it.
 */
export const KeepFocus: Story = {
  render: () => (
    <Box direction="column" gap={2} width={320}>
      <Input label="Cartão" placeholder="Aproxime o cartão" dataTestId="reader" />
      <Box direction="row" gap={1}>
        <Button keepFocus variant="outline">
          Tarar
        </Button>
        <Button keepFocus>Pesar</Button>
        <Button variant="text">Comum</Button>
      </Box>
    </Box>
  ),
};

/** `shape="pill"` rounds the ends whole; `borderStyle="dashed"` draws an outline's line dashed. */
export const PillAndDashed: Story = {
  render: () => (
    <Box gap={1} align="start">
      <Button variant="outline" shape="pill" borderStyle="dashed" dataTestId="pill-dashed">
        Montar outro
      </Button>
      <Button variant="outline" shape="pill" borderStyle="dashed" disabled dataTestId="pill-dashed-off">
        Montar outro
      </Button>
      <Button shape="pill" dataTestId="pill">
        Adicionar
      </Button>
    </Box>
  ),
};

/** `borderColor="divider"`: an outline as quiet as the rules around it, next to the field border a neutral one rests on. */
export const QuietBorder: Story = {
  render: () => (
    <Box direction="row" gap={1}>
      <Button variant="outline" color="neutral" dataTestId="border-field">Play a test</Button>
      <Button variant="outline" color="neutral" borderColor="divider" dataTestId="border-divider">Play a test</Button>
    </Box>
  ),
};

/**
 * `underline` (FUT-6094): a text action ("Desfazer") underlined in the
 * button's own label type — weight, letter-spacing, line-height and ink — with
 * the label left a plain string. Disabled greys the line with the label; busy
 * puts the spinner over it as on any button.
 */
export const Underline: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center">
      <Button variant="text" underline>
        Desfazer
      </Button>
      <Button variant="text" underline disabled>
        Desfazer
      </Button>
      <Button variant="text" underline loading>
        Desfazer
      </Button>
    </Box>
  ),
};

/**
 * `inline`: a text action inside a sentence, in the sentence's type on its
 * baseline. Under `md` or on a coarse pointer it takes its own 40px line and
 * the " · " before it leaves (`Box` `below` `{ phoneOrTouch: true, hidden: true }`).
 */
export const Inline: Story = {
  render: () => (
    <Box maxWidth={480}>
      <Text variant="caption" color="secondary">
        Loja cantina0
        <Box component="span" below={{ phoneOrTouch: true, hidden: true }}>
          {' · '}
        </Box>
        <Button variant="text" size="sm" inline underline dataTestId="story-inline">
          Copiar endereço de integração
        </Button>
      </Text>
    </Box>
  ),
};

/** `minTapWidth`: under `md` or on a coarse pointer a short `inline` label ("Sul") has a target 40px wide; beside a mouse each is as wide as its label. */
export const InlineTapWidth: Story = {
  render: () => (
    <Box direction="row" align="center" gap={1} wrap>
      <Button variant="text" inline minTapWidth={40} dataTestId="story-tap-width-short">Sul</Button>
      <Text color="secondary" aria-hidden>›</Text>
      <Button variant="text" inline minTapWidth={40} dataTestId="story-tap-width-long">Regional Nordeste</Button>
    </Box>
  ),
};

/** `labelAlign`: the icon and the label together, in a button wider than they are. */
export const LabelAlign: Story = {
  render: () => (
    <Box width={320} gap={2}>
      <Button fullWidth icon={<Save />}>Centro</Button>
      <Button fullWidth labelAlign="start" icon={<Save />}>Início</Button>
      <Button fullWidth labelAlign="start" loading>Início, carregando</Button>
    </Box>
  ),
};

export const LoadingStates: Story = {
  render: () => (
    <Stack spacing={2} direction="row" useFlexGap sx={{ flexWrap: 'wrap' }}>
      <Button loading>Loading</Button>
      <Button variant="outline" loading color="secondary">
        Processing
      </Button>
      <Button variant="glass" loading>
        Please Wait
      </Button>
      <Button variant="gradient" loading>
        Submitting
      </Button>
    </Stack>
  ),
};

export const SpecialEffects: Story = {
  render: () => (
    <Stack spacing={2} direction="row">
      <Button glow>Glow Effect</Button>
      <Button pulse color="secondary">
        Pulse Animation
      </Button>
      <Button glow pulse variant="gradient">
        Both Effects
      </Button>
      <Button variant="glass" glow>
        Glass with Glow
      </Button>
    </Stack>
  ),
};

export const DisabledStates: Story = {
  render: () => (
    <Stack spacing={2} direction="row">
      <Button disabled>Disabled</Button>
      <Button variant="outline" disabled>
        Disabled Outline
      </Button>
      <Button variant="ghost" disabled>
        Disabled Ghost
      </Button>
      <Button variant="glass" disabled>
        Disabled Glass
      </Button>
      <Button variant="gradient" disabled>
        Disabled Gradient
      </Button>
    </Stack>
  ),
};

export const ComplexExample: Story = {
  render: () => (
    <Stack spacing={3}>
      <Stack spacing={2} direction="row">
        <Button variant="gradient" size="lg" glow icon={<Save />}>
          Save Changes
        </Button>
        <Button variant="glass" size="lg" icon={<ArrowForward />}>
          Continue
        </Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button variant="outline" color="danger" icon={<Delete />}>
          Delete Account
        </Button>
        <Button variant="ghost" color="neutral">
          Cancel
        </Button>
      </Stack>
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack spacing={3}>
      <Stack spacing={2} direction="row">
        <Button>Default</Button>
        <Button disabled>Disabled</Button>
        <Button loading>Loading</Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button variant="outline">Outline Default</Button>
        <Button variant="outline" disabled>
          Outline Disabled
        </Button>
        <Button variant="outline" loading>
          Outline Loading
        </Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button variant="ghost">Ghost Default</Button>
        <Button variant="ghost" disabled>
          Ghost Disabled
        </Button>
        <Button variant="ghost" loading>
          Ghost Loading
        </Button>
      </Stack>
    </Stack>
  ),
};

/**
 * "Focus" is the keyboard focus (`Mui-focusVisible`, what MUI sets on
 * `:focus-visible`): every variant here, solid included, draws the two-tone
 * ring, and shows no focus pulsate under its label.
 */
export const InteractiveStates: Story = {
  render: () => (
    <Stack spacing={2}>
      <Stack spacing={2} direction="row">
        <Button>Normal</Button>
        <Button className="hover">Hover</Button>
        <Button className="Mui-focusVisible">Focus</Button>
        <Button className="active">Active</Button>
      </Stack>
      <Stack spacing={2} direction="row">
        <Button variant="outline">Normal</Button>
        <Button variant="outline" className="hover">
          Hover
        </Button>
        <Button variant="outline" className="Mui-focusVisible">
          Focus
        </Button>
        <Button variant="outline" className="active">
          Active
        </Button>
      </Stack>
    </Stack>
  ),
};

export const Responsive: Story = {
  parameters: {
    viewport: {
      options: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1440px', height: '900px' } },
      },
    },
  },
  render: function Render() {
    // The library's own Stack, so the native storybook draws the row a native
    // app would: `fullWidth` fills it there only under a shared `Box`/`Stack`.
    const wide = useMediaQuery('(min-width:600px)');
    return (
      <Stack spacing={2} sx={{ width: '100%', maxWidth: '600px' }}>
        <SharedStack gap={2} direction={wide ? 'row' : 'column'}>
          <Button fullWidth>Responsive Button 1</Button>
          <Button fullWidth variant="outline">
            Responsive Button 2
          </Button>
        </SharedStack>
        <Stack spacing={2} direction={{ xs: 'column', md: 'row' }}>
          <Button size="sm">Small on Mobile</Button>
          <Button size="md">Medium on Tablet</Button>
          <Button size="lg">Large on Desktop</Button>
        </Stack>
      </Stack>
    );
  },
};

/**
 * `fullWidth` fills the line in a column, and in a row takes the room its siblings leave;
 * two such buttons share the row (FUT-7072).
 */
export const FullWidthRowAndColumn: Story = {
  render: () => (
    <Box gap={2} width={320}>
      <Box gap={1} dataTestId="column">
        <Button fullWidth>Entrar</Button>
      </Box>
      <Box direction="row" gap={1} dataTestId="row-beside">
        <Button variant="outline">Depois</Button>
        <Button fullWidth>Confirmar entrega</Button>
      </Box>
      <Box direction="row" gap={1} dataTestId="row-shared">
        <Button fullWidth variant="outline">
          Cancelar
        </Button>
        <Button fullWidth>Salvar</Button>
      </Box>
    </Box>
  ),
};

/**
 * `tapSize`, `dense` and `noWrap` (FUT-9132). `tapSize={44}`: a stepper's "−"
 * and "+" as 44px squares, where an `sm` button is 40 tall and at least 64
 * wide. `dense`: the size's inline padding one step down (8px on `sm`), beside
 * the same button without it. `noWrap={oneLine}`: the label on one line in a 120px row,
 * whole inside a `Box shrink={0}`, then ending in an ellipsis where the row
 * squeezes the button (its icon keeps its size), above the same button breaking
 * its label.
 */
export const Shape: Story = {
  render: () => (
    <Box gap={3} dataTestId="story-shape">
      <Box direction="row" gap={1} align="center">
        <Button variant="outline" size="sm" tapSize={44} aria-label="Diminuir" dataTestId="story-tap-minus">
          −
        </Button>
        <Button variant="outline" size="sm" tapSize={44} aria-label="Aumentar" dataTestId="story-tap-plus">
          +
        </Button>
        <Button variant="outline" size="sm" aria-label="Aumentar, sem tapSize" dataTestId="story-tap-plain">
          +
        </Button>
      </Box>
      <Box direction="row" gap={1} align="center">
        <Button variant="text" size="sm" dense minTapHeight={40} dataTestId="story-dense">
          Relatar problema
        </Button>
        <Button variant="text" size="sm" minTapHeight={40} dataTestId="story-dense-plain">
          Relatar problema
        </Button>
      </Box>
      <Box direction="row" width={120} dataTestId="story-nowrap-row">
        <Box shrink={0}>
          <Button variant="outline" size="sm" noWrap={oneLine} dataTestId="story-nowrap">
            Trocar de faixa do rodízio
          </Button>
        </Box>
      </Box>
      <Box direction="row" width={120}>
        <Button
          variant="outline"
          size="sm"
          noWrap={oneLine}
          icon={<Icon glyph={ReceiptLongOutlinedIcon} size="sm" />}
          dataTestId="story-nowrap-squeezed"
        >
          Trocar de faixa do rodízio
        </Button>
      </Box>
      <Box direction="row" width={88}>
        <Button
          variant="outline"
          size="sm"
          noWrap={oneLine}
          icon={<Icon glyph={ReceiptLongOutlinedIcon} size="sm" />}
          dataTestId="story-nowrap-word"
        >
          Entregar
        </Button>
      </Box>
      <Box direction="row" width={120}>
        <Button variant="outline" size="sm" dataTestId="story-nowrap-plain">
          Trocar de faixa do rodízio
        </Button>
      </Box>
    </Box>
  ),
};

/**
 * `labelSize`, `paddingX` and `px(N)` (FUT-7261). A 13px label with 8px sides
 * over exactly 40px, beside the size's own; a "⋮" in an exact 40px square; an
 * icon at 40px; and the same floor as a plain number, which follows the text
 * size where `px(40)` does not.
 */
export const LabelPaddingAndPx: Story = {
  render: () => (
    <Box gap={3} dataTestId="story-label-px">
      <Box direction="row" gap={1} align="center" wrap>
        <Button variant="text" size="sm" labelSize={13} paddingX="px(8)" minTapHeight="px(40)" dataTestId="story-label-13">
          Remover
        </Button>
        <Button variant="text" size="sm" dataTestId="story-label-plain">
          Remover
        </Button>
      </Box>
      <Box direction="row" gap={1} align="center" wrap>
        <Button variant="text" size="sm" tapSize="px(40)" aria-label="Mais ações" dataTestId="story-px-tap">
          ⋮
        </Button>
        <Button
          variant="text"
          size="sm"
          icon={<Icon glyph={ReceiptLongOutlinedIcon} size="sm" />}
          paddingX="px(8)"
          minTapHeight="px(40)"
          aria-label="Ver o pedido"
          dataTestId="story-px-icon"
        />
      </Box>
      <Box direction="row" gap={1} align="center" wrap>
        <Button variant="outline" minTapHeight="px(48)" paddingX={32} dataTestId="story-px-floor">
          Abrir
        </Button>
        <Button variant="outline" minTapHeight={48} paddingX={32} dataTestId="story-plain-floor">
          Abrir
        </Button>
      </Box>
    </Box>
  ),
};

/**
 * `paddingY`: room above and below the label. Under the size's height floor a
 * one-line label looks the same with and without it; a label on two lines, or
 * a text at 200%, keeps the room instead of touching the edge.
 */
export const PaddingY: Story = {
  render: () => (
    <Box gap={1} align="start" width={180} maxWidth="100%" dataTestId="story-padding-y">
      <Button variant="outline" size="sm" wrapLabel dataTestId="story-py-none">Enviar o documento assinado</Button>
      <Button variant="outline" size="sm" wrapLabel paddingY="px(6)" dataTestId="story-py-px">Enviar o documento assinado</Button>
      <Button variant="outline" size="sm" wrapLabel paddingY={6} dataTestId="story-py-design">Enviar o documento assinado</Button>
      <Button variant="outline" size="sm" wrapLabel paddingY="px(6)" dataTestId="story-py-one-line">Enviar</Button>
    </Box>
  ),
};

/** `equalPart`: seven days in one phone's row, each the width of its track; under it, the same row without the prop, whose buttons run over each other. */
export const EqualPart: Story = {
  render: () => (
    <Box gap={2} width={320} maxWidth="100%" dataTestId="story-equal-part">
      {[true, false].map((equalPart) => (
        <Box key={String(equalPart)} columns={7} gap={0.25}>
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => (
            <Button key={day} variant="outline" size="sm" labelSize={13} equalPart={equalPart}>{day}</Button>
          ))}
        </Box>
      ))}
    </Box>
  ),
};

/**
 * `flex={1}`: the button takes the room its neighbour leaves in the row, and
 * the neighbour keeps its whole label; under it, the same row without it.
 */
export const FlexInARow: Story = {
  render: () => (
    <Box direction="column" gap={2} width={320}>
      <Box direction="row" gap={1} dataTestId="flex-row">
        <Button variant="outline" dataTestId="flex-neighbour">
          Fechar
        </Button>
        <Button flex={1} dataTestId="flex-grows">
          Imprimir
        </Button>
      </Box>
      <Box direction="row" gap={1}>
        <Button variant="outline" dataTestId="flex-neighbour-plain">
          Fechar
        </Button>
        <Button dataTestId="flex-plain">Imprimir</Button>
      </Box>
    </Box>
  ),
};

/** One card, offered a width: its container is the one the button's `below` names. */
function MesaCard({ width }: { width: number }) {
  return (
    <Box container="mesa-card" width={width} p={1} bordered radius="md" bg="paper" dataTestId={`below-card-${width}`}>
      <Button
        size="sm"
        fullWidth
        icon={<Icon glyph={ReceiptLongOutlinedIcon} size="sm" />}
        below={{ width: 148, container: 'mesa-card', dense: true, iconSize: 'xs', labelSize: 12 }}
        dataTestId={`below-button-${width}`}
      >
        Fechar conta
      </Button>
    </Box>
  );
}

/**
 * `below` (FUT-9156): what the button changes while the container it names is
 * narrower than a width. The 180px card draws the `sm` button as it is (12px
 * inline padding, a 14px label, a 20px icon); the 136px card, under the 148px
 * line, draws it dense (8px), with a 12px label and a 16px icon. The height is
 * the size's on both. 12px is the floor the consumer's narrow card already
 * ships: `labelSize` is not for going under it. Native: `iconSize` is a no-op,
 * so the icon stays 20px there, and the card is 136px to leave the dense
 * button room for this label whole beside it (132px cut it by under 1px).
 */
export const BelowContainer: Story = {
  render: () => (
    <Box direction="row" gap={2} align="start" dataTestId="story-below">
      <MesaCard width={180} />
      <MesaCard width={136} />
    </Box>
  ),
};

/**
 * `ground` (FUT-7256): the soft ground the button is drawn on. A button reads
 * its inks against the paper; on a soft signal ground the same ink falls under
 * 4.5:1 (an outline `primary` label on soft success, a `warning` edge). The
 * left column is the button as it is, the right one names its ground: the
 * label and the outline's edge are held at rest and under the pointer, and the
 * focus ring's halo is the ground. A solid button paints its own ground and
 * ignores the prop.
 */
export const OnSoftGround: Story = {
  render: () => (
    <Box gap={2} dataTestId="story-ground">
      {(['soft-success', 'soft-warning', 'soft-danger', 'soft-info'] as const).map((ground) => (
        <Box key={ground} direction="row" gap={2}>
          {([undefined, ground] as const).map((held) => (
            <Box key={held ?? 'paper'} direction="row" gap={1} p={2} bg={ground} radius="md" align="center" wrap dataTestId={`${ground}-${held ? 'held' : 'plain'}`}>
              <Button variant="outline" ground={held && softGround(held)}>
                Atendido
              </Button>
              <Button variant="outline" color="warning" ground={held && softGround(held)}>
                Conta
              </Button>
              <Button variant="text" ground={held && softGround(held)}>
                Detalhes
              </Button>
              <Button variant="ghost" color="neutral" ground={held && softGround(held)}>
                Mais
              </Button>
              <Button variant="solid" color="success" ground={held && softGround(held)}>
                Estou indo
              </Button>
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  ),
};
