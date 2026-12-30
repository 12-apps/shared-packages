import Delete from '@mui/icons-material/Delete';
import Save from '@mui/icons-material/Save';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn,userEvent, waitFor, within } from 'storybook/test';
import * as React from 'react';

import { oneLine } from '../../../button-extras';
import { must } from '../../../test-utils/must';

import { Button } from './Button';
import { Box } from '../../layout/Box/Box';
import { Input } from '../Input/Input';

/**
 * Unavailable while loading, on both platforms: the web Button is aria-disabled
 * and keeps focus (FUT-5466), the native one (react-native-web) is still
 * disabled. The web-only contract is pinned by `LoadingKeepsFocus`.
 */
async function expectUnavailable(element: HTMLElement) {
  const unavailable = element.getAttribute('aria-disabled') === 'true' || (element as HTMLButtonElement).disabled === true;
  await expect(unavailable).toBe(true);
}

const meta: Meta<typeof Button> = {
  title: 'Form/Button/Tests',
  component: Button,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Button'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// ============================================================================
// INTERACTION TESTS
// ============================================================================

export const BasicInteraction: Story = {
  name: '🧪 Basic Interaction Test',
  args: {
    children: 'Click Me',
    onClick: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onMouseEnter: fn(),
    onMouseLeave: fn(),
    dataTestId: 'basic-button',
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Initial render verification', async () => {
      const button = canvas.getByTestId('basic-button');
      await expect(button).toBeInTheDocument();
      await expect(button).toHaveTextContent('Click Me');
    });

    await step('Click interaction', async () => {
      const button = canvas.getByTestId('basic-button');
      await userEvent.click(button);
      await expect(args.onClick).toHaveBeenCalledTimes(1);
    });

    await step('Hover interaction', async () => {
      const button = canvas.getByTestId('basic-button');
      await userEvent.hover(button);
      // Verify hover effects are applied (transform/shadow)
      const computedStyle = window.getComputedStyle(button);
      await expect(computedStyle.transform).toBeTruthy();
    });
  },
};

export const VariantSwitching: Story = {
  name: '🔄 Variant Switching Test',
  args: {
    children: 'Dynamic Button',
    dataTestId: 'variant-button',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId('variant-button');

    await step('Verify solid variant (default)', async () => {
      await expect(button).toBeInTheDocument();
      // Check for solid button characteristics
      const computedStyle = window.getComputedStyle(button);
      await expect(computedStyle.backgroundColor).toBeTruthy();
    });
  },
};

export const LoadingStateTest: Story = {
  name: '⏳ Loading State Test',
  args: {
    children: 'Loading Button',
    loading: true,
    dataTestId: 'loading-button',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify loading state', async () => {
      const button = canvas.getByTestId('loading-button');
      await expectUnavailable(button);

      // Check for loading spinner
      const spinner = canvas.getByRole('progressbar');
      await expect(spinner).toBeInTheDocument();
    });

    await step('Verify the spinner covers the label without taking its name', async () => {
      const button = canvas.getByTestId('loading-button');
      // FUT-3646: the label stays in the accessibility tree, only transparent,
      // so the button keeps its name and its width while it loads.
      await expect(canvas.getByRole('button', { name: 'Loading Button' })).toBe(button);
      await expect(button).toHaveAttribute('aria-busy', 'true');
      // Unseen (opacity 0), yet still its name; the same test id on web and native.
      const label = canvas.getByTestId('loading-button-busy-label');
      await expect(label).toHaveTextContent('Loading Button');
      await expect(label).toHaveStyle({ opacity: '0' });
    });
  },
};

/** A button that goes loading on its own press and stays so, like a host's save. */
function PressThenLoad({ onPress }: { onPress: () => void }) {
  const [busy, setBusy] = React.useState(false);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onPress(); }}>
      <Button
        dataTestId="press-then-load"
        type="submit"
        disabled={busy}
        loading={busy}
        onClick={() => setBusy(true)}
      >
        Estender 1 h
      </Button>
    </form>
  );
}

/**
 * FUT-5466: pressing a button that goes loading kept nothing focused — the
 * native `disabled` moved keyboard focus to <body>. In Chromium, Tab to it,
 * press Enter: it goes busy and the focus stays on it, and a second Enter
 * neither submits nor clicks.
 */
export const LoadingKeepsFocus: Story = {
  name: '⏳ Loading keeps keyboard focus',
  // Web only: on a device the native Button is disabled while it loads; in a browser
  // its own tests hold the focus (Button.waits.native.test.tsx).
  tags: ['native-skip'],
  args: { onClick: fn() },
  render: (args) => <PressThenLoad onPress={() => args.onClick?.({} as React.MouseEvent<HTMLButtonElement>)} />,
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId('press-then-load');
    const submitted = must(args.onClick) as ReturnType<typeof fn>;

    await step('Tab to the button and press Enter', async () => {
      await userEvent.tab();
      await waitFor(() => expect(button).toHaveFocus());
      await userEvent.keyboard('{Enter}');
      await expect(submitted).toHaveBeenCalledTimes(1);
    });

    await step('It is busy, and the focus stayed on it', async () => {
      await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      await expect(button).not.toBeDisabled();
      await waitFor(() => expect(button).toHaveFocus());
      await expect(canvasElement.ownerDocument.activeElement).toBe(button);
    });

    await step('A second Enter, or Space, does nothing', async () => {
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      await expect(submitted).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(button).toHaveFocus());
    });
  },
};

/**
 * FUT-6374: a solid button reached with Tab draws the two-tone ring, and MUI's
 * focus pulsate, which washed its fill under the label to 3.26:1, is not there.
 */
export const SolidFocusRing: Story = {
  name: '💍 A focused solid button rings, with no pulsate',
  // Web only: the ring is `:focus-visible` CSS; the native Button draws no focus.
  tags: ['native-skip'],
  render: () => <Button dataTestId="solid">Pesar</Button>,
  play: async ({ canvasElement, step }) => {
    const button = within(canvasElement).getByTestId('solid');

    await step('Tab to the solid button', async () => {
      await userEvent.tab();
      await waitFor(() => expect(button).toHaveFocus());
    });

    await step('It draws the ring and no focus pulsate', async () => {
      await waitFor(() => expect(getComputedStyle(button).outlineStyle).toBe('solid'));
      await waitFor(() => expect(button.querySelector('.MuiTouchRipple-ripplePulsate')).toBeNull());
    });
  },
};

/** An unfilled button reached with Tab draws the same ring, and nothing washes the ground under its label. */
export const UnfilledFocusRing: Story = {
  name: '💍 Focused outline, text and ghost buttons ring, with no pulsate',
  // Web only: the ring is `:focus-visible` CSS; the native Button draws no focus.
  tags: ['native-skip'],
  render: () => (
    <Box direction="row" gap={2}>
      <Button variant="outline" dataTestId="outline">Pesar</Button>
      <Button variant="text" dataTestId="text">Cancelar</Button>
      <Button variant="ghost" dataTestId="ghost">Voltar</Button>
    </Box>
  ),
  play: async ({ canvasElement, step }) => {
    for (const variant of ['outline', 'text', 'ghost']) {
      const button = within(canvasElement).getByTestId(variant);

      await step(`Tab to the ${variant} button: the ring, and no focus pulsate`, async () => {
        await userEvent.tab();
        await waitFor(() => expect(button).toHaveFocus());
        await waitFor(() => expect(getComputedStyle(button).outlineStyle).toBe('solid'));
        await waitFor(() => expect(button.querySelector('.MuiTouchRipple-ripplePulsate')).toBeNull());
      });
    }
  },
};

/**
 * FUT-6094: a card reader types into the focused field; a press on a
 * `keepFocus` button must not take the focus from it. The click still fires,
 * and the keyboard still reaches the button. A button without the prop takes
 * the focus, as before.
 */
export const KeepFocusOnPress: Story = {
  name: '🎯 keepFocus leaves the focus in the field',
  // Web only: the native Button ignores `keepFocus` (NATIVE-NOTES.md), and
  // react-native-web's Pressable takes the focus on a mouse press.
  tags: ['native-skip'],
  args: { onClick: fn() },
  render: (args) => (
    <Box direction="column" gap={2} width={320}>
      <Input label="Cartão" dataTestId="reader" />
      <Box direction="row" gap={1}>
        <Button keepFocus dataTestId="weigh" onClick={args.onClick}>
          Pesar
        </Button>
        <Button variant="text" dataTestId="plain">
          Comum
        </Button>
      </Box>
    </Box>
  ),
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);
    const reader = canvas.getByTestId('reader');
    const weigh = canvas.getByTestId('weigh');
    const pressed = must(args.onClick) as ReturnType<typeof fn>;

    await step('The reader types into the focused field', async () => {
      await userEvent.click(reader);
      await userEvent.keyboard('12');
      await waitFor(() => expect(reader).toHaveFocus());
    });

    await step('A press on the keepFocus button clicks it and leaves the focus in the field', async () => {
      await userEvent.click(weigh);
      await expect(pressed).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(reader).toHaveFocus());
      await userEvent.keyboard('34');
      await expect(reader).toHaveValue('1234');
    });

    await step('Tab and Enter still reach it', async () => {
      await userEvent.tab();
      await waitFor(() => expect(weigh).toHaveFocus());
      await userEvent.keyboard('{Enter}');
      await expect(pressed).toHaveBeenCalledTimes(2);
    });

    await step('A button without the prop takes the focus', async () => {
      await userEvent.click(reader);
      await userEvent.click(canvas.getByTestId('plain'));
      await waitFor(() => expect(canvas.getByTestId('plain')).toHaveFocus());
    });
  },
};

/** The element that draws a label's text: the button itself on the web, its `Text` on native. */
function labelOf(button: HTMLElement, text: string): HTMLElement {
  return within(button).queryByText(text) ?? button;
}

/** The label's type, as the renderer draws it. */
function labelType(button: HTMLElement, text: string) {
  const style = window.getComputedStyle(labelOf(button, text));
  return {
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    fontWeight: style.fontWeight,
    fontSize: style.fontSize,
    color: style.color,
  };
}

const underlined = (button: HTMLElement, text: string): boolean =>
  window.getComputedStyle(labelOf(button, text)).textDecorationLine.includes('underline');

/**
 * FUT-6094: `underline` underlines the label and changes nothing else about
 * it — the same letter-spacing, line-height, weight, size and ink as the same
 * button without it, on both renderers. Disabled greys it like the plain
 * disabled button; busy keeps the spinner over a transparent label.
 */
export const UnderlineKeepsLabelType: Story = {
  name: '🔗 underline keeps the label type',
  render: () => (
    <Box direction="column" gap={2}>
      <Box direction="row" gap={2}>
        <Button variant="text" dataTestId="plain">
          Desfazer
        </Button>
        <Button variant="text" underline dataTestId="under">
          Desfazer
        </Button>
      </Box>
      <Box direction="row" gap={2}>
        <Button variant="text" disabled dataTestId="plain-off">
          Desfazer
        </Button>
        <Button variant="text" underline disabled dataTestId="under-off">
          Desfazer
        </Button>
      </Box>
      <Button variant="text" underline loading dataTestId="under-busy">
        Desfazer
      </Button>
    </Box>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const plain = canvas.getByTestId('plain');
    const under = canvas.getByTestId('under');

    await step('The underlined label keeps the plain label type', async () => {
      await expect(underlined(under, 'Desfazer')).toBe(true);
      await expect(underlined(plain, 'Desfazer')).toBe(false);
      await expect(labelType(under, 'Desfazer')).toEqual(labelType(plain, 'Desfazer'));
    });

    await step('Disabled greys the underlined label like the plain one', async () => {
      const off = canvas.getByTestId('under-off');
      await expect(underlined(off, 'Desfazer')).toBe(true);
      await expect(labelType(off, 'Desfazer')).toEqual(labelType(canvas.getByTestId('plain-off'), 'Desfazer'));
      await expect(labelType(off, 'Desfazer').color).not.toBe(labelType(under, 'Desfazer').color);
    });

    await step('Busy: the spinner stands over a transparent label', async () => {
      await expect(canvas.getByTestId('under-busy-loading')).toBeInTheDocument();
      const label = canvas.getByTestId('under-busy-busy-label');
      await expect(window.getComputedStyle(label).opacity).toBe('0');
      await expect(within(label).getByText('Desfazer')).toBeInTheDocument();
    });
  },
};

// ============================================================================
// ACCESSIBILITY TESTS
// ============================================================================

export const KeyboardNavigation: Story = {
  name: '⌨️ Keyboard Navigation Test',
  args: {
    children: 'Accessible Button',
    onClick: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onKeyDown: fn(),
    dataTestId: 'keyboard-button',
  },
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'button-name', enabled: true },
          { id: 'focusable-element', enabled: true },
        ],
      },
    },
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    // The story renders this single button, so one tab reaches it. Focus then
    // stays put across the activation steps — pressing Enter or Space on a
    // button does not move it — which is what makes this one keyboard journey
    // rather than three re-focused fragments.
    await step('Focus via Tab navigation', async () => {
      const button = canvas.getByTestId('keyboard-button');
      await userEvent.tab();
      await waitFor(() => expect(button).toHaveFocus());
    });

    await step('Enter key activation', async () => {
      const button = canvas.getByTestId('keyboard-button');
      await waitFor(() => expect(button).toHaveFocus());
      await userEvent.keyboard('{Enter}');
      await expect(args.onClick).toHaveBeenCalled();
    });

    await step('Space key activation', async () => {
      const button = canvas.getByTestId('keyboard-button');
      await waitFor(() => expect(button).toHaveFocus());
      await userEvent.keyboard(' ');
      await expect(args.onClick).toHaveBeenCalled();
    });
  },
};

export const ScreenReaderTest: Story = {
  name: '🔊 Screen Reader Test',
  args: {
    children: 'Screen Reader Button',
    'aria-label': 'Custom accessible label',
    'aria-describedby': 'button-description',
    dataTestId: 'sr-button',
  },
  render: (args) => (
    <>
      <Button {...args} />
      <div id="button-description" data-testid="description">
        This button performs an important action
      </div>
    </>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify ARIA labels', async () => {
      const button = canvas.getByTestId('sr-button');
      await expect(button).toHaveAttribute('aria-label', 'Custom accessible label');
    });

    await step('Verify ARIA descriptions', async () => {
      const button = canvas.getByTestId('sr-button');
      await expect(button).toHaveAttribute('aria-describedby', 'button-description');

      const description = canvas.getByTestId('description');
      await expect(description).toBeInTheDocument();
    });

    await step('Verify role attributes', async () => {
      const button = canvas.getByTestId('sr-button');
      await expect(button).toHaveAttribute('type', 'button');
    });
  },
};

export const DisabledAccessibility: Story = {
  name: '🚫 Disabled Accessibility Test',
  args: {
    children: 'Disabled Button',
    disabled: true,
    onClick: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onKeyDown: fn(),
    dataTestId: 'disabled-button',
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Verify disabled state', async () => {
      const button = canvas.getByTestId('disabled-button');
      await expect(button).toBeDisabled();
    });

    await step('Verify click is prevented', async () => {
      const button = canvas.getByTestId('disabled-button');
      // Disabled button has pointer-events: none, so we use pointer options to bypass
      try {
        await userEvent.click(button, { pointerEventsCheck: 0 });
      } catch {
        // Expected - disabled button should prevent interactions
      }
      // In any case, onClick should not have been called
      await expect(args.onClick).not.toHaveBeenCalled();
    });

    await step('Verify keyboard interaction is prevented', async () => {
      // A disabled button is not tabbable and cannot take focus, so keyboard
      // input never reaches it. The previous version called .focus() on it,
      // which is a no-op on a disabled element — the step passed for the wrong
      // reason. Sending the keys with focus left on the body is the real check.
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      await expect(args.onClick).not.toHaveBeenCalled();
    });
  },
};

// ============================================================================
// VISUAL TESTS
// ============================================================================

export const VisualStates: Story = {
  name: '👁️ Visual States Test',
  args: {
    children: 'Visual Test Button',
    variant: 'solid', // Explicitly set to solid to ensure hover transform works
    dataTestId: 'visual-button',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Default state', async () => {
      const button = canvas.getByTestId('visual-button');
      const computedStyle = window.getComputedStyle(button);
      await expect(computedStyle.opacity).toBe('1');
    });

    await step('Hover state', async () => {
      const button = canvas.getByTestId('visual-button');

      // Test hover interaction - simplified approach
      await userEvent.hover(button);

      // Wait for transition to complete and just verify hover works
      await waitFor(() => {
        const computedStyle = window.getComputedStyle(button);
        // Just verify that the button can be hovered and styles are applied
        // Check for any style changes that indicate hover state
        expect(computedStyle.cursor).toBe('pointer');
      });
    });
  },
};

export const SpecialEffectsTest: Story = {
  // Asserts a CSS `filter: brightness()`, which only the DOM renderer has.
  tags: ['native-skip'],
  name: '✨ Special Effects Test',
  render: () => (
    <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column' }}>
      <Button glow data-testid="glow-button">
        Glow Effect
      </Button>
      <Button pulse data-testid="pulse-button">
        Pulse Animation
      </Button>
      <Button glow pulse data-testid="combined-button">
        Combined Effects
      </Button>
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify glow effect', async () => {
      const glowButton = canvas.getByTestId('glow-button');
      const computedStyle = window.getComputedStyle(glowButton);
      await expect(computedStyle.boxShadow).toBeTruthy();
      await expect(computedStyle.filter).toContain('brightness');
    });

    await step('Verify pulse animation', async () => {
      const pulseButton = canvas.getByTestId('pulse-button');
      // Pulse effect creates pseudo-element with animation
      await expect(pulseButton).toBeInTheDocument();
      // Verify button has pulse styling (position: relative for pseudo-element)
      const computedStyle = window.getComputedStyle(pulseButton);
      await expect(computedStyle.position).toBe('relative');
      await expect(computedStyle.overflow).toBe('visible');
    });

    await step('Verify combined effects', async () => {
      const combinedButton = canvas.getByTestId('combined-button');
      const computedStyle = window.getComputedStyle(combinedButton);
      await expect(computedStyle.boxShadow).toBeTruthy();
      await expect(computedStyle.filter).toContain('brightness');
    });
  },
};

export const ResponsiveDesign: Story = {
  // Asserts MUI's `inline-flex` display, which only the DOM renderer has.
  tags: ['native-skip'],
  name: '📱 Responsive Design Test',
  args: {
    children: 'Responsive Button',
    dataTestId: 'responsive-button',
  },
  parameters: {
    viewport: {
      options: {
        mobile: {
          name: 'Mobile',
          styles: { width: '375px', height: '667px' },
          type: 'mobile',
        },
        tablet: {
          name: 'Tablet',
          styles: { width: '768px', height: '1024px' },
          type: 'tablet',
        },
        desktop: {
          name: 'Desktop',
          styles: { width: '1920px', height: '1080px' },
          type: 'desktop',
        },
      },
    },
    chromatic: {
      viewports: [375, 768, 1920],
      delay: 300,
    },
  },
  globals: { viewport: { value: 'mobile', isRotated: false } },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify button renders on mobile', async () => {
      const button = canvas.getByTestId('responsive-button');
      await expect(button).toBeInTheDocument();

      const computedStyle = window.getComputedStyle(button);
      await expect(computedStyle.display).toBe('inline-flex');
    });
  },
};

// ============================================================================
// EDGE CASES TESTS
// ============================================================================

export const EdgeCases: Story = {
  name: '🔧 Edge Cases Test',
  render: () => (
    <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column', maxWidth: '200px' }}>
      <Button data-testid="empty-button"></Button>
      <Button data-testid="long-text-button">
        This is a very long button text that should handle overflow gracefully without breaking the
        layout
      </Button>
      <Button size="xs" data-testid="tiny-button">
        Tiny
      </Button>
      <Button size="xl" data-testid="huge-button">
        Huge Button
      </Button>
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Empty content handling', async () => {
      const emptyButton = canvas.getByTestId('empty-button');
      await expect(emptyButton).toBeInTheDocument();
      // Button should still be clickable even without text
      const computedStyle = window.getComputedStyle(emptyButton);
      await expect(computedStyle.minHeight).toBeTruthy();
    });

    await step('Long text handling', async () => {
      const longTextButton = canvas.getByTestId('long-text-button');
      // Button should handle long text without breaking
      await expect(longTextButton).toBeInTheDocument();
      // Verify text doesn't overflow
      const computedStyle = window.getComputedStyle(longTextButton);
      await expect(computedStyle.overflow).not.toBe('visible');
    });

    await step('Size extremes', async () => {
      const tinyButton = canvas.getByTestId('tiny-button');
      const hugeButton = canvas.getByTestId('huge-button');

      await expect(tinyButton).toBeInTheDocument();
      await expect(hugeButton).toBeInTheDocument();

      // Verify size differences. The type size lives on the element that holds
      // the text: the <button> itself on the web, the label node inside the
      // pressable on react-native-web — so read the innermost of the two.
      const label = (button: HTMLElement) => button.querySelector<HTMLElement>('div, span') ?? button;
      const tinyStyle = window.getComputedStyle(label(tinyButton));
      const hugeStyle = window.getComputedStyle(label(hugeButton));

      const tinyFontSize = parseFloat(tinyStyle.fontSize);
      const hugeFontSize = parseFloat(hugeStyle.fontSize);

      await expect(hugeFontSize).toBeGreaterThan(tinyFontSize);
    });
  },
};

// ============================================================================
// PERFORMANCE TESTS
// ============================================================================

export const PerformanceTest: Story = {
  name: '⚡ Performance Test',
  render: () => (
    <div
      data-testid="button-container"
      style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
    >
      {Array.from({ length: 50 }, (_, i) => (
        <Button key={i} data-testid={`perf-button-${i}`} size="sm">
          Button {i + 1}
        </Button>
      ))}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('All buttons rendered', async () => {
      // The timing assertion that used to live here bracketed getAllByTestId,
      // which queries DOM that is already rendered — it measured query time, not
      // render time, and a 100ms wall-clock budget is exactly what a loaded CI
      // runner blows through. The count is the part that actually held.
      const buttons = canvas.getAllByTestId(/perf-button-/);
      await expect(buttons.length).toBe(50);
    });

    await step('Test rapid interactions', async () => {
      const buttons = canvas.getAllByTestId(/perf-button-/);
      const sampleButton = must(buttons[0]);

      // Simulate rapid hover/unhover
      for (let i = 0; i < 5; i++) {
        await userEvent.hover(sampleButton);
        await userEvent.unhover(sampleButton);
      }

      // Button should still be responsive
      await expect(sampleButton).toBeInTheDocument();
    });
  },
};

// ============================================================================
// INTEGRATION TESTS
// ============================================================================

export const IconIntegration: Story = {
  name: '🔗 Icon Integration Test',
  args: {
    children: 'Save Document',
    icon: <Save data-testid="save-icon" />,
    onClick: fn(),
    onFocus: fn(),
    onBlur: fn(),
    dataTestId: 'icon-button',
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Verify icon and text render together', async () => {
      const button = canvas.getByTestId('icon-button');
      const icon = canvas.getByTestId('save-icon');

      await expect(button).toBeInTheDocument();
      await expect(icon).toBeInTheDocument();
      await expect(button).toHaveTextContent('Save Document');
    });

    await step('Verify button functionality with icon', async () => {
      const button = canvas.getByTestId('icon-button');
      await userEvent.click(button);
      await expect(args.onClick).toHaveBeenCalled();
    });
  },
};

export const LoadingWithIcon: Story = {
  name: '⏳ Loading With Icon Integration',
  args: {
    children: 'Processing...',
    icon: <Delete data-testid="delete-icon" />,
    loading: true,
    dataTestId: 'loading-icon-button',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify the icon stays, transparent, under the spinner', async () => {
      const button = canvas.getByTestId('loading-icon-button');
      await expect(button).toBeInTheDocument();

      // Assert the positive condition first: the spinner being present is what
      // establishes that the loading state actually rendered.
      const spinner = canvas.getByRole('progressbar');
      await expect(spinner).toBeInTheDocument();

      // FUT-3646: the icon is kept, transparent, so the button keeps its width
      // (dropping it made the button jump 28px narrower when loading began).
      await expect(canvas.getByTestId('loading-icon-button-icon')).toHaveStyle({ opacity: '0' });
      await expect(canvas.getByRole('button', { name: 'Processing...' })).toBe(button);
    });
  },
};

export const ComplexVariantTest: Story = {
  name: '🎨 Complex Variant Combinations',
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
      <Button variant="solid" color="primary" size="lg" data-testid="solid-primary-lg">
        Solid Primary Large
      </Button>
      <Button
        variant="outline"
        color="secondary"
        size="sm"
        glow
        data-testid="outline-secondary-sm-glow"
      >
        Outline Secondary Small Glow
      </Button>
      <Button variant="glass" color="success" pulse data-testid="glass-success-pulse">
        Glass Success Pulse
      </Button>
      <Button variant="gradient" color="warning" size="xl" data-testid="gradient-warning-xl">
        Gradient Warning XL
      </Button>
      <Button variant="ghost" color="danger" loading data-testid="ghost-danger-loading">
        Ghost Danger Loading
      </Button>
      <Button variant="solid" color="neutral" disabled data-testid="solid-neutral-disabled">
        Solid Neutral Disabled
      </Button>
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify all complex variants render', async () => {
      const buttons = [
        'solid-primary-lg',
        'outline-secondary-sm-glow',
        'glass-success-pulse',
        'gradient-warning-xl',
        'ghost-danger-loading',
        'solid-neutral-disabled',
      ];

      for (const buttonId of buttons) {
        const button = canvas.getByTestId(buttonId);
        await expect(button).toBeInTheDocument();
      }
    });

    await step('Verify disabled and loading states', async () => {
      const loadingButton = canvas.getByTestId('ghost-danger-loading');
      const disabledButton = canvas.getByTestId('solid-neutral-disabled');

      await expectUnavailable(loadingButton);
      await expect(disabledButton).toBeDisabled();
    });

    await step('Verify special effects are applied', async () => {
      const glowButton = canvas.getByTestId('outline-secondary-sm-glow');
      const pulseButton = canvas.getByTestId('glass-success-pulse');

      const glowStyle = window.getComputedStyle(glowButton);

      await expect(glowStyle.boxShadow).toBeTruthy();
      await expect(pulseButton).toBeInTheDocument(); // Pulse creates pseudo-element
      // Verify pulse button has pulse styling (position: relative for pseudo-element)
      const pulseStyle = window.getComputedStyle(pulseButton);
      await expect(pulseStyle.position).toBe('relative');
    });
  },
};

/** Where a `oneLine` button's text, its label's own box, and its icon are, from the button's left edge. */
function labelBoxes(button: HTMLElement) {
  const edge = button.getBoundingClientRect();
  const label = Array.from(button.querySelectorAll('span')).find((span) => span.style.textOverflow === 'ellipsis');
  if (label === undefined) throw new Error('the button has no one-line label');
  const range = document.createRange();
  range.selectNodeContents(label);
  const text = range.getBoundingClientRect();
  const { paddingLeft, paddingRight } = window.getComputedStyle(label);
  const box = label.getBoundingClientRect();
  return {
    width: edge.width,
    text: text.width,
    start: text.left - edge.left,
    room: box.width - parseFloat(paddingLeft) - parseFloat(paddingRight),
    end: edge.right - (box.right - parseFloat(paddingRight)),
  };
}

const roomIcon = (
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden data-testid="room-icon">
    <rect width="20" height="20" fill="currentColor" />
  </svg>
);

/** An over-long `oneLine` label uses the button's side padding before it is cut; one that fits is where it was. */
export const NoWrapLabelRoom: Story = {
  name: '↔️ No-wrap Label Room',
  // Reads the web label's own box; a native label is one line of `Text`.
  tags: ['native-skip'],
  render: () => (
    <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column', alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', width: 92 }}>
        <Button variant="outline" size="sm" noWrap={oneLine} icon={roomIcon} data-testid="room-word">
          Entregar
        </Button>
      </div>
      <div style={{ display: 'flex', width: 120 }}>
        <Button variant="outline" size="sm" noWrap={oneLine} data-testid="room-long">
          Trocar de faixa do rodízio
        </Button>
      </div>
      <Button variant="outline" size="sm" noWrap={oneLine} data-testid="room-fits">
        Entregar
      </Button>
      <Button variant="outline" size="sm" data-testid="room-plain">
        Entregar
      </Button>
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('A word wider than the content box and narrower than the button is whole', async () => {
      const word = labelBoxes(canvas.getByTestId('room-word'));
      const contentBox = word.width - 2 * (12 + 1) - 24;
      await expect(word.text).toBeGreaterThan(contentBox);
      await expect(word.text).toBeLessThanOrEqual(word.room + 0.1);
      await expect(word.end).toBeGreaterThanOrEqual(2.4);
      await expect(canvas.getByTestId('room-icon').getBoundingClientRect().width).toBe(20);
    });

    await step('A longer label is cut a few px from both edges', async () => {
      const long = labelBoxes(canvas.getByTestId('room-long'));
      await expect(long.width).toBe(120);
      await expect(long.text).toBeGreaterThan(long.room);
      await expect(long.start).toBeCloseTo(2.5, 0);
      await expect(long.end).toBeCloseTo(2.5, 0);
    });

    await step('A label that fits keeps the padding and the width', async () => {
      const fits = labelBoxes(canvas.getByTestId('room-fits'));
      await expect(fits.width).toBeCloseTo(canvas.getByTestId('room-plain').getBoundingClientRect().width, 1);
      await expect(fits.start).toBeCloseTo(13, 1);
      await expect(fits.end).toBeCloseTo(13, 1);
    });
  },
};

const BASELINE_CASES = {
  inline: { variant: 'text', inline: true },
  sm: { variant: 'outline', size: 'sm' },
  md: { variant: 'solid', size: 'md' },
} as const;

/** A centred `oneLine` label sits on the baseline of the text beside it, where the same button without `oneLine` has it. */
export const NoWrapBaseline: Story = {
  name: '↔️ No-wrap Baseline',
  // Reads the web label's own text; native text has no DOM range.
  tags: ['native-skip'],
  render: () => (
    <div>
      {Object.entries(BASELINE_CASES).flatMap(([name, props]) =>
        [false, oneLine].map((noWrap) => (
          <div
            key={`${name}-${noWrap ? 'nowrap' : 'plain'}`}
            data-testid={`${name}-${noWrap ? 'nowrap' : 'plain'}`}
            style={name === 'inline' ? undefined : { display: 'flex', gap: '0.5rem', alignItems: 'baseline' }}
          >
            <span>Mesa 4</span>{' '}
            <Button {...props} noWrap={noWrap}>
              Trocar
            </Button>
          </div>
        )),
      )}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const topOf = (id: string, text: string) => {
      const range = document.createRange();
      range.selectNodeContents(within(canvas.getByTestId(id)).getByText(text));
      return range.getBoundingClientRect().top;
    };
    const labelOf = (id: string) => topOf(id, 'Trocar') - topOf(id, 'Mesa 4');
    const heightOf = (id: string) => canvas.getByTestId(id).getBoundingClientRect().height;

    for (const name of Object.keys(BASELINE_CASES)) {
      await step(`${name}: the label and its line are where they are without noWrap`, async () => {
        await expect(labelOf(`${name}-nowrap`)).toBeCloseTo(labelOf(`${name}-plain`), 0);
        await expect(heightOf(`${name}-nowrap`)).toBeCloseTo(heightOf(`${name}-plain`), 0);
      });
    }
  },
};

export const FlexKeepsItsNeighbour: Story = {
  name: '🧪 flex takes the room its neighbour leaves',
  render: () => (
    <Box direction="column" align="start" gap={1}>
      <Box direction="row" gap={1} width={320} dataTestId="flex-row">
        <Button variant="outline" dataTestId="flex-neighbour">
          Fechar
        </Button>
        <Button flex={1} dataTestId="flex-grows">
          Imprimir
        </Button>
      </Box>
      <Button variant="outline" dataTestId="flex-alone">
        Fechar
      </Button>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = (id: string) => canvas.getByTestId(id).getBoundingClientRect();
    await expect(box('flex-neighbour').width).toBeCloseTo(box('flex-alone').width, 0);
    await expect(box('flex-grows').right).toBeCloseTo(box('flex-row').right, 0);
    await expect(box('flex-grows').left - box('flex-neighbour').right).toBeCloseTo(8, 0);
  },
};
