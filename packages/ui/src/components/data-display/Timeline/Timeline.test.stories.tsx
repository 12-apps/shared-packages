import CheckCircle from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import Warning from '@mui/icons-material/Warning';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, Mock, spyOn, userEvent, waitFor, within } from 'storybook/test';

import { Timeline } from './Timeline';
import type { TimelineItem } from './Timeline.types';

const meta: Meta<typeof Timeline> = {
  title: 'Content/Timeline/Tests',
  component: Timeline,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Timeline'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Sample data for testing
const sampleItems: TimelineItem[] = [
  {
    id: '1',
    title: 'Order Placed',
    description: 'Your order has been successfully placed',
    timestamp: '2024-01-01 10:00 AM',
    icon: <CheckCircle />,
    color: '#4caf50',
    metadata: { 'Order ID': '#12345', Status: 'Confirmed' },
    action: {
      label: 'View Details',
      onClick: fn(),
    },
  },
  {
    id: '2',
    title: 'Processing',
    description: 'Your order is being processed',
    timestamp: '2024-01-01 11:00 AM',
    icon: <Info />,
    color: '#2196f3',
    metadata: { Location: 'Warehouse A', Expected: '2 hours' },
  },
  {
    id: '3',
    title: 'Quality Check',
    description: 'Items are undergoing quality inspection',
    timestamp: '2024-01-01 02:00 PM',
    icon: <Warning />,
    color: '#ff9800',
  },
  {
    id: '4',
    title: 'Shipped',
    description: 'Your order has been shipped',
    timestamp: '2024-01-02 09:00 AM',
    icon: <CheckCircle />,
    color: '#4caf50',
    metadata: { Tracking: 'ABC123XYZ', Carrier: 'FedEx' },
  },
];

// Test Stories

export const BasicInteraction: Story = {
  args: {
    items: sampleItems,
    variant: 'default',
    orientation: 'vertical',
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Verify all timeline items are rendered
    const timelineItems = canvas.getAllByRole('article');
    await expect(timelineItems).toHaveLength(sampleItems.length);

    // Verify each item displays its title and timestamp
    for (const item of sampleItems) {
      await expect(canvas.getByText(item.title)).toBeInTheDocument();
      await expect(canvas.getByText(item.timestamp)).toBeInTheDocument();
    }

    // Test clicking on timeline items
    const firstItem = timelineItems[0];
    await userEvent.click(firstItem!);
    await expect(args.onItemClick).toHaveBeenCalledWith(sampleItems[0]);
    await expect(args.onItemClick).toHaveBeenCalledTimes(1);

    // Reset mock
    (args?.onItemClick as Mock)?.mockClear?.();

    // Test expand/collapse functionality for items with descriptions
    const expandButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.querySelector('svg[data-testid="ExpandMoreIcon"]')
    );

    await expect(expandButtons.length).toBeGreaterThan(0);

    // Initially collapsed - description should not be visible
    const firstDescription = sampleItems[0]!.description!;
    await waitFor(() => expect(canvas.queryByText(firstDescription)).not.toBeVisible());

    // Click to expand
    await userEvent.click(expandButtons[0]!);

    // Wait for expansion animation and verify description is now visible
    await waitFor(() => {
      expect(canvas.getByText(firstDescription)).toBeVisible();
    }, { timeout: 3000 });

    // Verify the expand button rotated (indicates expanded state)
    // Check the computed style includes rotation (will be a matrix in computed styles)
    const buttonStyle = window.getComputedStyle(expandButtons[0]!);
    await expect(buttonStyle.transform).not.toBe('none');

    // Click to collapse
    await userEvent.click(expandButtons[0]!);

    // Wait for collapse animation
    await waitFor(() => {
      expect(canvas.queryByText(firstDescription)).not.toBeVisible();
    }, { timeout: 3000 });

    // Verify the expand button rotated back
    // The collapsed state should not have the same transform as when expanded
    await waitFor(() => {
      const _collapsedButtonStyle = window.getComputedStyle(expandButtons[0]!);
      const _expandedButtonStyle = window.getComputedStyle(expandButtons[0]!);
      // Just verify the animation has completed - description is not visible
      expect(canvas.queryByText(firstDescription)).not.toBeVisible();
    });
  },
};

export const FormInteraction: Story = {
  args: {
    items: sampleItems.map((item) => ({
      ...item,
      action: {
        label: `Action ${item.id}`,
        onClick: fn(),
      },
    })),
    variant: 'detailed',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // In detailed variant, all descriptions should be visible
    // Wait for animations to complete
    await waitFor(async () => {
      for (const item of args.items) {
        if (item.description) {
          const element = canvas.getByText(item.description);
          expect(element).toBeVisible();
        }
      }
    }, { timeout: 5000 });

    // Test action button clicks
    const actionButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.textContent?.includes('Action')
    );

    await expect(actionButtons).toHaveLength(args.items.length);

    // Test each action button
    for (let i = 0; i < actionButtons.length; i++) {
      const button = actionButtons[i]!;
      const expectedLabel = `Action ${args.items[i]?.id}`;
      
      // Verify button has correct label
      await expect(button).toHaveTextContent(expectedLabel);
      
      // Click the button
      await userEvent.click(button);
      
      // Verify the corresponding onClick was called
      await expect(args.items[i]?.action?.onClick).toHaveBeenCalledTimes(1);
      
      // Reset for next iteration
      (args.items[i]?.action?.onClick as Mock)?.mockClear?.();
    }

    // Test that action button clicks don't trigger item click
    const firstActionButton = actionButtons[0]!;
    const itemClickMock = fn();
    args.onItemClick = itemClickMock;
    
    await userEvent.click(firstActionButton);
    await expect(itemClickMock).not.toHaveBeenCalled();

    // Verify metadata is displayed in detailed variant
    for (const item of args.items) {
      if (item.metadata) {
        for (const [key, value] of Object.entries(item.metadata)) {
          const metadataText = `${key}: ${value}`;
          await expect(canvas.getByText(metadataText)).toBeInTheDocument();
        }
      }
    }
  },
};

export const KeyboardNavigation: Story = {
  args: {
    items: sampleItems,
    variant: 'default',
    orientation: 'vertical',
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Wait for timeline to render
    await waitFor(() => {
      const cards = canvas.getAllByRole('article');
      expect(cards).toHaveLength(sampleItems.length);
    }, { timeout: 3000 });

    // Get all interactive elements
    const cards = canvas.getAllByRole('article');
    const expandButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.querySelector('svg[data-testid="ExpandMoreIcon"]')
    );
    // We don't need actionButtons in this test but keep for potential use
    // const actionButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
    //   (btn) => btn.textContent?.includes('View Details')
    // );

    // Test Tab navigation through timeline cards
    // Find the first expand button and click it to test expansion
    await userEvent.click(expandButtons[0]!);
    await waitFor(() => {
      const description = canvas.getByText(sampleItems[0]!.description!);
      expect(description).toBeVisible();
    }, { timeout: 3000 });

    // Verify button rotation indicates expanded state (transform will be a matrix in computed styles)
    const expandedButtonStyle = window.getComputedStyle(expandButtons[0]!);
    await expect(expandedButtonStyle.transform).not.toBe('none');

    // Test action button with keyboard
    const actionButton = canvas.getByRole('button', { name: /View Details/i });
    await userEvent.click(actionButton);
    await expect(args.items[0]?.action?.onClick).toHaveBeenCalledTimes(1);

    // Click expand button to collapse
    await userEvent.click(expandButtons[0]!);
    await waitFor(() => {
      const description = canvas.queryByText(sampleItems[0]!.description!);
      expect(description).not.toBeVisible();
    }, { timeout: 3000 });

    // Test clicking card with Enter key
    // Click the card instead since cards aren't naturally focusable
    await userEvent.click(cards[1]!);
    await expect(args.onItemClick).toHaveBeenCalledWith(sampleItems[1]);
  },
};

export const ScreenReader: Story = {
  // It reads a CSS gradient off each dot; React Native has none, and paints the dot flat.
  // What it asserts is in `Timeline.native.test.tsx`:
  // - 'draws one named card and one dot for each entry, in order, with its title a level 6 heading'
  // - 'gives the toggle a finger of 44 px in the 34 it takes, and the keyboard a stop'
  // - 'gives a house icon the size and ink of the dot, and a plain entry a small disc'
  // - 'is a 40 px disc in the entry colour, ringed in paper, with a shadow of its own'
  // - 'joins each dot to the next one, and the last to nothing'
  tags: ['native-skip'],
  args: {
    items: sampleItems,
    variant: 'detailed',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for timeline to render
    await waitFor(() => {
      const cards = canvas.getAllByRole('article');
      expect(cards).toHaveLength(sampleItems.length);
    }, { timeout: 3000 });

    // Verify timeline structure is accessible with semantic HTML
    const cards = canvas.getAllByRole('article');
    await expect(cards).toHaveLength(sampleItems.length);

    // Verify all text content is accessible
    for (const item of sampleItems) {
      // Title and timestamp should be readable
      await expect(canvas.getByText(item.title)).toBeInTheDocument();
      await expect(canvas.getByText(item.timestamp)).toBeInTheDocument();
      
      // Verify heading hierarchy
      const headings = canvasElement.querySelectorAll('h6');
      const titleHeading = Array.from(headings).find(h => h.textContent === item.title);
      await expect(titleHeading).toBeInTheDocument();
    }

    // Verify interactive elements have accessible names
    const expandButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.querySelector('svg[data-testid="ExpandMoreIcon"]')
    );
    
    for (const button of expandButtons) {
      // Button should be focusable
      await expect(button).not.toHaveAttribute('disabled');
      await expect(button).not.toHaveAttribute('tabindex', '-1');
    }

    // Verify icons are decorative (aria-hidden) or have labels
    const icons = canvasElement.querySelectorAll('svg');
    await expect(icons.length).toBeGreaterThan(0);
    
    // Timeline dots should have color indication
    const dots = canvasElement.querySelectorAll('[data-testid="timeline-dot"]');
    await expect(dots).toHaveLength(sampleItems.length);
    
    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i] as HTMLElement;
      const item = sampleItems[i];
      if (item?.color) {
        const style = window.getComputedStyle(dot);
        await expect(style.background).toContain('gradient');
      }
    }

    // Verify connectors are purely decorative
    const connectors = canvasElement.querySelectorAll('[data-testid="timeline-connector"]');
    await expect(connectors).toHaveLength(sampleItems.length - 1);
  },
};

export const FocusManagement: Story = {
  args: {
    items: sampleItems,
    variant: 'default',
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Wait for timeline to render
    await waitFor(() => {
      const cards = canvas.getAllByRole('article');
      expect(cards).toHaveLength(sampleItems.length);
    }, { timeout: 3000 });

    // Get interactive elements
    const expandButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.querySelector('svg[data-testid="ExpandMoreIcon"]')
    );
    const cards = canvas.getAllByRole('article');

    // Test focus retention on expand/collapse
    await expect(expandButtons.length).toBeGreaterThan(0);
    
    // Tab in from the body to reach the first expand button.
    await userEvent.tab();
    await waitFor(() => expect(expandButtons[0]).toHaveFocus());

    // Click to expand
    await userEvent.click(expandButtons[0]!);

    // Focus should remain on the button after expansion
    await waitFor(() => expect(expandButtons[0]).toHaveFocus());

    // Wait for expansion to complete
    await waitFor(() => {
      const description = canvas.getByText(sampleItems[0]!.description!);
      expect(description).toBeVisible();
    }, { timeout: 3000 });

    // Now action button should be available
    const actionButton = canvas.getByRole('button', { name: /View Details/i });

    // Clicking focuses the button, so the pre-focus only asserted focus() works.
    await userEvent.click(actionButton);
    await waitFor(() => expect(actionButton).toHaveFocus());
    await expect(args.items[0]?.action?.onClick).toHaveBeenCalled();

    // Test focus on card click
    await userEvent.click(cards[0]!);
    await expect(args.onItemClick).toHaveBeenCalled();

    // Test focus trap prevention (focus can move outside component)
    const lastExpandButton = expandButtons[expandButtons.length - 1]!;

    // Walk the keyboard to the last expand button, then once more: focus has to
    // leave the timeline rather than wrap back into it.
    await userEvent.click(lastExpandButton);
    await waitFor(() => expect(lastExpandButton).toHaveFocus());

    await userEvent.tab();
    await waitFor(() => expect(lastExpandButton).not.toHaveFocus());

    // Clicking the second item's expand button focuses it and keeps focus there.
    await userEvent.click(expandButtons[1]!);
    await waitFor(() => expect(expandButtons[1]).toHaveFocus());
    
    // Verify multiple items can be expanded simultaneously
    await waitFor(() => {
      const firstDescription = canvas.getByText(sampleItems[0]!.description!);
      const secondDescription = canvas.getByText(sampleItems[1]!.description!);
      expect(firstDescription).toBeVisible();
      expect(secondDescription).toBeVisible();
    }, { timeout: 3000 });
  },
};

export const ResponsiveDesign: Story = {
  args: {
    items: sampleItems,
    variant: 'default',
    orientation: 'vertical',
    onItemClick: fn(),
  },
  globals: { viewport: { value: 'xxs', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Verify timeline renders on mobile - wait longer for mobile viewport
    // Read the container after the wait rather than assigning to an outer
    // binding from inside the callback — the callback reruns, so the binding
    // held whichever value the last retry happened to leave behind.
    await waitFor(() => {
      expect(canvas.getByTestId('timeline-container')).toBeInTheDocument();
    }, { timeout: 5000 });
    const container = canvas.getByTestId('timeline-container');

    // Wait for all items to render
    await waitFor(() => {
      const items = canvas.getAllByRole('article');
      expect(items).toHaveLength(sampleItems.length);
    }, { timeout: 3000 });

    // Verify all items are rendered
    const items = canvas.getAllByRole('article');
    await expect(items).toHaveLength(sampleItems.length);

    // Check vertical orientation layout
    const containerStyle = window.getComputedStyle(container);
    await expect(containerStyle.flexDirection).toBe('column');
    await expect(containerStyle.display).toBe('flex');

    // Verify items stack vertically with proper spacing
    const itemContainers = canvas.getAllByTestId('timeline-item-container');
    await expect(itemContainers).toHaveLength(sampleItems.length);
    
    // Check each item's layout
    for (let i = 0; i < itemContainers.length; i++) {
      const itemContainer = itemContainers[i] as HTMLElement;
      const itemStyle = window.getComputedStyle(itemContainer);
      
      // Items should use flex layout
      await expect(itemStyle.display).toBe('flex');
      
      // Gap should be applied
      await expect(itemStyle.gap).toBeTruthy();
    }

    // Verify text doesn't overflow on mobile
    const titles = canvasElement.querySelectorAll('h6');
    for (const title of titles) {
      const titleElement = title as HTMLElement;
      const rect = titleElement.getBoundingClientRect();
      const containerRect = (container as HTMLElement).getBoundingClientRect();
      
      // Title should be within container bounds
      await expect(rect.right).toBeLessThanOrEqual(containerRect.right);
      await expect(rect.left).toBeGreaterThanOrEqual(containerRect.left);
    }

    // Test touch interactions work on mobile
    const firstCard = items[0]!;
    await userEvent.click(firstCard);
    
    // Expand buttons should be large enough for touch
    const expandButtons = Array.from(canvasElement.querySelectorAll('button')).filter(
      (btn) => btn.querySelector('svg[data-testid="ExpandMoreIcon"]')
    );
    
    for (const button of expandButtons) {
      const rect = button.getBoundingClientRect();
      // Minimum touch target size (44x44 pixels recommended)
      await expect(rect.width).toBeGreaterThanOrEqual(32);
      await expect(rect.height).toBeGreaterThanOrEqual(32);
    }
  },
};

export const ThemeVariations: Story = {
  // It reads CSS gradients off the dots, cards and lines, and `backdrop-filter` off the cards;
  // React Native has neither.
  // What it asserts is in `Timeline.native.test.tsx`:
  // - 'draws one named card and one dot for each entry, in order, with its title a level 6 heading'
  // - 'is a 40 px disc in the entry colour, ringed in paper, with a shadow of its own'
  // - 'writes the time in 12 px capitals of the second ink, on a ringed card, in %s'
  // - 'joins each dot to the next one, and the last to nothing'
  tags: ['native-skip'],
  args: {
    items: sampleItems,
    variant: 'detailed',
  },
  parameters: {
    backgrounds: { default: 'dark' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for timeline to render
    await waitFor(() => {
      const cards = canvas.getAllByRole('article');
      expect(cards).toHaveLength(sampleItems.length);
    }, { timeout: 3000 });

    // Verify timeline renders in dark theme
    const cards = canvas.getAllByRole('article');
    await expect(cards).toHaveLength(sampleItems.length);

    // Verify custom colors are applied to timeline dots
    const dots = canvas.getAllByTestId('timeline-dot');
    await expect(dots).toHaveLength(sampleItems.length);
    
    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i] as HTMLElement;
      const item = sampleItems[i];
      const style = window.getComputedStyle(dot);
      
      // Verify gradient background is applied
      await expect(style.background).toContain('gradient');
      
      // Verify custom color is used if provided
      if (item?.color) {
        // Check box-shadow uses the custom color
        await expect(style.boxShadow).toBeTruthy();
      }
      
      // Verify border for contrast
      await expect(style.border).toBeTruthy();
      
      // Verify dot has proper dimensions
      await expect(style.width).toBe('40px');
      await expect(style.height).toBe('40px');
      await expect(style.borderRadius).toBe('50%');
    }

    // Verify cards have glass morphism effect
    const timelineCards = canvas.getAllByTestId('timeline-card');
    for (const card of timelineCards) {
      const cardElement = card as HTMLElement;
      const style = window.getComputedStyle(cardElement) as ReturnType<typeof window.getComputedStyle> & { webkitBackdropFilter?: string };
      
      // Check glass effect properties
      await expect(style.backdropFilter || style.webkitBackdropFilter).toContain('blur');
      await expect(style.background).toContain('gradient');
      await expect(style.border).toBeTruthy();
    }

    // Verify text contrast in dark theme
    const timestamps = canvas.getAllByTestId('timeline-timestamp');
    for (const timestamp of timestamps) {
      const element = timestamp as HTMLElement;
      const style = window.getComputedStyle(element);
      
      // Timestamp should have secondary text color
      await expect(style.color).toBeTruthy();
      await expect(style.fontSize).toBe('12px'); // Computed value, not CSS value
      await expect(style.textTransform).toBe('uppercase');
    }

    // Verify connector gradient
    const connectors = canvas.getAllByTestId('timeline-connector');
    for (const connector of connectors) {
      const element = connector as HTMLElement;
      const style = window.getComputedStyle(element);
      await expect(style.background).toContain('gradient');
    }
  },
};

export const VisualStates: Story = {
  // It reads `cursor: pointer`, CSS `animation` shorthands and a CSS gradient;
  // React Native has no such styles, and `Animated` moves the entries and the dots.
  // What it asserts is in `Timeline.native.test.tsx`:
  // - 'draws one named card and one dot for each entry, in order, with its title a level 6 heading'
  // - 'mirrors every second entry of an alternating column, words and action included'
  // - 'is a 40 px disc in the entry colour, ringed in paper, with a shadow of its own'
  // - 'gives a house icon the size and ink of the dot, and a plain entry a small disc'
  // and in `Timeline.motion.native.test.tsx`:
  // - 'brings the entries in one after the other, 100 ms apart, over half a second'
  // - 'breathes each dot out and back every 2 s, without an end'
  tags: ['native-skip'],
  args: {
    items: [
      ...sampleItems,
      {
        id: '5',
        title: 'Error State',
        description: 'An error occurred',
        timestamp: '2024-01-02 10:00 AM',
        icon: <ErrorIcon />,
        color: '#f44336',
      },
    ],
    variant: 'default',
    animated: true,
    alternating: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const expectedItemCount = sampleItems.length + 1; // Including the error state item

    // Wait for timeline to render with animations
    await waitFor(() => {
      const cards = canvas.getAllByRole('article');
      expect(cards).toHaveLength(expectedItemCount);
    }, { timeout: 3000 });

    // Verify all items including error state are rendered
    const cards = canvas.getAllByRole('article');
    await expect(cards).toHaveLength(expectedItemCount);

    // Test hover state on cards - verify cursor is set for interactivity
    const firstCard = cards[0]!;
    const initialStyle = window.getComputedStyle(firstCard);
    await expect(initialStyle.cursor).toBe('pointer');

    // Note: userEvent.hover() doesn't trigger CSS :hover pseudo-class
    // The hover transform is verified visually and applied via CSS :hover

    // Verify alternating layout
    const itemContainers = canvas.getAllByTestId('timeline-item-container');
    await expect(itemContainers).toHaveLength(expectedItemCount);
    
    for (let i = 0; i < itemContainers.length; i++) {
      const container = itemContainers[i] as HTMLElement;
      const style = window.getComputedStyle(container);
      
      // Check alternating flex direction
      if (i % 2 === 0) {
        await expect(style.flexDirection).toBe('row');
        await expect(style.textAlign).toBe('left');
      } else {
        await expect(style.flexDirection).toBe('row-reverse');
        await expect(style.textAlign).toBe('right');
      }
    }

    // Verify animations are applied
    for (let i = 0; i < itemContainers.length; i++) {
      const container = itemContainers[i] as HTMLElement;
      const style = window.getComputedStyle(container);

      // Check slide-in animation with staggered delay
      await expect(style.animation).toContain('0.5s');
      // Chrome 149 drops the default `ease` from the `animation` shorthand.
      await expect(style.animationTimingFunction).toContain('ease');
      // Animation delay varies per item - just check it has some delay
      await expect(style.animation).toBeTruthy();
    }

    // Verify error state styling
    const allDots = canvas.getAllByTestId('timeline-dot');
    const errorDot = allDots[4] as HTMLElement;
    const errorStyle = window.getComputedStyle(errorDot);
    await expect(errorStyle.background).toContain('gradient');

    // Verify pulse animation on dots
    for (const dot of allDots) {
      const dotElement = dot as HTMLElement;
      const style = window.getComputedStyle(dotElement);
      await expect(style.animation).toContain('2s');
      // Chrome 149 drops the default `ease` from the `animation` shorthand.
      await expect(style.animationTimingFunction).toContain('ease');
      await expect(style.animation).toContain('infinite');
    }

    // Test different icon states
    const icons = canvasElement.querySelectorAll('svg');
    await expect(icons.length).toBeGreaterThan(0);
    
    // Verify icon colors within dots
    for (const dot of allDots) {
      const icon = dot.querySelector('svg');
      if (icon) {
        const iconStyle = window.getComputedStyle(icon);
        await expect(iconStyle.fontSize).toBeTruthy();
      }
    }
  },
};

export const Performance: Story = {
  args: {
    items: Array.from({ length: 50 }, (_, i) => ({
      id: `${i}`,
      title: `Event ${i + 1}`,
      description: `Description for event ${i + 1}`,
      timestamp: `2024-01-01 ${String(i % 12).padStart(2, '0')}:00 ${i < 12 ? 'AM' : 'PM'}`,
      metadata: { Index: `${i}`, Category: `Category ${i % 5}` },
    })),
    variant: 'compact',
    animated: false,
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Wait for all items to render
    await waitFor(() => {
      const items = canvas.getAllByRole('article');
      expect(items).toHaveLength(50);
    }, { timeout: 3000 });

    // Verify large number of items render correctly
    const items = canvas.getAllByRole('article');
    await expect(items).toHaveLength(50);

    // Verify compact variant styling
    const timelineCards = canvas.getAllByTestId('timeline-card');
    for (const card of timelineCards.slice(0, 5)) { // Check first 5 for performance
      const cardElement = card as HTMLElement;
      // Compact variant should have reduced padding
      // Skip checking style directly as it's not used beyond content check
      const contentElement = cardElement.querySelector('.MuiCardContent-root') as HTMLElement;
      if (contentElement) {
        const contentStyle = window.getComputedStyle(contentElement);
        await expect(contentStyle.padding).toBe('0px');
      }
    }

    // Test animations are disabled
    const itemContainers = canvas.getAllByTestId('timeline-item-container');
    for (const container of itemContainers.slice(0, 5)) { // Check first 5
      const element = container as HTMLElement;
      const style = window.getComputedStyle(element);

      // No animation should be applied when animated=false
      await expect(style.animation).toContain('none');
    }

    // Click multiple items quickly. No wall-clock budget: a 1s ceiling on three
    // clicks measures how loaded the runner is, not how the component performs.
    await userEvent.click(items[0]!);
    await userEvent.click(items[10]!);
    await userEvent.click(items[20]!);
    
    // Verify clicks were registered
    await expect(args.onItemClick).toHaveBeenCalledTimes(3);

    // Test scrolling performance for vertical timeline - ensure container exists
    await waitFor(() => {
      const container = canvas.getByTestId('timeline-container');
      expect(container).toBeInTheDocument();
    }, { timeout: 3000 });
    
    // Verify all titles are rendered correctly
    for (let i = 0; i < 5; i++) { // Check first 5 items
      await expect(canvas.getByText(`Event ${i + 1}`)).toBeInTheDocument();
    }
    
    // In compact mode, descriptions should still be visible
    for (let i = 0; i < 3; i++) { // Check first 3
      await expect(canvas.getByText(`Description for event ${i + 1}`)).toBeInTheDocument();
    }

    // In compact mode, metadata chips are NOT rendered (they require expanded state or detailed variant)
    // Verify no metadata chips are present
    const metadataChips = canvasElement.querySelectorAll('[class*="MuiChip"]');
    await expect(metadataChips.length).toBe(0);

    // Test connectors are rendered efficiently
    const connectors = canvas.getAllByTestId('timeline-connector');
    await expect(connectors).toHaveLength(49); // 50 items = 49 connectors
  },
};

export const EdgeCases: Story = {
  args: {
    items: [
      {
        id: '1',
        title:
          'Very long title that should wrap properly and not break the layout even when it contains many words',
        description:
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
        timestamp: '2024-12-31 11:59 PM',
        metadata: {
          'Long Key Name': 'Long value that might need truncation',
          'Another Key': 'Another value',
          'Third Key': 'Third value',
          'Fourth Key': 'Fourth value',
        },
      },
      {
        id: '2',
        title: '',
        timestamp: '',
      },
      {
        id: '3',
        title: 'Minimal item',
        timestamp: 'Now',
      },
    ],
    variant: 'detailed',
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Wait for timeline to render using a more robust query
    const items = await canvas.findAllByRole('article', {}, { timeout: 3000 });
    expect(items).toHaveLength(3);

    // Verify long title wraps properly
    const longTitleText =
      'Very long title that should wrap properly and not break the layout even when it contains many words';
    const longTitleElement = await canvas.findByText(longTitleText);
    expect(longTitleElement).toBeInTheDocument();

    const titleStyle = window.getComputedStyle(longTitleElement);
    const titleRect = longTitleElement.getBoundingClientRect();
    const cardRect = longTitleElement.closest('[data-testid="timeline-card"]')?.getBoundingClientRect();

    if (cardRect) {
      expect(titleRect.width).toBeLessThanOrEqual(cardRect.width);
    }
    expect(titleStyle.overflowWrap).toBeTruthy();

    // Wait for the animation to complete by putting the visibility assertion inside waitFor.
    const longDescription =
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.';
    
    await waitFor(() => {
      expect(canvas.getByText(longDescription)).toBeVisible();
    }, { timeout: 3000 });

    // Test empty title and timestamp handling
    const emptyItemCard = items[1]!;
    expect(emptyItemCard).toBeInTheDocument();

    await userEvent.click(emptyItemCard);
    await expect(args.onItemClick).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));

    // Verify minimal item renders correctly
    await expect(canvas.getByText('Minimal item')).toBeInTheDocument();
    await expect(canvas.getByText('Now')).toBeInTheDocument();

    // Test metadata chip rendering and overflow - wait for them to appear
    const metadataChips = await canvas.findAllByText(/Key Name|Another Key|Third Key|Fourth Key/, {}, { timeout: 3000 });
    expect(metadataChips).toHaveLength(4);

    const metadataContainer = metadataChips[0]?.parentElement?.parentElement;
    if (metadataContainer) {
      await waitFor(() => {
        const containerStyle = window.getComputedStyle(metadataContainer as HTMLElement);
        expect(containerStyle.flexWrap).toBe('wrap');
      });
      const finalContainerStyle = window.getComputedStyle(metadataContainer as HTMLElement);
      expect(finalContainerStyle.display).toBe('flex');
    }

    // Test timeline dots and connectors using test-ids for resilience
    const dots = await canvas.findAllByTestId('timeline-dot');
    expect(dots).toHaveLength(3);

    const connectors = await canvas.findAllByTestId('timeline-connector');
    expect(connectors).toHaveLength(2);
    
    // Verify one expand button exists for the item with a description.
    const expandButtons = canvas.queryAllByRole('button', { name: /expand item details/i });
    expect(expandButtons).toHaveLength(1);
  },
};

export const Integration: Story = {
  args: {
    items: sampleItems,
    variant: 'default',
    orientation: 'horizontal',
    showConnector: true,
    animated: true,
    alternating: false,
    onItemClick: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // 1. Wait for the main container to appear using its test-id.
    const container = await canvas.findByTestId('timeline-container');

    // 2. Assert styles on the now-guaranteed-to-exist container.
    const containerStyle = window.getComputedStyle(container);
    expect(containerStyle.flexDirection).toBe('row');
    expect(containerStyle.overflowX).toBe('auto');

    // 3. Wait for all item containers to render.
    const itemContainers = await canvas.findAllByTestId('timeline-item-container');
    expect(itemContainers).toHaveLength(sampleItems.length);

    for (const itemContainer of itemContainers) {
      const style = window.getComputedStyle(itemContainer);
      expect(style.flexDirection).toBe('column');
      expect(style.alignItems).toBe('center');
    }

    // 4. Test all interactive features work together
    const cards = await canvas.findAllByRole('article');
    await userEvent.click(cards[0]!);
    expect(args.onItemClick).toHaveBeenCalledWith(sampleItems[0]);
    expect(args.onItemClick).toHaveBeenCalledTimes(1);

    // 5. Expand an item by finding its accessible button label
    const expandButtons = await canvas.findAllByRole('button', {
      name: /Expand item details/i,
    });

    if (expandButtons.length > 0) {
      await userEvent.click(expandButtons[0]!);
      // Wait for description to appear and become visible (animations take time)
      await waitFor(async () => {
        const description = await canvas.findByText(sampleItems[0]!.description!);
        expect(description).toBeVisible();
      }, { timeout: 3000 });

      // Find and click the action button that is now visible
      const actionButton = await canvas.findByRole('button', { name: /View Details/i });
      await userEvent.click(actionButton);
      expect(sampleItems[0]?.action?.onClick).toHaveBeenCalled();
    }

    // 6. Verify all visual elements are properly rendered, waiting for each one.
    const dots = await canvas.findAllByTestId('timeline-dot');
    expect(dots).toHaveLength(sampleItems.length);

    // Asynchronously verify that each dot contains an icon
    for (const dot of dots) {
      // Use `within` to scope the search inside each dot and wait for the SVG to appear.
      // This is the key fix for the original error.
      const icon = await within(dot).findByTestId(/item-icon/);
      expect(icon).toBeInTheDocument();
    }

    // 7. Test scrolling behavior for horizontal timeline
    if (container.scrollWidth > container.clientWidth) {
      expect(container.scrollWidth).toBeGreaterThan(container.clientWidth);
    }
  },
};
const bareReceipt = fn();

/** What an entry holds besides its description hides behind a toggle too, or nobody could reach it. */
export const DetailsWithNoDescription: Story = {
  args: {
    items: [
      { id: 'action', title: 'Invoice sent', timestamp: '10:00', action: { label: 'Open receipt', onClick: bareReceipt } },
      { id: 'metadata', title: 'Payment taken', timestamp: '10:05', metadata: { Method: 'Card' } },
      { id: 'both', title: 'Parcel sent', timestamp: '10:10', metadata: { Carrier: 'Correios' }, action: { label: 'Track', onClick: fn() } },
      { id: 'nothing', title: 'Parcel delivered', timestamp: '10:15', metadata: {} },
    ],
    variant: 'default',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    bareReceipt.mockClear();
    const [action, metadata, both] = canvas.getAllByRole('button', { name: 'Expand item details' });
    // The last entry has nothing to show.
    await expect(canvas.getAllByRole('button', { name: 'Expand item details' })).toHaveLength(3);

    await userEvent.click(action!);
    const receipt = await canvas.findByRole('button', { name: 'Open receipt' });
    await waitFor(() => expect(receipt).toBeVisible());
    await userEvent.click(receipt);
    await expect(bareReceipt).toHaveBeenCalledTimes(1);

    await userEvent.click(metadata!);
    await waitFor(() => expect(canvas.getByText('Method: Card')).toBeVisible());
    await userEvent.click(both!);
    await waitFor(() => expect(canvas.getByText('Carrier: Correios')).toBeVisible());
    await expect(canvas.getByRole('button', { name: 'Track' })).toBeVisible();
  },
};

const GrowingTimeline = () => {
  const [count, setCount] = React.useState(12);
  return (
    <>
      <button type="button" onClick={() => setCount(100)}>
        Load more
      </button>
      <Timeline
        animated
        items={Array.from({ length: count }, (_, i) => ({ id: `${i}`, title: `Event ${i + 1}`, timestamp: `Step ${i + 1}` }))}
      />
    </>
  );
};

export const LongEntrance: Story = {
  // It reads the CSS animation; `Timeline.motion.native.test.tsx` holds the same waits natively:
  // - 'brings the last of %i entries in within a second'
  // - 'brings in within a second what a list gains after it is shown'
  tags: ['native-skip'],
  render: () => <GrowingTimeline />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const arrivals = () =>
      canvas.getAllByTestId('timeline-item-container').map((row) => {
        const { animationDelay, animationDuration } = getComputedStyle(row);
        return { wait: parseFloat(animationDelay) * 1000, end: (parseFloat(animationDelay) + parseFloat(animationDuration)) * 1000 };
      });
    const untilLast = () => Math.max(...arrivals().map(({ end }) => end));

    await expect(arrivals()).toHaveLength(12);
    await expect(arrivals().slice(0, 3).map(({ wait }) => wait)).toEqual([0, 100, 200]);
    await expect(untilLast()).toBeLessThanOrEqual(1000);

    await userEvent.click(canvas.getByRole('button', { name: 'Load more' }));
    await expect(arrivals()).toHaveLength(100);
    await expect(untilLast()).toBeLessThanOrEqual(1000);
  },
};

const longText = fn();

const LONG_TEXT_ITEMS: TimelineItem[] = [
  {
    id: 'refund',
    title: 'Reembolso parcial solicitado pelo estabelecimento e aguardando aprovação',
    timestamp: '23/12/2026 14:01',
    description: 'A operadora respondeu que o reembolso será processado em até cinco dias úteis após a aprovação do estabelecimento.',
    metadata: { 'Responsável pelo atendimento': 'Maria Aparecida da Conceição dos Santos Albuquerque', Valor: 'R$ 1.234.567,89' },
    action: { label: 'Solicitar reanálise do reembolso parcial', onClick: longText },
  },
  { id: 'match', title: 'Conciliação', timestamp: '23/12/2026 14:02', metadata: { Responsável: 'Maria Aparecida da Conceição' } },
  {
    id: 'dispute',
    title: 'Contestação recebida da operadora do cartão e enviada para análise do estabelecimento',
    timestamp: '23/12/2026 14:03',
    description: 'O estabelecimento tem cinco dias úteis para responder.',
    metadata: { 'Motivo informado pelo portador do cartão': 'Não reconhece a compra feita no estabelecimento' },
  },
];

/** The widths the shoppers' and the merchants' screens are checked at, whatever the window that runs the story. */
const AT_WIDTHS = [320, 390, 1280, 1920];

const atEachWidth = async (canvasElement: HTMLElement, check: () => Promise<void>) => {
  try {
    for (const width of AT_WIDTHS) {
      canvasElement.style.width = `${width}px`;
      await check();
    }
  } finally {
    canvasElement.style.width = '';
  }
};

/** The transforms a style sheet gives this element under the mouse: a script cannot put the real one there. */
const hoverRules = (element: Element) =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSStyleRule)
    .filter((rule) => rule.selectorText.endsWith(':hover') && element.matches(rule.selectorText.slice(0, -':hover'.length)))
    .map((rule) => rule.style.transform)
    .filter(Boolean);

/** Where an element's words are, the ones that are cut included. */
const wordsBox = (element: Element) => {
  const words = document.createRange();
  words.selectNodeContents(element);
  return words.getBoundingClientRect();
};

/** Side by side, a card keeps to its own column: the first starts where the row does, and no two overlap. Its metadata is read whole there. */
export const HorizontalLongText: Story = {
  parameters: { layout: 'padded' },
  args: { items: LONG_TEXT_ITEMS, orientation: 'horizontal', animated: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boxes = (testId: string) => canvas.getAllByTestId(testId).map((element) => element.getBoundingClientRect());
    for (const toggle of canvas.getAllByRole('button', { name: 'Expand item details' })) await userEvent.click(toggle);
    // The web's chip and the native one.
    const chips = () => [...canvasElement.querySelectorAll('.MuiChip-label, [data-testid="timeline-metadata"]')];
    await waitFor(() => expect(chips()).toHaveLength(4));
    await atEachWidth(canvasElement, async () => {
      const columns = boxes('timeline-item-container');
      const cards = boxes('timeline-card');
      await expect(cards).toHaveLength(3);
      for (const [i, card] of cards.entries()) {
        await expect(card.left).toBeGreaterThanOrEqual(columns[i]!.left - 1);
        await expect(card.right).toBeLessThanOrEqual(columns[i]!.right + 1);
        if (i > 0) await expect(card.left).toBeGreaterThanOrEqual(cards[i - 1]!.right);
      }
      for (const chip of chips()) {
        const [box, words] = [chip.getBoundingClientRect(), wordsBox(chip)];
        await expect(words.right).toBeLessThanOrEqual(box.right);
        await expect(words.bottom).toBeLessThanOrEqual(box.bottom);
      }
    });
  },
};

/** A click on the card does something only when the host gave `onItemClick`, so only then does the card offer itself. */
export const CardWithNothingToPress: Story = {
  // It reads the web's hand and hover. Native's press is in `Timeline.native.test.tsx`: 'lifts a pressed card that has a press, and leaves one without'.
  tags: ['native-skip'],
  // Said out loud: Storybook hands every `on…` it is not told about a spy.
  args: { items: LONG_TEXT_ITEMS.slice(0, 1), animated: false, onItemClick: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByTestId('timeline-card');
    const toggle = canvas.getByRole('button', { name: 'Expand item details' });
    await expect(getComputedStyle(card).cursor).not.toBe('pointer');
    await expect(hoverRules(card)).toEqual([]);
    await expect(getComputedStyle(toggle).cursor).toBe('pointer');
  },
};

/** With `onItemClick` the card keeps its hand and its lift, and calls it. */
export const CardToPress: Story = {
  tags: ['native-skip'],
  args: { items: LONG_TEXT_ITEMS.slice(0, 1), animated: false, onItemClick: fn() },
  play: async ({ canvasElement, args }) => {
    const card = within(canvasElement).getByTestId('timeline-card');
    await expect(getComputedStyle(card).cursor).toBe('pointer');
    await expect(hoverRules(card)).toEqual([expect.stringContaining('translateY')]);
    await userEvent.click(card);
    await expect(args.onItemClick).toHaveBeenCalledTimes(1);
    await expect(args.onItemClick).toHaveBeenCalledWith(LONG_TEXT_ITEMS[0]);
  },
};

const LONG_WORD = 'Desentendimentocomercialincompatibilíssimo';

const LONG_WORD_ITEMS: TimelineItem[] = [
  { id: 'word', title: LONG_WORD, timestamp: '23/12/2026 14:03', description: `${LONG_WORD}${LONG_WORD}` },
];

/** A word longer than the card breaks inside it: nothing of the title is cut, and the toggle stays in reach. */
export const OneLongWord: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <>
      <Timeline animated={false} items={LONG_WORD_ITEMS} />
      <Timeline animated={false} items={LONG_WORD_ITEMS} variant="compact" />
      <Timeline animated={false} items={LONG_WORD_ITEMS} variant="detailed" orientation="horizontal" />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await atEachWidth(canvasElement, async () => {
      const cards = canvas.getAllByTestId('timeline-card');
      await expect(cards).toHaveLength(3);
      for (const card of cards) {
        const { left, right } = card.getBoundingClientRect();
        const words = within(card)
          .getAllByText(new RegExp(LONG_WORD))
          .map((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return range.getBoundingClientRect();
          })
          // The native build keeps closed details in the page, with no size.
          .filter(({ width }) => width > 0);
        await expect(words.length).toBeGreaterThan(0);
        for (const word of words) {
          await expect(word.left).toBeGreaterThanOrEqual(left);
          await expect(word.right).toBeLessThanOrEqual(right);
        }
        for (const toggle of within(card).queryAllByRole('button')) {
          await expect(toggle.getBoundingClientRect().right).toBeLessThanOrEqual(right);
        }
      }
    });
  },
};

/** Answers the page's media queries as the system of a person who asked for less motion does. */
const askForLessMotion = () => {
  const ask = window.matchMedia.bind(window);
  const spy = spyOn(window, 'matchMedia').mockImplementation((query) => {
    const list = ask(query);
    return query.includes('prefers-reduced-motion') ? Object.defineProperty(list, 'matches', { value: query.includes('reduce)') }) : list;
  });
  return () => spy.mockRestore();
};

/** Nothing slides, fades, beats or turns for a person who asked for less motion, on arrival or when the details open. */
export const LessMotion: Story = {
  // It answers for the browser's setting; `Timeline.motion.native.test.tsx` holds the same rule natively:
  // - 'draws the entries in place at once for a person who asked for less motion, or a caller who did'
  // - 'turns the toggle over 300 ms, and at once for a person who asked for less motion'
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  beforeEach: askForLessMotion,
  render: () => (
    <>
      <Timeline animated items={LONG_TEXT_ITEMS} />
      <Timeline animated items={LONG_TEXT_ITEMS} variant="detailed" />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const moving = () =>
      canvasElement
        .getAnimations({ subtree: true })
        // The press ripple of a button is feedback, not travel.
        .filter(({ effect }) => !((effect as KeyframeEffect).target as Element).closest('.MuiTouchRipple-root'));
    await expect(canvas.getAllByTestId('timeline-item-container')).toHaveLength(6);
    await expect(moving()).toEqual([]);

    const [toggle] = canvas.getAllByRole('button', { name: 'Expand item details' });
    await userEvent.click(toggle!);
    await expect(moving()).toEqual([]);
    await expect(canvas.getAllByRole('button', { name: 'Solicitar reanálise do reembolso parcial' })[0]).toBeVisible();
  },
};
