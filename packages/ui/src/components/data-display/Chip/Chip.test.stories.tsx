import Star from '@mui/icons-material/Star';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, Mock, userEvent, waitFor, within } from 'storybook/test';

import { Chip } from './Chip';
import { WrapLabel as WrapLabelStory } from './Chip.stories';

const meta: Meta<typeof Chip> = {
  title: 'Indicators/Chip/Tests',
  component: Chip,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Chip'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const BasicInteraction: Story = {
  args: {
    label: 'Click me',
    onClick: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByRole('button');

    // Test initial render
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveTextContent('Click me');

    // Test click interaction
    await userEvent.click(chip);
    expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};

export const KeyboardNavigation: Story = {
  args: {
    label: 'Keyboard Chip',
    selectable: true,
    onClick: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByRole('option');

    // Tab to the chip rather than calling .focus() directly: the keyboard is how
    // a user reaches it, and the direct call asserts nothing about the component.
    await userEvent.tab();
    await waitFor(() => expect(chip).toHaveFocus());

    // Test Enter key
    await userEvent.keyboard('{Enter}');
    expect(args.onClick).toHaveBeenCalled();

    // Clear the mock
    (args.onClick as Mock).mockClear();

    // Test Space key
    await userEvent.keyboard(' ');
    expect(args.onClick).toHaveBeenCalled();
  },
};

export const FocusManagement: Story = {
  args: {
    label: 'Focus Test',
    onClick: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByRole('button');

    // Tab rather than .focus(): the chip is the only focusable node here, so this
    // proves it is keyboard-reachable — a real property of the component, unlike
    // asserting that a direct .focus() call took effect.
    await userEvent.tab();
    await waitFor(() => expect(chip).toHaveFocus());
  },
};

/**
 * A clickable outlined neutral chip, reached by Tab, draws the two-tone focus
 * ring: a solid ink outline on a page-surface halo (FUT-9291). MUI alone marked
 * focus with a ground change, 1.32:1 light and 1.44:1 dark.
 */
export const FocusRing: Story = {
  // `:focus-visible` and computed outlines are web-only.
  tags: ['native-skip'],
  args: {
    label: 'Compare plans',
    size: 'sm',
    variant: 'outlined',
    color: 'neutral',
    onClick: fn(),
  },
  play: async ({ canvasElement }) => {
    const chip = within(canvasElement).getByRole('button');
    await userEvent.tab();
    await waitFor(() => expect(chip).toHaveFocus());
    await waitFor(() => {
      const style = getComputedStyle(chip);
      expect(style.outlineStyle).toBe('solid');
      expect(style.outlineWidth).toBe('2px');
      expect(style.boxShadow).not.toBe('none');
    });
  },
};

export const ResponsiveDesign: Story = {
  render: () => (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px',
        maxWidth: '300px',
      }}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <Chip key={i} label={`Responsive ${i + 1}`} size="sm" onClick={() => {}} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chips = canvas.getAllByRole('button');

    // Test responsive wrapping
    expect(chips).toHaveLength(8);

    // Test chip visibility
    chips.forEach((chip) => {
      expect(chip).toBeVisible();
    });
  },
  globals: { viewport: { value: 'xxs', isRotated: false } },
};

export const ThemeVariations: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '8px', flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Chip label="Primary" color="primary" onClick={() => {}} />
        <Chip label="Secondary" color="secondary" onClick={() => {}} />
        <Chip label="Success" color="success" onClick={() => {}} />
        <Chip label="Error" color="danger" onClick={() => {}} />
        <Chip label="Warning" color="warning" onClick={() => {}} />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Chip label="Primary Outlined" color="primary" variant="outlined" onClick={() => {}} />
        <Chip label="Secondary Outlined" color="secondary" variant="outlined" onClick={() => {}} />
        <Chip label="Success Outlined" color="success" variant="outlined" onClick={() => {}} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chips = canvas.getAllByRole('button');

    // Test theme color application
    expect(chips).toHaveLength(8);

    // Test filled vs outlined variants
    const filledChips = chips.slice(0, 5);
    const outlinedChips = chips.slice(5, 8);

    filledChips.forEach((chip) => {
      expect(chip).toBeVisible();
    });

    outlinedChips.forEach((chip) => {
      expect(chip).toBeVisible();
    });
  },
};

export const VisualStates: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      <Chip label="Normal" onClick={() => {}} dataTestId="chip-normal" />
      <Chip label="Selected" selectable selected onClick={() => {}} dataTestId="chip-selected" />
      <Chip label="Disabled" disabled onClick={() => {}} dataTestId="chip-disabled" />
      <Chip
        label="With Avatar"
        avatarSrc="https://mui.com/static/images/avatar/1.jpg"
        onClick={() => {}}
        dataTestId="chip-avatar"
      />
      <Chip label="With Icon" icon={<Star />} onClick={() => {}} dataTestId="chip-icon" />
      <Chip label="Deletable" deletable onDelete={() => {}} onClick={() => {}} dataTestId="chip-deletable" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test different visual states using testIds
    const normalChip = canvas.getByTestId('chip-normal');
    expect(normalChip).toBeVisible();
    expect(normalChip).toHaveTextContent('Normal');

    const selectedChip = canvas.getByTestId('chip-selected');
    expect(selectedChip).toBeVisible();
    expect(selectedChip).toHaveAttribute('aria-selected', 'true');

    const disabledChip = canvas.getByTestId('chip-disabled');
    expect(disabledChip).toBeInTheDocument();
    expect(disabledChip).toHaveTextContent('Disabled');

    const avatarChip = canvas.getByTestId('chip-avatar');
    expect(avatarChip).toBeVisible();
    expect(avatarChip).toHaveTextContent('With Avatar');

    const iconChip = canvas.getByTestId('chip-icon');
    expect(iconChip).toBeVisible();
    expect(iconChip).toHaveTextContent('With Icon');

    const deletableChip = canvas.getByTestId('chip-deletable');
    expect(deletableChip).toBeVisible();
    expect(deletableChip).toHaveTextContent('Deletable');

    // Verify the delete icon exists within the deletable chip
    const deleteIcon = canvas.getByTestId('chip-deletable-delete');
    expect(deleteIcon).toBeInTheDocument();
  },
};

export const EdgeCases: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '8px', flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Chip label="" onClick={() => {}} dataTestId="chip-empty" /> {/* Empty label */}
        <Chip label="A" onClick={() => {}} dataTestId="chip-single" /> {/* Single character */}
        <Chip
          label="This is an extremely long label that should be truncated or handled gracefully by the component"
          onClick={() => {}}
          dataTestId="chip-long"
        />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Chip label="No handlers" onClick={() => {}} dataTestId="chip-no-handlers" /> {/* No click handlers */}
        <Chip
          label="Multiple states"
          selectable
          selected
          deletable
          onDelete={() => {}}
          onClick={() => {}}
          dataTestId="chip-multiple"
        />
        <Chip label="Special chars: !@#$%^&*()_+-=[]{}|;:,.<>?" onClick={() => {}} dataTestId="chip-special" />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test empty label handling using testId
    const emptyChip = canvas.getByTestId('chip-empty');
    expect(emptyChip).toBeInTheDocument();

    // Test single character
    const singleChip = canvas.getByTestId('chip-single');
    expect(singleChip).toBeVisible();
    expect(singleChip).toHaveTextContent('A');

    // Test long label
    const longChip = canvas.getByTestId('chip-long');
    expect(longChip).toBeVisible();
    expect(longChip).toHaveTextContent(/This is an extremely long label/);

    // Test special characters
    const specialChip = canvas.getByTestId('chip-special');
    expect(specialChip).toBeVisible();
    expect(specialChip).toHaveTextContent(/Special chars:/);

    // Test multiple states
    const multipleChip = canvas.getByTestId('chip-multiple');
    expect(multipleChip).toBeVisible();
    expect(multipleChip).toHaveTextContent('Multiple states');
    expect(multipleChip).toHaveAttribute('aria-selected', 'true');

    // Verify delete icon exists on the multiple states chip
    const deleteIcon = canvas.getByTestId('chip-multiple-delete');
    expect(deleteIcon).toBeInTheDocument();
  },
};

/** Channels of a computed `rgb()`/`rgba()` colour. */
const channelsOf = (colour: string): [number, number, number, number] => {
  const parts = (colour.match(/[\d.]+/gu) ?? []).map(Number);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
};
const compositeOver = (top: string, ground: [number, number, number]): [number, number, number] => {
  const [r, g, b, a] = channelsOf(top);
  return [r * a + ground[0] * (1 - a), g * a + ground[1] * (1 - a), b * a + ground[2] * (1 - a)];
};
const luminanceOf = ([r, g, b]: [number, number, number]): number => {
  const lin = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrastOf = (a: [number, number, number], b: [number, number, number]): number => {
  const [x, y] = [luminanceOf(a), luminanceOf(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const SOFT_COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;

/** FUT-4442: a soft chip's words are the status, so they clear AA on the dark page. */
export const SoftDarkContrast: Story = {
  // Reads MUI's DOM: the chip root's computed colour and ground, and the
  // `-delete` glyph. react-native-web lays the chip out as nested views, so the
  // native ink is pinned by `Chip.native.test.tsx` instead.
  tags: ['native-skip'],
  globals: { theme: 'dark' },
  render: () => (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      {SOFT_COLORS.map((color) => (
        <Chip
          key={color}
          label={`Soft ${color}`}
          variant="soft"
          color={color}
          deletable
          onDelete={() => {}}
          dataTestId={`soft-${color}`}
        />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = channelsOf(getComputedStyle(document.body).backgroundColor);
    const paper: [number, number, number] = [page[0], page[1], page[2]];
    for (const color of SOFT_COLORS) {
      const chip = canvas.getByTestId(`soft-${color}`);
      const style = getComputedStyle(chip);
      const ground = compositeOver(style.backgroundColor, paper);
      // The label (the chip's own colour) and, for an accent, the delete glyph:
      // a neutral soft chip keeps MUI's own glyph.
      const glyph = getComputedStyle(canvas.getByTestId(`soft-${color}-delete`));
      for (const ink of color === 'neutral' ? [style.color] : [style.color, glyph.color]) {
        const ratio = contrastOf(compositeOver(ink, ground), ground);
        await expect(ratio).toBeGreaterThanOrEqual(4.5);
      }
    }
  },
};

/** `weight="bold"` sets the label in 700 on both renderers and changes nothing about how the chip acts. */
export const BoldLabel: Story = {
  args: {
    label: 'Escolha a loja',
    weight: 'bold',
    onClick: fn(),
    dataTestId: 'bold',
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(window.getComputedStyle(canvas.getByTestId('bold-label')).fontWeight).toBe('700');
    await userEvent.click(canvas.getByRole('button'));
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};

/** jsdom has no layout: a long label really takes more lines inside its 200px, and one without the prop does not. */
export const WrapLabel: Story = {
  ...WrapLabelStory,
  play: async ({ canvasElement }) => {
    const size = (id: string) => within(canvasElement).getByTestId(id).getBoundingClientRect();
    for (const id of ['wrap-small', 'wrap-medium', 'wrap-word', 'wrap-word-parts', 'wrap-inline']) {
      // Over the medium pill's one line.
      await expect(size(id).height).toBeGreaterThan(32);
      await expect(size(id).width).toBeLessThanOrEqual(200);
      const words = document.createRange();
      words.selectNodeContents(within(canvasElement).getByTestId(`${id}-label`));
      await expect(words.getBoundingClientRect().left).toBeGreaterThanOrEqual(size(id).left);
      await expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(size(id).right);
    }
    await expect(size('wrap-short').height).toBe(24);
    await expect(size('wrap-off').height).toBe(24);
  },
};
