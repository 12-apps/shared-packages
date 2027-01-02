import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Stack from '@mui/material/Stack/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Text } from './Text';
import { TEXT_ALIGN_VALUES } from './Text.base';
import { Box as LayoutBox } from '../../layout/Box/Box';
import { RowButton } from '../../layout/RowButton/RowButton';
import { COLOR_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Text> = {
  title: 'Typography/Text',
  component: Text,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A versatile text component with multiple variants, sizes, and styling options for consistent typography across your application.',
      },
    },
  },
  tags: ['autodocs', 'component:Text'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['body', 'heading', 'caption', 'overline', 'figure', 'code'],
      description: 'Text variant',
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
      description: 'Text color',
    },
    weight: {
      control: { type: 'select' },
      options: ['light', 'normal', 'medium', 'semibold', 'bold'],
      description: 'Font weight',
    },
    family: {
      control: { type: 'select' },
      options: [undefined, 'mono'],
      description: 'Monospace font on any variant',
    },
    italic: {
      control: 'boolean',
      description: 'Italic text',
    },
    underline: {
      control: 'boolean',
      description: 'Underline text',
    },
    strikethrough: {
      control: 'boolean',
      description: 'Strikethrough text',
    },
    balance: {
      control: 'boolean',
      description: 'Even out the lines of a wrapping text (web only)',
    },
    align: {
      control: { type: 'select' },
      options: TEXT_ALIGN_VALUES,
      description: 'Where each line sits across the box (start, center, end)',
    },
  },
};

const PAYLOAD = JSON.stringify({ event: 'order.paid', id: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0', items: [1, 2] }, null, 2);

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: 'This is a default text component with standard styling.',
    variant: 'body',
  },
};

export const AllVariants: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text as="p" variant="body" size="md">
        Body 1 - Main body text for primary content
      </Text>
      <Text as="p" variant="body" size="sm">
        Body 2 - Secondary body text for supporting content
      </Text>
      <Text as="p" variant="heading" size="md">
        Subtitle 1 - Prominent supporting text
      </Text>
      <Text as="p" variant="heading" size="sm">
        Subtitle 2 - Less prominent supporting text
      </Text>
      <Text variant="caption">Caption - Small descriptive text</Text>
      <Text variant="overline">Overline - A section title over its fields</Text>
      <Text variant="figure">12</Text>
    </Stack>
  ),
};

export const ColorVariations: Story = {
  render: () => (
    <Stack spacing={2}>
      {/*
        Nine lines naming nine colours, of which four did not exist. `error`,
        `textPrimary`, `textSecondary` and `textDisabled` all missed the old
        colour map and hit its `|| text.primary` fallback — so "Error color
        text" rendered in plain body text, and the story that documents the
        colours was the thing least able to show they were broken.

        Driven off COLOR_VALUES now, so it lists what the component accepts and
        nothing else, and gains any colour the vocabulary gains.
      */}
      {COLOR_VALUES.map((color) => (
        <Text key={color} color={color}>
          {color.charAt(0).toUpperCase() + color.slice(1)} color text
        </Text>
      ))}
    </Stack>
  ),
};

export const FontWeights: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text weight="light">Light weight text (300)</Text>
      <Text weight="normal">Regular weight text (400)</Text>
      <Text weight="medium">Medium weight text (500)</Text>
      <Text weight="semibold">Semibold weight text (600)</Text>
      <Text weight="bold">Bold weight text (700)</Text>
    </Stack>
  ),
};

export const TextAlignment: Story = {
  render: () => (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Text as="p" style={{ textAlign: 'left' }}>
          Left aligned text content
        </Text>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Text as="p" style={{ textAlign: 'center' }}>
          Center aligned text content
        </Text>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Text as="p" style={{ textAlign: 'right' }}>
          Right aligned text content
        </Text>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Text as="p" style={{ textAlign: 'justify' }}>
          Justified text content that spans multiple lines to demonstrate the justify alignment.
          This text will be evenly distributed across the full width of the container, creating
          uniform edges on both the left and right sides.
        </Text>
      </Paper>
    </Stack>
  ),
};

/**
 * `align`, the prop both renderers read (FUT-6094). A 240px column so the
 * line wraps: every wrapped line sits on the start side, the centre or the end.
 */
export const Align: Story = {
  render: () => (
    <LayoutBox direction="column" gap={2} width={240}>
      {TEXT_ALIGN_VALUES.map((align) => (
        <Text key={align} align={align} dataTestId={`align-${align}`}>
          Aproxime o cartão do leitor e coloque o prato na balança para pesar
        </Text>
      ))}
    </LayoutBox>
  ),
};

/** `balance`: in a narrow column the question keeps no lone word on its last line (the web; native changes nothing). */
export const Balance: Story = {
  render: () => (
    <div style={{ width: 240 }}>
      <Text as="p">Desconectar a impressora do balcão número 1?</Text>
      <Text as="p" balance dataTestId="balanced">
        Desconectar a impressora do balcão número 1?
      </Text>
    </div>
  ),
};

/** `transition="none"`: press the row, and the first line changes colour at once where the second fades over 0.2s. */
function TransitionRow() {
  const [on, setOn] = React.useState(false);
  return (
    <RowButton onClick={() => setOn(!on)} direction="column" gap={1} p={2} radius="md" bordered>
      <Text transition="none" color={on ? 'danger' : 'success'} dataTestId="transition-none">Muda na hora</Text>
      <Text color={on ? 'danger' : 'success'} dataTestId="transition-unset">Muda em 0,2 s</Text>
    </RowButton>
  );
}

export const Transition: Story = { render: () => <TransitionRow /> };

/**
 * A caption fades its ink by default; `fade={false}` keeps a secondary caption
 * at its full ink (AA on a card, FUT-6688) with the caption's size and tracking.
 */
export const CaptionFade: Story = {
  render: () => (
    <LayoutBox direction="column" gap={1} width={320}>
      <Text variant="caption" color="secondary" dataTestId="caption-faded">
        Faded caption (default)
      </Text>
      <Text variant="caption" color="secondary" fade={false} dataTestId="caption-full">
        Caption at full ink (fade=false)
      </Text>
    </LayoutBox>
  ),
};

export const TextDecorations: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text italic>Italic text for emphasis</Text>
      <Text underline>Underlined text for links or emphasis</Text>
      <Text strikethrough>Strikethrough text for deleted content</Text>
      <Text italic underline>
        Combined italic and underline
      </Text>
      <Text weight="bold" underline>
        Bold and underlined text
      </Text>
    </Stack>
  ),
};

export const TextTransformations: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text as="p" style={{ textTransform: 'uppercase' }}>
        This text will be uppercase
      </Text>
      <Text as="p" style={{ textTransform: 'lowercase' }}>
        THIS TEXT WILL BE LOWERCASE
      </Text>
      <Text as="p" style={{ textTransform: 'capitalize' }}>
        this text will be capitalized
      </Text>
      <Text as="p" style={{ textTransform: 'none' }}>
        This Text Will Not Be Transformed
      </Text>
    </Stack>
  ),
};

export const TruncatedText: Story = {
  render: () => (
    <Stack spacing={2}>
      <Box sx={{ width: 300 }}>
        <Text as="p" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          This is a very long text that will be truncated with an ellipsis when it exceeds the
          container width
        </Text>
      </Box>
      <Box sx={{ width: 300 }}>
        <Text
          as="p"
          style={{
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          This is a multi-line text that will be truncated after two lines. Lorem ipsum dolor sit
          amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore
          magna aliqua.
        </Text>
      </Box>
    </Stack>
  ),
};

export const RealWorldExamples: Story = {
  render: () => (
    <Stack spacing={4}>
      <Paper sx={{ p: 3 }}>
        <Text as="p" variant="overline" color="primary">
          New Feature
        </Text>
        <Text as="p" variant="heading" weight="bold" style={{ marginBottom: '0.35em' }}>
          Introducing Advanced Analytics
        </Text>
        <Text as="p" variant="body" size="sm" color="secondary">
          Get deeper insights into your data with our new analytics dashboard. Track metrics,
          visualize trends, and make data-driven decisions.
        </Text>
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Text as="p" variant="caption" color="secondary">
          Posted 2 hours ago
        </Text>
        <Text as="p" variant="body" style={{ marginBottom: '0.35em' }}>
          Our team has been working hard to bring you the best experience possible.
        </Text>
        <Text as="p" variant="caption" italic color="secondary">
          By John Doe, Product Manager
        </Text>
      </Paper>

      <Paper sx={{ p: 3, bgcolor: 'error.light' }}>
        <Text as="p" variant="heading" size="sm" color="danger" weight="bold">
          ⚠️ Important Notice
        </Text>
        <Text as="p" variant="body" size="sm">
          System maintenance scheduled for tonight at 10 PM EST.
        </Text>
      </Paper>
    </Stack>
  ),
};

// `Text`'s own props (`style`, via plain `HTMLAttributes`) take ONE value, not
// a breakpoint map — so each responsive story below reads the theme itself,
// through `useMediaQuery`, and hands the component a single value already
// resolved for the current viewport.
const useTextBreakpoints = () => {
  const theme = useTheme();
  return {
    isSm: useMediaQuery(theme.breakpoints.up('sm')),
    isMd: useMediaQuery(theme.breakpoints.up('md')),
    isLg: useMediaQuery(theme.breakpoints.up('lg')),
  };
};

const ResponsiveTextComponent = () => {
  const { isSm, isMd, isLg } = useTextBreakpoints();
  const fontSize = isLg ? '1.25rem' : isMd ? '1.125rem' : isSm ? '1rem' : '0.875rem';

  return (
    <Stack spacing={2}>
      <Text as="p" style={{ fontSize, fontWeight: isMd ? 500 : 400 }}>
        This text adapts its size based on screen breakpoints
      </Text>
      {isSm && <Text as="p">This text is hidden on mobile devices</Text>}
      <Text as="p" style={{ textAlign: isMd ? 'left' : 'center' }}>
        This text is centered on mobile, left-aligned on desktop
      </Text>
    </Stack>
  );
};

export const ResponsiveText: Story = {
  render: () => <ResponsiveTextComponent />,
};

// Required exports for validation
export const AllSizes: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text as="p" style={{ fontSize: '0.75rem' }}>Extra Small (12px)</Text>
      <Text as="p" style={{ fontSize: '0.875rem' }}>Small (14px)</Text>
      <Text as="p" style={{ fontSize: '1rem' }}>Medium (16px)</Text>
      <Text as="p" style={{ fontSize: '1.125rem' }}>Large (18px)</Text>
      <Text as="p" style={{ fontSize: '1.25rem' }}>Extra Large (20px)</Text>
      <Text as="p" style={{ fontSize: '1.5rem' }}>XXL (24px)</Text>
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack spacing={2}>
      <Text>Default state</Text>
      <Text color="primary">Primary state</Text>
      <Text color="secondary">Secondary state</Text>
      <Text color="danger">Error state</Text>
      <Text color="warning">Warning state</Text>
      <Text color="success">Success state</Text>
      <Text italic>Italic state</Text>
      <Text underline>Underline state</Text>
      <Text strikethrough>Strikethrough state</Text>
    </Stack>
  ),
};

// `Text` forwards `style` (plain `HTMLAttributes`) but has no `sx`, so it
// cannot take a `&:hover`/`&:focus`/`&:active` pseudo-selector object. Each
// state below is real hover/focus/press state, tracked with `useState` and
// the matching DOM handlers, resolved to a plain `style` object.
const HoverFocusText = () => {
  const theme = useTheme();
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);

  return (
    <Text
      as="p"
      style={{
        cursor: 'pointer',
        color: hovered || focused ? theme.palette.primary.main : undefined,
        outline: focused ? `2px solid ${theme.palette.primary.main}` : 'none',
      }}
      tabIndex={0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      Hoverable and focusable text
    </Text>
  );
};

const HoverScaleText = () => {
  const theme = useTheme();
  const [hovered, setHovered] = React.useState(false);

  return (
    <Text
      as="p"
      style={{
        cursor: 'pointer',
        transition: 'all 0.2s',
        transform: hovered ? 'scale(1.05)' : undefined,
        color: hovered ? theme.palette.secondary.main : undefined,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      Text with hover effects
    </Text>
  );
};

const ActivePressText = () => {
  const theme = useTheme();
  const [active, setActive] = React.useState(false);

  return (
    <Text
      as="p"
      style={{ cursor: 'pointer', color: active ? theme.palette.success.main : undefined }}
      onMouseDown={() => setActive(true)}
      onMouseUp={() => setActive(false)}
      onMouseLeave={() => setActive(false)}
    >
      Text with active state
    </Text>
  );
};

export const InteractiveStates: Story = {
  render: () => (
    <Stack spacing={2}>
      <HoverFocusText />
      <HoverScaleText />
      <ActivePressText />
    </Stack>
  ),
};

const ResponsiveComponent = () => {
  const { isSm, isMd } = useTextBreakpoints();
  const fontSize = isMd ? '1.125rem' : isSm ? '1rem' : '0.875rem';

  return (
    <Stack spacing={2}>
      <Text
        as="p"
        style={{ fontSize, fontWeight: isMd ? 500 : 400, textAlign: isMd ? 'left' : 'center' }}
      >
        Responsive text sizing and alignment
      </Text>
      {!isMd && <Text as="p">Mobile-only text</Text>}
      {isMd && <Text as="p">Desktop-only text</Text>}
    </Stack>
  );
};

export const Responsive: Story = {
  globals: { viewport: { value: 'xxs', isRotated: false } },
  render: () => <ResponsiveComponent />,
};

/** An install code (FUT-6991): one line, even digits, spread letters, on both renderers. */
export const CodeDigits: Story = {
  render: () => (
    <LayoutBox gap={1}>
      <Text variant="heading" size="xl" weight="bold" noWrap tabularNums tracking={0.08}>
        483 920
      </Text>
      <Text variant="caption" tabularNums tracking={0.06} noWrap>
        Código válido por 09:59
      </Text>
    </LayoutBox>
  ),
};

/** `family="mono"`: a monospace font on any variant, without the `code` variant's ground, border and padding. */
export const MonoFamily: Story = {
  render: () => (
    <LayoutBox gap={1}>
      <Text variant="figure" family="mono" tracking={0.12}>7K4P9Q</Text>
      <Text family="mono">7K4P9Q</Text>
      <Text variant="caption" family="mono">7K4P9Q</Text>
      <Text variant="code">7K4P9Q</Text>
    </LayoutBox>
  ),
};

/** A size in px past the scale's 20px top, for a screen read from afar, with its line height and the heavy weights. */
export const DisplaySizes: Story = {
  render: () => (
    <LayoutBox gap={1}>
      <Text size={88} weight="black" lineHeight={1.05} tabularNums dataTestId="display-88">88</Text>
      <Text size={60} weight="black">60 black</Text>
      <Text size={42} weight="extrabold" lineHeight={1.05}>42 extrabold</Text>
      <Text size={26} weight="bold" lineHeight={1.25}>26 bold, line height 1.25</Text>
      <Text size={13.5} weight="semibold" color="secondary">13.5 semibold secondary</Text>
    </LayoutBox>
  ),
};

/** One line, cut with an ellipsis where its box ends. */
export const Truncate: Story = {
  render: () => (
    <LayoutBox width={240} bordered p={1}>
      <Text truncate dataTestId="truncate">Uma frase longa demais para caber inteira nesta caixa estreita</Text>
    </LayoutBox>
  ),
};

/** One line, whole: its own size where it fits, smaller where it does not. */
export const FitLine: Story = {
  render: () => (
    <LayoutBox width={324} bordered p={1}>
      <Text variant="figure" size={44} tabularNums fitLine>R$ 45,00</Text>
      <Text variant="figure" size={44} tabularNums fitLine>R$ 999.999.999,99</Text>
    </LayoutBox>
  ),
};

/** `lines`: at most that many lines, the last cut with an ellipsis. */
export const Lines: Story = {
  render: () => (
    <LayoutBox direction="row" gap={2}>
      {[1, 2, 3].map((lines) => (
        <LayoutBox key={lines} width={200} bordered p={1}>
          <Text lines={lines} dataTestId={`lines-${lines}`}>
            Pizza grande meia calabresa meia quatro queijos, com borda recheada de catupiry e sem cebola
          </Text>
        </LayoutBox>
      ))}
    </LayoutBox>
  ),
};

/** `ink="inverse"`: text in the page's surface colour, on a `Box` with `bg="inverse"`. */
export const InverseInk: Story = {
  render: () => (
    <LayoutBox bg="inverse" radius="md" p={2} gap={0.5}>
      <Text size={20} weight="black" ink="inverse" dataTestId="inverse-title">Agora</Text>
      <Text ink="inverse" color="danger">Qualquer cor vira a da superfície</Text>
    </LayoutBox>
  ),
};

/** `ink="onFill"`: a role's `contrastText`, on a `Box` filled with that role (`bg="primary"`): dark on a light brand colour, white on a deep one. */
export const OnFillInk: Story = {
  render: () => (
    <LayoutBox direction="row" gap={1}>
      {(['primary', 'success', 'warning', 'info', 'danger'] as const).map((role) => (
        <LayoutBox key={role} bg={role} radius="md" p={2} gap={0.5}>
          <Text size={20} weight="black" color={role} ink="onFill" dataTestId={`on-fill-${role}`}>12</Text>
          <Text color={role} ink="onFill">cartão</Text>
        </LayoutBox>
      ))}
    </LayoutBox>
  ),
};

/** `ink="disabled"`: the words of a control that is off, next to the same words while it is on. */
export const DisabledInk: Story = {
  render: () => (
    <LayoutBox direction="row" gap={2}>
      <Text dataTestId="ink-on">Hourly</Text>
      <Text ink="disabled" dataTestId="ink-off">Hourly</Text>
    </LayoutBox>
  ),
};

/** `ink="light"` / `"dark"` / `"deep"`: a role's fixed step, the same in both modes (next to `main` and `onTint`, which follows the mode). */
export const InkSteps: Story = {
  render: () => (
    <LayoutBox gap={0.5}>
      {(['main', 'onTint', 'light', 'deep', 'dark'] as const).map((ink) => (
        <LayoutBox key={ink} direction="row" gap={2}>
          <Text color="warning" ink={ink} weight="bold" dataTestId={`warning-${ink}`}>warning · {ink}</Text>
          <Text color="info" ink={ink} weight="bold">info · {ink}</Text>
          <Text color="danger" ink={ink} weight="bold">danger · {ink}</Text>
        </LayoutBox>
      ))}
    </LayoutBox>
  ),
};

/** The inks with no contrast rule: `darkAsTyped` next to `dark`, which the rule may move; `onFillAsTyped` on the role's fill; `onWhite` and `deepOnWhite` on a white that stays by night. Only for a colour a screen already draws. */
export const InkAsTyped: Story = {
  render: () => (
    <LayoutBox gap={0.5}>
      <Text color="warning" ink="dark" size={20} weight="bold">warning · dark</Text>
      <Text color="warning" ink="darkAsTyped" size={20} weight="bold">warning · darkAsTyped</Text>
      <LayoutBox bg="warning" px={1}><Text color="warning" ink="onFillAsTyped" size={20} weight="bold">warning · onFillAsTyped</Text></LayoutBox>
      <LayoutBox bg="white" px={1}><Text color="warning" ink="onWhite" size={20} weight="bold">warning · onWhite</Text></LayoutBox>
      <LayoutBox bg="white" px={1}><Text color="warning" ink="deepOnWhite" size={20} weight="bold">warning · deepOnWhite</Text></LayoutBox>
    </LayoutBox>
  ),
};

/** `preserveLines`: a payload with its own lines and indentation; the long line still wraps inside its box. */
export const PreserveLines: Story = {
  render: () => (
    <LayoutBox width={280} p={2} bordered radius="md">
      <Text family="mono" size="sm" preserveLines wrapAnywhere>{PAYLOAD}</Text>
    </LayoutBox>
  ),
};

/** One card, offered a width: its container is the one the text's `below` names. */
function MesaCard({ width }: { width: number }) {
  return (
    <LayoutBox container="mesa-card" width={width} p={1} bordered radius="md" bg="paper" dataTestId={`below-card-${width}`}>
      <Text size={14} weight="bold" below={{ width: 148, container: 'mesa-card', size: 12 }} dataTestId={`below-text-${width}`}>
        Fechar conta
      </Text>
    </LayoutBox>
  );
}

/**
 * `below` (FUT-9156): the size the text takes while the container it names is
 * narrower than a width. The 180px card draws 14px; the 132px card, under the
 * 148px line, draws 12px at that size's own line height. 12px is the floor the
 * consumer's narrow card already ships: `below` is not for going under it.
 */
export const BelowContainer: Story = {
  render: () => (
    <LayoutBox direction="row" gap={2} align="start" dataTestId="story-below">
      <MesaCard width={180} />
      <MesaCard width={132} />
    </LayoutBox>
  ),
};

/** `size="px(12)"`: that very px at any type scale, for the words of a mark drawn in px; the box may say it for them. */
export const PxSize: Story = {
  render: () => (
    <LayoutBox direction="row" gap={2} align="center" text={{ size: 'px(12)' }} dataTestId="story-px-size">
      <Text weight="bold">+3</Text>
      <Text size="px(20)" weight="bold">3 h</Text>
    </LayoutBox>
  ),
};
