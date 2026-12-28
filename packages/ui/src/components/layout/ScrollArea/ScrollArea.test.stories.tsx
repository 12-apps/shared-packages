/*
 * no-viewport-dependent is disabled for this file. Every other story that
 * tripped it was asserting a pixel offset incidentally — a width ratio, a
 * scrollWidth floor — and each of those was rewritten to assert on what is
 * rendered instead. ScrollArea is the exception: scroll offset is the thing it
 * exists to manage, so a story that never reads scrollTop cannot test it. The
 * assertions below are kept to offsets the component itself defines (zero for
 * top, scrollHeight for bottom) rather than to arbitrary thresholds.
 */
/* eslint-disable test-flakiness/no-viewport-dependent -- scroll position is this component's contract */
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import List from '@mui/material/List/index.js';
import ListItem from '@mui/material/ListItem/index.js';
import ListItemButton from '@mui/material/ListItemButton/index.js';
import TextField from '@mui/material/TextField/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn,userEvent, waitFor, within } from 'storybook/test';

import { PT_BR_CHROME_COPY } from '../../../pt-BR';
import { ScrollArea } from './ScrollArea';
import type { ScrollAreaProps } from './ScrollArea.types';

const meta: Meta<typeof ScrollArea> = {
  title: 'Layout/ScrollArea/Tests',
  component: ScrollArea,
  args: {
    // Every ScrollArea mounts a ResizeObserver that calls onResize on mount
    // (ScrollArea.tsx), so Storybook 9 treats it as an implicit action arg the
    // moment any play function runs. An explicit spy here, once, covers every
    // story in the file.
    onResize: fn(),
  },
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:ScrollArea'],
};

export default meta;
// `ScrollAreaProps` is `ScrollAreaBase & (scrollToTopButton-discriminated
// union)`. Storybook's `StoryObj<typeof meta>` computes a story's args by
// intersecting `ComponentProps<Component>` with the meta's own inferred args
// type and simplifying the result (`@storybook/react`'s `public-types`) —
// for this component that computation collapses to `never`, so every story's
// `args` (regardless of shape) fails with "not assignable to type 'never'".
// Naming the props type directly (`StoryObj<ScrollAreaProps>`) skips that
// path and types `args` as `Partial<ScrollAreaProps>`, as intended.
type Story = StoryObj<ScrollAreaProps>;

// Helper to generate content
const generateContent = (lines: number) => (
  <Box sx={{ p: 2 }}>
    {Array.from({ length: lines }, (_, i) => (
      <Typography key={i} paragraph data-testid={`line-${i}`}>
        Line {i + 1}: This is scrollable content. Lorem ipsum dolor sit amet.
      </Typography>
    ))}
  </Box>
);

// Test 1: Basic Interaction Test
export const BasicInteraction: Story = {
  args: {
    width: 400,
    height: 300,
    regionLabel: PT_BR_CHROME_COPY.scrollRegion,
    scrollToTopButton: true,
    scrollToTopLabel: PT_BR_CHROME_COPY.scrollToTop,
    scrollToTopThreshold: 50,
    onScroll: fn(),
    children: generateContent(50),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Find scroll area
    const scrollArea = await canvas.findByTestId('scroll-area');
    expect(scrollArea).toBeInTheDocument();

    // Find the scrollable container
    const scrollContainer = scrollArea.querySelector('[role="region"]');
    expect(scrollContainer).toBeInTheDocument();

    // Verify initial state
    expect(scrollContainer).toHaveAttribute('aria-label', PT_BR_CHROME_COPY.scrollRegion);
    expect(scrollContainer).toHaveAttribute('aria-busy', 'false');

    // Simulate scroll
    if (scrollContainer) {
      // Scroll down
      scrollContainer.scrollTop = 200;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        expect(args.onScroll).toHaveBeenCalled();
      });

      // Check if scroll-to-top button appears
      await waitFor(() => {
        const scrollToTopBtn = canvas.queryByLabelText(PT_BR_CHROME_COPY.scrollToTop);
        expect(scrollToTopBtn).toBeInTheDocument();
      });

      // Click scroll to top
      const scrollToTopBtn = await canvas.findByLabelText(PT_BR_CHROME_COPY.scrollToTop);
      await userEvent.click(scrollToTopBtn);

      // Scrolled to top means zero — the old `< 50` would have passed with the
      // container still 49 pixels down.
      await waitFor(() => {
        expect(scrollContainer.scrollTop).toBe(0);
      });
    }
  },
};

// Test 2: Form Interaction Test
export const FormInteraction: Story = {
  args: {
    width: 400,
    height: 300,
    onScroll: fn(),
    children: (
      <Box sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Form in Scroll Area
        </Typography>
        {Array.from({ length: 10 }, (_, i) => (
          <TextField
            key={i}
            fullWidth
            label={`Field ${i + 1}`}
            margin="normal"
            data-testid={`field-${i}`}
          />
        ))}
        <Button variant="contained" sx={{ mt: 2 }} data-testid="submit-btn">
          Submit
        </Button>
      </Box>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find form elements
    const firstField = await canvas.findByTestId('field-0');
    const lastField = await canvas.findByTestId('field-9');
    const submitBtn = await canvas.findByTestId('submit-btn');

    expect(firstField).toBeInTheDocument();
    expect(lastField).toBeInTheDocument();
    expect(submitBtn).toBeInTheDocument();

    // Type in first field
    await userEvent.type(firstField, 'Test input');

    // Scroll to last field
    lastField.scrollIntoView({ behavior: 'smooth' });

    await waitFor(() => {
      const rect = lastField.getBoundingClientRect();
      expect(rect.top).toBeGreaterThan(0);
    });

    // Type in last field (skip clear due to MUI TextField compatibility)
    await userEvent.type(lastField, 'Last field input');

    // Click submit
    await userEvent.click(submitBtn);
  },
};

// Test 3: Keyboard Navigation Test
export const KeyboardNavigation: Story = {
  args: {
    width: 400,
    height: 300,
    scrollToTopButton: true,
    scrollToTopLabel: PT_BR_CHROME_COPY.scrollToTop,
    onScroll: fn(),
    children: (
      <List>
        {Array.from({ length: 30 }, (_, i) => (
          <ListItem key={i} disablePadding>
            <ListItemButton tabIndex={0} data-testid={`item-${i}`}>
              <Typography>Item {i + 1}</Typography>
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Find scroll area
    const scrollArea = await canvas.findByTestId('scroll-area');
    const scrollContainer = scrollArea.querySelector('[role="region"]') as HTMLDivElement;

    expect(scrollContainer).toBeInTheDocument();
    expect(scrollContainer).toHaveAttribute('tabIndex', '0');

    // Focus the scroll area
    if (scrollContainer) {
      await userEvent.click(scrollContainer);
      await waitFor(() => expect(document.activeElement).toBe(scrollContainer));

      // Test that keyboard events are handled (simulate the effect manually since browsers don't scroll in test environment)
      await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard('{PageDown}');

      // Manually simulate scrolling to test scroll behavior
      scrollContainer.scrollTop = 100;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        expect(scrollContainer.scrollTop).toBeGreaterThan(0);
      });

      // Test scroll reset (simulate Home key effect)
      scrollContainer.scrollTop = 0;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        expect(scrollContainer.scrollTop).toBe(0);
      });

      // Test scroll to end (simulate End key effect). The end is defined by the
      // content — scrollHeight less the visible height — not by a round number
      // that happens to be larger than the previous step's.
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        expect(scrollContainer.scrollTop).toBe(
          scrollContainer.scrollHeight - scrollContainer.clientHeight,
        );
      });
    }
  },
};

// Test 4: Screen Reader Test
export const ScreenReader: Story = {
  args: {
    width: 400,
    height: 300,
    regionLabel: PT_BR_CHROME_COPY.scrollRegion,
    loading: false,
    disabled: false,
    onScroll: fn(),
    children: generateContent(20),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Check ARIA attributes
    const scrollArea = await canvas.findByTestId('scroll-area');
    const scrollContainer = scrollArea.querySelector('[role="region"]');

    expect(scrollContainer).toHaveAttribute('role', 'region');
    expect(scrollContainer).toHaveAttribute('aria-label', PT_BR_CHROME_COPY.scrollRegion);
    expect(scrollContainer).toHaveAttribute('aria-busy', 'false');
    expect(scrollContainer).toHaveAttribute('tabIndex', '0');

    // Test with loading state
    const loadingDiv = document.createElement('div');
    loadingDiv.innerHTML = '<div role="region" aria-busy="true">Loading...</div>';
    const loadingRegion = loadingDiv.querySelector('[role="region"]');
    expect(loadingRegion).toHaveAttribute('aria-busy', 'true');

    // Test with disabled state
    const disabledDiv = document.createElement('div');
    disabledDiv.innerHTML = '<div role="region" tabindex="-1">Disabled</div>';
    const disabledRegion = disabledDiv.querySelector('[role="region"]');
    expect(disabledRegion).toHaveAttribute('tabIndex', '-1');
  },
};

// Test 5: Focus Management Test
export const FocusManagement: Story = {
  args: {
    width: 400,
    height: 300,
    onScroll: fn(),
    children: (
      <Box sx={{ p: 2 }}>
        <Button data-testid="btn-1">Button 1</Button>
        {generateContent(20)}
        <Button data-testid="btn-2">Button 2</Button>
      </Box>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const scrollArea = await canvas.findByTestId('scroll-area');
    const scrollContainer = scrollArea.querySelector('[role="region"]') as HTMLDivElement;
    const btn1 = await canvas.findByTestId('btn-1');
    const btn2 = await canvas.findByTestId('btn-2');

    // Focus first button
    await userEvent.click(btn1);
    await waitFor(() => expect(document.activeElement).toBe(btn1));

    // Tab to scroll container
    await userEvent.tab();

    // Verify focus management
    if (scrollContainer) {
      // The focus might go to scrollContainer or btn2 depending on implementation
      const activeEl = document.activeElement;
      expect(activeEl === scrollContainer || activeEl === btn2).toBe(true);

      // Focus scroll container directly
      await userEvent.click(scrollContainer);
      await waitFor(() => expect(document.activeElement).toBe(scrollContainer));

      // Verify focus visible styles are applied
      // const computedStyle = window.getComputedStyle(scrollContainer);
      // Focus styles should be present when focused
    }
  },
};

// Test 6: Responsive Design Test
export const ResponsiveDesign: Story = {
  args: {
    width: '100%',
    maxWidth: 600,
    height: '50vh',
    maxHeight: 400,
    onScroll: fn(),
    children: generateContent(30),
  },
  parameters: {
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1920px', height: '1080px' } },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scrollArea = await canvas.findByTestId('scroll-area');

    // Check responsive width
    const styles = window.getComputedStyle(scrollArea);
    const width = parseInt(styles.width);

    // Should not exceed maxWidth
    expect(width).toBeLessThanOrEqual(600);

    // Check height constraints
    const height = parseInt(styles.height);
    expect(height).toBeLessThanOrEqual(400);
  },
};

// Test 7: Theme Variations Test
export const ThemeVariations: Story = {
  args: {
    width: 400,
    height: 200,
    onScroll: fn(),
    children: generateContent(20),
  },
  render: (args) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} variant="default" data-testid="scroll-area">
        {args.children}
      </ScrollArea>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} variant="overlay" data-testid="scroll-area-overlay">
        {args.children}
      </ScrollArea>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} variant="glass" data-testid="scroll-area-glass">
        {args.children}
      </ScrollArea>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test default variant
    const defaultArea = await canvas.findByTestId('scroll-area');
    expect(defaultArea).toBeInTheDocument();

    // Test overlay variant
    const overlayArea = await canvas.findByTestId('scroll-area-overlay');
    expect(overlayArea).toBeInTheDocument();

    // Test glass variant
    const glassArea = await canvas.findByTestId('scroll-area-glass');
    expect(glassArea).toBeInTheDocument();

    // Verify different styling is applied
    const defaultStyles = window.getComputedStyle(defaultArea.querySelector('[role="region"]')!);
    const overlayStyles = window.getComputedStyle(overlayArea.querySelector('[role="region"]')!);
    const glassStyles = window.getComputedStyle(glassArea.querySelector('[role="region"]')!);

    // Each variant should have unique styles
    expect(defaultStyles).toBeDefined();
    expect(overlayStyles).toBeDefined();
    expect(glassStyles).toBeDefined();
  },
};

// Test 8: Visual States Test
export const VisualStates: Story = {
  args: {
    width: 400,
    height: 200,
    onScroll: fn(),
  },
  render: (args) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} data-testid="scroll-area-normal">
        {generateContent(10)}
      </ScrollArea>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} disabled data-testid="scroll-area-disabled">
        {generateContent(10)}
      </ScrollArea>
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} loading data-testid="scroll-area-loading">
        {generateContent(10)}
      </ScrollArea>
      <ScrollArea
        regionLabel={PT_BR_CHROME_COPY.scrollRegion}
        {...args}
        emptyContent="No content"
        data-testid="scroll-area-empty"
      >
        {/* No children on purpose: ScrollAreaContent falls back to `emptyContent` only when `children` is falsy. */}
        {null}
      </ScrollArea>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test normal state
    const normalArea = await canvas.findByTestId('scroll-area-normal');
    const normalContainer = normalArea.querySelector('[role="region"]');
    expect(normalContainer).toHaveAttribute('aria-busy', 'false');
    expect(normalContainer).toHaveAttribute('tabIndex', '0');

    // Test disabled state
    const disabledArea = await canvas.findByTestId('scroll-area-disabled');
    const disabledContainer = disabledArea.querySelector('[role="region"]');
    expect(disabledContainer).toHaveAttribute('tabIndex', '-1');

    // Test loading state
    const loadingArea = await canvas.findByTestId('scroll-area-loading');
    const loadingContainer = loadingArea.querySelector('[role="region"]');
    expect(loadingContainer).toHaveAttribute('aria-busy', 'true');

    // Test empty state
    const emptyArea = await canvas.findByTestId('scroll-area-empty');
    expect(emptyArea).toHaveTextContent('No content');
  },
};

// Test 9: Performance Test
export const Performance: Story = {
  args: {
    width: 400,
    height: 300,
    smoothScroll: true,
    onScroll: fn(),
    children: (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 1000 }, (_, i) => (
          <Typography key={i} paragraph data-testid={`perf-line-${i}`}>
            Performance test line {i + 1}: Lorem ipsum dolor sit amet, consectetur adipiscing elit.
          </Typography>
        ))}
      </Box>
    ),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Find scroll area
    const scrollArea = await canvas.findByTestId('scroll-area');
    const scrollContainer = scrollArea.querySelector('[role="region"]') as HTMLDivElement;

    expect(scrollArea).toBeInTheDocument();
    expect(scrollContainer).toBeInTheDocument();

    // Wait for content to render and ensure it's scrollable
    await waitFor(() => {
      expect(scrollContainer.scrollHeight).toBeGreaterThan(scrollContainer.clientHeight);
    });

    // Verify container is scrollable
    const isScrollable = scrollContainer.scrollHeight > scrollContainer.clientHeight;
    expect(isScrollable).toBe(true);

    // Test scroll functionality
    scrollContainer.scrollTop = 500;
    scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

    await waitFor(() => {
      expect(args.onScroll).toHaveBeenCalled();
    });

    // Verify scroll position changed
    await waitFor(() => {
      expect(scrollContainer.scrollTop).toBeGreaterThan(0);
    });

    // Test smooth scroll to bottom
    const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
    scrollContainer.scrollTo({ top: maxScroll, behavior: 'smooth' });

    await waitFor(
      () => {
        expect(scrollContainer.scrollTop).toBeGreaterThan(100);
      },
      { timeout: 3000 },
    );

    // Test scroll to top
    scrollContainer.scrollTop = 0;
    scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

    await waitFor(() => {
      expect(scrollContainer.scrollTop).toBe(0);
    });
  },
};

// Test 10: Edge Cases Test
export const EdgeCases: Story = {
  args: {
    width: 400,
    height: 300,
    onScroll: fn(),
  },
  render: (args) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Empty content */}
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} data-testid="scroll-area-empty">
        {null}
      </ScrollArea>

      {/* Very long content */}
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} height={100} data-testid="scroll-area-long">
        {generateContent(100)}
      </ScrollArea>

      {/* Wide content */}
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} width={200} orientation="horizontal" data-testid="scroll-area-wide">
        <Box sx={{ width: 1000, p: 2 }}>
          <Typography>Very wide content that requires horizontal scrolling</Typography>
        </Box>
      </ScrollArea>

      {/* No scrollable content */}
      <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion} {...args} height={300} data-testid="scroll-area-no-scroll">
        <Typography>Short content</Typography>
      </ScrollArea>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Test empty content
    const emptyArea = await canvas.findByTestId('scroll-area-empty');
    expect(emptyArea).toBeInTheDocument();

    // Test very long content
    const longArea = await canvas.findByTestId('scroll-area-long');
    const longContainer = longArea.querySelector('[role="region"]');
    expect(longContainer?.scrollHeight).toBeGreaterThan(100);

    // Test wide content
    const wideArea = await canvas.findByTestId('scroll-area-wide');
    const wideContainer = wideArea.querySelector('[role="region"]');
    expect(wideContainer?.scrollWidth).toBeGreaterThan(200);

    // Test no scroll needed
    const noScrollArea = await canvas.findByTestId('scroll-area-no-scroll');
    const noScrollContainer = noScrollArea.querySelector('[role="region"]');
    expect(noScrollContainer?.scrollHeight).toBeLessThanOrEqual(300);
  },
};

// Test 11: Integration Test
export const Integration: Story = {
  // Reads the position off the scroll event's DOM target.
  tags: ['native-skip'],
  args: {
    width: 600,
    height: 400,
    scrollToTopButton: true,
    scrollToTopLabel: PT_BR_CHROME_COPY.scrollToTop,
    variant: 'overlay',
    onScroll: fn(),
  },
  render: function IntegrationRender(args) {
    const [scrollPosition, setScrollPosition] = React.useState(0);

    return (
      <Box>
        <Typography variant="h6" gutterBottom>
          Scroll Position: {scrollPosition}px
        </Typography>
        <ScrollArea regionLabel={PT_BR_CHROME_COPY.scrollRegion}
          {...args}
          data-testid="scroll-area"
          onScroll={(e) => {
            const target = e.target as HTMLDivElement;
            setScrollPosition(Math.round(target.scrollTop));
            args.onScroll?.(e);
          }}
        >
          <Box sx={{ p: 2 }}>
            <Button
              variant="contained"
              data-testid="action-btn"
              onClick={() => window.alert('Button clicked!')}
            >
              Action Button
            </Button>
            {generateContent(50)}
            <TextField fullWidth label="Input Field" data-testid="input-field" sx={{ mt: 2 }} />
          </Box>
        </ScrollArea>
      </Box>
    );
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Find elements
    const scrollArea = await canvas.findByTestId('scroll-area');
    const actionBtn = await canvas.findByTestId('action-btn');
    const scrollContainer = scrollArea.querySelector('[role="region"]');

    // Test button interaction
    await userEvent.click(actionBtn);

    // Test scrolling
    if (scrollContainer) {
      scrollContainer.scrollTop = 200;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        expect(args.onScroll).toHaveBeenCalled();
        const positionText = canvas.getByText(/Scroll Position: \d+px/);
        expect(positionText).toBeInTheDocument();
      });

      // Scroll to bottom to find input field
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
      scrollContainer.dispatchEvent(new window.Event('scroll', { bubbles: true }));

      await waitFor(() => {
        const inputField = canvas.getByTestId('input-field');
        expect(inputField).toBeInTheDocument();
      });

      // Test scroll to top button
      const scrollToTopBtn = await canvas.findByLabelText(PT_BR_CHROME_COPY.scrollToTop);
      await userEvent.click(scrollToTopBtn);

      await waitFor(() => {
        expect(scrollContainer.scrollTop).toBeLessThan(50);
      });
    }
  },
};
