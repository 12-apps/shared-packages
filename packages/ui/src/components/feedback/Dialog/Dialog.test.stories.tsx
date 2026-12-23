/* eslint-env browser */
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, fireEvent, fn,userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../test-utils/must';

import { Dialog, DialogActions,DialogContent, DialogHeader } from './Dialog';

const meta: Meta<typeof Dialog> = {
  title: 'Overlays/Dialog/Tests',
  component: Dialog,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
    docs: {
      description: {
        component:
          'Comprehensive test suite for the Dialog component covering interactions, accessibility, visual states, performance, and edge cases.',
      },
    },
  },
  tags: ['autodocs', 'test', 'component:Dialog'],
};

export default meta;

// A `DialogActions` button this wrapper re-targets to its own `handleClose`.
interface ClonableButtonProps {
  'data-testid'?: string;
  onClick?: () => void;
}

// Test wrapper component
interface TestDialogWrapperProps {
  children: React.ReactNode;
  onOpen?: () => void;
  onClose?: () => void;
  [key: string]: unknown;
}
// Most stories drive `Dialog` through `TestDialogWrapper` below, whose props
// add `onOpen` (fired when its own button opens the dialog) — `DialogProps`
// has no such prop. Naming its props type directly (rather than
// `StoryObj<typeof meta>`, which only knows `DialogProps`) types `args` to
// match what those stories actually pass; the few stories that drive
// `<Dialog>` directly set no `args`, so the wider type costs them nothing.
// One name (`Story`), not two: `scripts/native-parity.mjs` counts native
// shared-story coverage by matching the literal `: Story` annotation, so a
// second type name here would silently drop stories from that ledger.
type Story = StoryObj<TestDialogWrapperProps>;

const TestDialogWrapper = ({
  children,
  onOpen = fn(),
  onClose = fn(),
  ...args
}: TestDialogWrapperProps) => {
  const [open, setOpen] = useState(false);

  const handleOpen = () => {
    setOpen(true);
    onOpen();
  };

  const handleClose = () => {
    setOpen(false);
    onClose();
  };

  return (
    <Box>
      <Button variant="contained" onClick={handleOpen} data-testid="open-dialog-button">
        Open Dialog
      </Button>
      <Dialog {...args} open={open} onClose={handleClose}>
        {React.Children.map(children, (child) => {
          if (
            React.isValidElement<{ children?: React.ReactNode }>(child) &&
            child.type === DialogActions
          ) {
            // Clone DialogActions and add onClick handlers to buttons
            return React.cloneElement(
              child,
              {},
              React.Children.map(child.props.children, (button) => {
                if (
                  React.isValidElement<ClonableButtonProps>(button) &&
                  (button.props['data-testid'] === 'cancel-button' ||
                    button.props['data-testid'] === 'close-modal-button' ||
                    button.props['data-testid'] === 'force-close-button')
                ) {
                  return React.cloneElement(button, { onClick: handleClose });
                }
                return button;
              }),
            );
          }
          return child;
        })}
      </Dialog>
    </Box>
  );
};

// 1. Basic Interaction Tests
export const BasicInteraction: Story = {
  name: '🧪 Basic Interaction Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader
        title="Basic Interaction Dialog"
        subtitle="Test basic user interactions"
        data-testid="dialog-header"
      />
      <DialogContent data-testid="dialog-content">
        <Typography>Test content for basic interactions.</Typography>
      </DialogContent>
      <DialogActions data-testid="dialog-actions">
        <Button data-testid="cancel-button">Cancel</Button>
        <Button variant="contained" data-testid="confirm-button">
          Confirm
        </Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    onOpen: fn(),
    onClose: fn(),
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Initial render verification', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await expect(openButton).toBeInTheDocument();
      await expect(openButton).toHaveTextContent('Open Dialog');
    });

    await step('Open dialog interaction', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(
        async () => {
          // MUI Dialog renders in a portal outside the component tree
          const dialog = document.querySelector('[role="dialog"]');
          await expect(dialog).toBeInTheDocument();
        },
        { timeout: 3000 },
      );

      await expect(args.onOpen).toHaveBeenCalledTimes(1);
    });

    await step('Dialog content verification', async () => {
      // Query within document since dialog is in a portal
      const dialogTitle = within(document.body).getByText('Basic Interaction Dialog');
      const dialogSubtitle = within(document.body).getByText('Test basic user interactions');
      const dialogContent = within(document.body).getByText('Test content for basic interactions.');

      await expect(dialogTitle).toBeInTheDocument();
      await expect(dialogSubtitle).toBeInTheDocument();
      await expect(dialogContent).toBeInTheDocument();
    });

    await step('Close dialog interaction', async () => {
      const cancelButton = within(document.body).getByTestId('cancel-button');
      await userEvent.click(cancelButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).not.toBeInTheDocument();
      });
    });
  },
};

// 2. Keyboard Navigation Test
export const KeyboardNavigation: Story = {
  name: '⌨️ Keyboard Navigation Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader title="Keyboard Navigation Test" subtitle="Test keyboard accessibility" />
      <DialogContent>
        <Typography paragraph>Test keyboard navigation and focus management.</Typography>
        <Button data-testid="first-focusable">First Button</Button>
        <Button data-testid="second-focusable" sx={{ ml: 1 }}>
          Second Button
        </Button>
      </DialogContent>
      <DialogActions>
        <Button data-testid="cancel-action">Cancel</Button>
        <Button variant="contained" data-testid="confirm-action">
          Confirm
        </Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    onOpen: fn(),
    onClose: fn(),
  },
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'aria-required-attr', enabled: true },
          { id: 'aria-roles', enabled: true },
          { id: 'aria-valid-attr-value', enabled: true },
          { id: 'button-name', enabled: true },
          { id: 'duplicate-id', enabled: true },
          { id: 'label', enabled: true },
        ],
      },
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for keyboard testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Tab navigation forward', async () => {
      // First focusable element should be the first button
      const firstButton = within(document.body).getByTestId('first-focusable');
      await userEvent.click(firstButton);
      await waitFor(() => expect(firstButton).toHaveFocus());

      // Tab to next element
      await userEvent.tab();
      const secondButton = within(document.body).getByTestId('second-focusable');
      await waitFor(() => expect(secondButton).toHaveFocus());

      // Continue tabbing to action buttons
      await userEvent.tab();
      const cancelButton = within(document.body).getByTestId('cancel-action');
      await waitFor(() => expect(cancelButton).toHaveFocus());
    });

    await step('Tab navigation backward', async () => {
      await userEvent.tab({ shift: true });
      const secondButton = within(document.body).getByTestId('second-focusable');
      await waitFor(() => expect(secondButton).toHaveFocus());
    });

    await step('Escape key handling', async () => {
      await userEvent.keyboard('{Escape}');

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).not.toBeInTheDocument();
      });
    });
  },
};

// 3. Screen Reader Test
export const ScreenReaderTest: Story = {
  name: '🔊 Screen Reader Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader
        title="Screen Reader Test Dialog"
        subtitle="Testing ARIA attributes and labels"
      />
      <DialogContent>
        <Typography>
          This dialog tests screen reader compatibility with proper ARIA attributes.
        </Typography>
        <Typography id="description-text">
          Additional description text that should be referenced by aria-describedby.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button aria-label="Cancel dialog">Cancel</Button>
        <Button variant="contained" aria-label="Confirm action">
          Confirm
        </Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for ARIA testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Verify dialog role and attributes', async () => {
      const dialog = document.querySelector('[role="dialog"]');
      await expect(dialog).toBeInTheDocument();
      await expect(dialog).toHaveAttribute('role', 'dialog');
    });

    await step('Verify ARIA labels on buttons', async () => {
      const cancelButton = within(document.body).getByLabelText('Cancel dialog');
      const confirmButton = within(document.body).getByLabelText('Confirm action');

      await expect(cancelButton).toBeInTheDocument();
      await expect(confirmButton).toBeInTheDocument();
      await expect(confirmButton).toHaveAttribute('aria-label', 'Confirm action');
    });

    await step('Verify dialog controls accessibility', async () => {
      // Verify action buttons have proper ARIA attributes
      const cancelButton = within(document.body).getByLabelText('Cancel dialog');
      const confirmButton = within(document.body).getByLabelText('Confirm action');
      await expect(cancelButton).toBeInTheDocument();
      await expect(confirmButton).toBeInTheDocument();
    });
  },
};

// 4. Focus Management Test
export const FocusManagement: Story = {
  /*
   * On open, the web `Dialog` moves focus to the first tabbable descendant of
   * the `role="dialog"` paper — or the paper itself when it holds nothing
   * focusable — never to `.MuiDialog-container`, which wraps and so sits
   * OUTSIDE it (FUT-2696; see `Dialog.focus.ts`).
   *
   * Tried un-skipped and measured: react-native-web's `Modal` does trap and
   * restore focus, but on open the focused node is NOT inside the element
   * carrying `role="dialog"` — the trap's sentinels and the focused content
   * wrapper sit outside it, so `modal.contains(document.activeElement)` is
   * false there. The whole story hangs off that containment, so it stays
   * web-only.
   */
  tags: ['native-skip'],
  name: '🎯 Focus Management Test',
  render: (args) => (
    <Box>
      <Button data-testid="trigger-button">Trigger Button</Button>
      <TestDialogWrapper {...args}>
        <DialogHeader title="Focus Management Test" subtitle="Testing focus trap and restoration" />
        <DialogContent>
          <Button data-testid="first-modal-element">First Element</Button>
          <Button data-testid="second-modal-element" sx={{ ml: 1 }}>
            Second Element
          </Button>
        </DialogContent>
        <DialogActions>
          <Button data-testid="close-modal-button">Close</Button>
        </DialogActions>
      </TestDialogWrapper>
    </Box>
  ),
  args: {
    variant: 'default',
    size: 'md',
    onOpen: fn(),
    onClose: fn(),
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Focus initial trigger button', async () => {
      const triggerButton = canvas.getByTestId('trigger-button');
      await userEvent.click(triggerButton);
      await waitFor(() => expect(triggerButton).toHaveFocus());
    });

    await step('Open modal and verify focus management', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });

      // Opening the dialog moves focus off the page behind it and into the
      // dialog itself — the element carrying `role="dialog"`, not MUI's
      // `.MuiDialog-container` wrapper around it (FUT-2696).
      await waitFor(() => {
        expect(within(document.body).getByTestId('first-modal-element')).toBeInTheDocument();
        const modal = document.querySelector('[role="dialog"]');
        expect(modal).toBeInTheDocument();
        expect(modal?.contains(document.activeElement)).toBe(true);
        expect(canvas.getByTestId('open-dialog-button')).not.toHaveFocus();
      });
    });

    await step('Test focus trap within modal', async () => {
      const firstElement = within(document.body).getByTestId('first-modal-element');
      const secondElement = within(document.body).getByTestId('second-modal-element');
      const closeModalButton = within(document.body).getByTestId('close-modal-button');

      // Focus first element explicitly
      await userEvent.click(firstElement);
      await waitFor(() => expect(firstElement).toHaveFocus());

      // Tab to next element
      await userEvent.tab();
      await waitFor(() => expect(secondElement).toHaveFocus());

      // Tab to close button
      await userEvent.tab();
      await waitFor(() => expect(closeModalButton).toHaveFocus());

      // Tab should cycle back (focus trap) - verify focus is managed
      await userEvent.tab();
      await waitFor(() => {
        const focusedElement = document.activeElement;
        expect(focusedElement).toBeTruthy();
        // Focus should be on one of the dialog elements
        const isInDialog =
          focusedElement &&
          (focusedElement === firstElement ||
            focusedElement === secondElement ||
            focusedElement === closeModalButton);
        expect(isInDialog).toBe(true);
      });
    });

    await step('Close modal and verify focus restoration', async () => {
      const closeModalButton = within(document.body).getByTestId('close-modal-button');
      await userEvent.click(closeModalButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).not.toBeInTheDocument();
      });

      // Focus should return to the open button
      const openButton = canvas.getByTestId('open-dialog-button');
      await waitFor(() => expect(openButton).toHaveFocus());
    });
  },
};

// 5. Visual States Test
export const VisualStates: Story = {
  name: '👁️ Visual States Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader
        title="Visual States Test"
        subtitle="Testing different visual states and variants"
      />
      <DialogContent data-testid="dialog-content">
        <Typography>Testing visual states and styling.</Typography>
        <Button data-testid="interactive-element">Interactive Element</Button>
      </DialogContent>
      <DialogActions>
        <Button disabled data-testid="disabled-button">
          Disabled
        </Button>
        <Button variant="contained" data-testid="active-button">
          Active
        </Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'glass',
    size: 'md',
    glow: true,
    gradient: true,
    borderRadius: 'lg',
    onOpen: fn(),
    onClose: fn(),
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for visual testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Verify glass variant styling', async () => {
      const dialog = document.querySelector('[role="dialog"]');

      // Dialog should have glass morphism styles
      await expect(dialog).toBeInTheDocument();
    });

    await step('Test hover interactions', async () => {
      const interactiveElement = within(document.body).getByTestId('interactive-element');

      await userEvent.hover(interactiveElement);
      await expect(interactiveElement).toHaveClass('MuiButton-root');

      await userEvent.unhover(interactiveElement);
    });

    await step('Test disabled state', async () => {
      const disabledButton = within(document.body).getByTestId('disabled-button');
      await expect(disabledButton).toBeDisabled();

      // Verify disabled button has proper styling and cannot receive focus
      const computedStyle = window.getComputedStyle(disabledButton);
      await expect(computedStyle.pointerEvents).toBe('none');
      await expect(disabledButton).toBeDisabled();
    });

    await step('Test active button state', async () => {
      const activeButton = within(document.body).getByTestId('active-button');
      await expect(activeButton).not.toBeDisabled();
      await expect(activeButton).toHaveClass('MuiButton-contained');
    });
  },
};

// 6. Performance Test
export const PerformanceTest: Story = {
  name: '⚡ Performance Test',
  render: (args) => {
    const items = Array.from({ length: 100 }, (_, i) => ({
      id: i,
      name: `Item ${i + 1}`,
    }));

    return (
      <TestDialogWrapper {...args}>
        <DialogHeader title="Performance Test Dialog" subtitle="Testing with large content" />
        <DialogContent data-testid="performance-content">
          <Box sx={{ maxHeight: 400, overflow: 'auto' }} data-testid="scroll-container">
            {items.map((item) => (
              <Typography key={item.id} data-testid={`item-${item.id}`}>
                {item.name}
              </Typography>
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button>Close</Button>
        </DialogActions>
      </TestDialogWrapper>
    );
  },
  args: {
    variant: 'default',
    size: 'lg',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for performance testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');

      const startTime = window.performance.now();
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });

      const endTime = window.performance.now();
      const renderTime = endTime - startTime;

      // console.log(`Dialog open time: ${renderTime}ms`);
      // Reasonable render time for dialog open
      await expect(renderTime).toBeLessThan(500);
    });

    await step('Test scroll performance', async () => {
      const scrollContainer = within(document.body).getByTestId('scroll-container');

      // Scrolling is what this step is about, so it has to move the container.
      // What it must not do is assert a particular offset, which depends on the
      // viewport the story renders in.
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject under test is scrolling itself
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
      fireEvent.scroll(scrollContainer);

      // Asserted on what is rendered rather than on an offset: the list is not
      // virtualised, so scrolling must leave every item mounted.
      await waitFor(() => {
        expect(within(document.body).getAllByTestId(/item-\d+/).length).toBeGreaterThan(0);
      });
    });

    await step('Measure item render performance', async () => {
      const items = within(document.body).getAllByTestId(/item-\d+/);
      await expect(items).toHaveLength(100);

      // All items should be rendered efficiently
      const startTime = window.performance.now();
      items.forEach((item) => {
        expect(item).toBeInTheDocument();
      });
      const endTime = window.performance.now();

      const measureTime = endTime - startTime;
      // console.log(`Item measurement time: ${measureTime}ms`);
      await expect(measureTime).toBeLessThan(100);
    });
  },
};

// 7. Edge Cases Test
export const EdgeCases: Story = {
  name: '🔧 Edge Cases Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader
        title="Edge Cases Test Dialog with Very Long Title That Should Handle Overflow Gracefully"
        subtitle="This is a very long subtitle that tests how the dialog handles overflow content and maintains proper layout and accessibility standards"
        showCloseButton={args.showCloseButton as boolean | undefined}
      />
      <DialogContent data-testid="edge-case-content">
        <Typography data-testid="long-text">
          This is a very long piece of text that should test how the dialog handles content overflow
          and text wrapping. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod
          tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud
          exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure
          dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
        </Typography>
        <Box data-testid="empty-state" sx={{ display: 'none' }}>
          <Typography>No data available</Typography>
        </Box>
      </DialogContent>
      <DialogActions data-testid="edge-case-actions">
        <Button>Very Long Button Text That Tests Overflow</Button>
        <Button variant="contained">OK</Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    showCloseButton: true,
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for edge case testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Test long title handling', async () => {
      const longTitle = within(document.body).getByText(
        /Edge Cases Test Dialog with Very Long Title/,
      );
      await expect(longTitle).toBeInTheDocument();

      // Title should be visible and not cause layout issues
      const titleElement = longTitle.closest('[class*="MuiDialogTitle"]');
      if (titleElement) {
        const computedStyle = window.getComputedStyle(titleElement);
        await expect(computedStyle.overflow).toBeDefined();
      }
    });

    await step('Test long content text wrapping', async () => {
      const longText = within(document.body).getByTestId('long-text');
      await expect(longText).toBeInTheDocument();

      const computedStyle = window.getComputedStyle(longText);
      // Text should wrap properly - check that it's not 'nowrap'
      await expect(computedStyle.wordWrap).not.toBe('nowrap');
      await expect(computedStyle.overflowWrap).toBeDefined();
    });

    await step('Test dialog responsiveness', async () => {
      const dialog = document.querySelector('[role="dialog"]');
      const dialogContent = within(document.body).getByTestId('edge-case-content');

      await expect(dialog).toBeInTheDocument();
      await expect(dialogContent).toBeInTheDocument();

      // Dialog should maintain proper dimensions
      const dialogRect = must(dialog).getBoundingClientRect();
      await expect(dialogRect.width).toBeGreaterThan(0);
      await expect(dialogRect.height).toBeGreaterThan(0);
    });

    await step('Test button overflow handling', async () => {
      const longButton = within(document.body).getByText(
        'Very Long Button Text That Tests Overflow',
      );
      await expect(longButton).toBeInTheDocument();

      // Button should be clickable despite long text
      await userEvent.hover(longButton);
      await userEvent.click(longButton);
    });
  },
};

// 8. Persistent Dialog Test
export const PersistentDialogTest: Story = {
  name: '🔒 Persistent Dialog Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader
        title="Persistent Dialog"
        subtitle="Cannot be closed by backdrop or escape"
        showCloseButton={false}
      />
      <DialogContent>
        <Typography>
          This dialog is persistent and cannot be closed by clicking the backdrop or pressing the
          Escape key. It must be closed using the action buttons.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button color="error" data-testid="force-close-button">
          Force Close
        </Button>
        <Button variant="contained">Confirm</Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    persistent: true,
    backdrop: true,
    onOpen: fn(),
    onClose: fn(),
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open persistent dialog', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Test escape key does not close persistent dialog', async () => {
      await userEvent.keyboard('{Escape}');

      // Wait a moment and verify dialog is still open
      await new Promise((resolve) => window.setTimeout(resolve, 100));
      const dialog = document.querySelector('[role="dialog"]');
      await expect(dialog).toBeInTheDocument();
    });

    await step('Test backdrop click does not close persistent dialog', async () => {
      const backdrop = document.querySelector('.MuiBackdrop-root');
      if (backdrop) {
        await userEvent.click(backdrop);

        // Wait a moment and verify dialog is still open
        await new Promise((resolve) => window.setTimeout(resolve, 100));
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      }
    });

    await step('Test dialog cannot be closed by backdrop', async () => {
      // The header has to be there for its lack of a close button to mean
      // anything — otherwise this passes just as well when the dialog failed to
      // render at all.
      const dialogHeader = document.querySelector('[data-testid="dialog-title"]');
      await expect(dialogHeader).toBeInTheDocument();
      await expect(dialogHeader?.querySelector('[aria-label="close"]')).toBeNull();
    });

    await step('Test dialog can only be closed via action buttons', async () => {
      const forceCloseButton = within(document.body).getByTestId('force-close-button');
      await userEvent.click(forceCloseButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).not.toBeInTheDocument();
      });
    });
  },
};

// 9. Responsive Design Test
export const ResponsiveDesign: Story = {
  name: '📱 Responsive Design Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader title="Responsive Design Test" subtitle="Testing dialog responsiveness" />
      <DialogContent>
        <Typography>
          This dialog should adapt to different screen sizes and maintain proper layout on mobile,
          tablet, and desktop viewports.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button>Cancel</Button>
        <Button variant="contained">Confirm</Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    onOpen: fn(),
    onClose: fn(),
  },
  globals: { viewport: { value: 'xxs', isRotated: false } },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog on mobile viewport', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Test mobile dialog layout', async () => {
      const dialog = document.querySelector('[role="dialog"]');
      const dialogRect = must(dialog).getBoundingClientRect();

      // Measured against the body, which is the box the dialog is actually laid
      // out in — window.innerWidth includes any scrollbar, so the same dialog
      // scores differently depending on whether the page happens to scroll. The
      // viewport is fixed for this story by its own `mobile1` parameter above,
      // which the rule cannot see from here.
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- viewport pinned by the story's mobile1 parameter
      const widthRatio = dialogRect.width / document.body.clientWidth;
      await expect(widthRatio).toBeGreaterThan(0.5); // Dialog should take at least 50% of width
    });
  },
};

// 10. Theme Variations Test
export const ThemeVariations: Story = {
  name: '🎨 Theme Variations Test',
  render: (args) => (
    <TestDialogWrapper {...args}>
      <DialogHeader title="Theme Variations Test" subtitle="Testing dark and light themes" />
      <DialogContent>
        <Typography>
          This dialog should display correctly in both light and dark themes, maintaining proper
          contrast and readability.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button>Cancel</Button>
        <Button variant="contained">Confirm</Button>
      </DialogActions>
    </TestDialogWrapper>
  ),
  args: {
    variant: 'default',
    size: 'md',
    onOpen: fn(),
    onClose: fn(),
  },
  parameters: {
    backgrounds: {
      default: 'dark',
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog for theme testing', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Verify theme-aware styling', async () => {
      const dialog = document.querySelector('[role="dialog"]');
      const computedStyle = window.getComputedStyle(must(dialog));

      // Dialog should have proper background color
      await expect(computedStyle.backgroundColor).toBeDefined();
      await expect(computedStyle.color).toBeDefined();
    });
  },
};

// 11. Integration Test
export const Integration: Story = {
  name: '🔗 Integration Test',
  render: (args) => {
    const [nestedOpen, setNestedOpen] = useState(false);

    return (
      <TestDialogWrapper {...args}>
        <DialogHeader title="Integration Test" subtitle="Testing dialog with other components" />
        <DialogContent>
          <Typography paragraph>
            This test verifies dialog integration with other components like nested dialogs, form
            elements, and complex interactions.
          </Typography>
          <Button
            variant="outlined"
            onClick={() => setNestedOpen(true)}
            data-testid="open-nested-dialog"
          >
            Open Nested Dialog
          </Button>
          <Dialog open={nestedOpen} onClose={() => setNestedOpen(false)} size="sm">
            <DialogHeader title="Nested Dialog" />
            <DialogContent>
              <Typography>This is a nested dialog for testing integration.</Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setNestedOpen(false)} data-testid="close-nested-dialog">
                Close Nested
              </Button>
            </DialogActions>
          </Dialog>
        </DialogContent>
        <DialogActions>
          <Button>Cancel</Button>
          <Button variant="contained">Confirm</Button>
        </DialogActions>
      </TestDialogWrapper>
    );
  },
  args: {
    variant: 'default',
    size: 'lg',
    onOpen: fn(),
    onClose: fn(),
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open main dialog', async () => {
      const openButton = canvas.getByTestId('open-dialog-button');
      await userEvent.click(openButton);

      await waitFor(async () => {
        const dialog = document.querySelector('[role="dialog"]');
        await expect(dialog).toBeInTheDocument();
      });
    });

    await step('Test nested dialog functionality', async () => {
      const openNestedButton = within(document.body).getByTestId('open-nested-dialog');
      await userEvent.click(openNestedButton);

      // The nested dialog's OWN content, not a count of `[role="dialog"]`:
      // react-native-web gives that role to the top-most `Modal` only, so two
      // stacked dialogs count as one there. What the step is really about —
      // that a second dialog opens over the first and closes again — is the
      // same assertion on both renderers, and a stronger one.
      const closeNestedButton = await waitFor(() =>
        within(document.body).getByTestId('close-nested-dialog'),
      );
      await expect(closeNestedButton).toBeInTheDocument();

      await userEvent.click(closeNestedButton);

      await waitFor(async () => {
        await expect(within(document.body).queryAllByTestId('close-nested-dialog')).toHaveLength(0);
      });
    });

    await step('Verify main dialog still functional', async () => {
      // react-native-web hands `role="dialog"` to the top-most `Modal` only, and
      // gives it back to the one beneath in a later commit than the one that
      // unmounts the nested content (the closing `Modal`'s `onDismiss` effect
      // re-activates it). Poll for the role instead of reading it right after
      // the nested dialog's content disappears.
      await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeInTheDocument());

      const dialogTitle = within(document.body).getByText('Integration Test');
      await expect(dialogTitle).toBeInTheDocument();
    });
  },
};

/**
 * The drawer variant is actually drawn. Its look used to sit on a Box inside
 * MUI's Drawer, absolutely positioned: the Drawer's paper had no in-flow
 * content, collapsed to 0px wide, and its overflow clipped the whole panel —
 * opening a drawer dialog showed a dimmed page and nothing else. Its leading
 * corners are the theme radius (they were written '16pxpx', which the browser
 * dropped).
 */
export const DrawerIsDrawn: Story = {
  // DOM-only: it measures MUI's web Drawer paper, which the native Dialog does not render.
  tags: ['native-skip'],
  render: () => (
    <Dialog open variant="drawer" size="sm" onClose={fn()} dataTestId="drawer-dialog">
      <DialogHeader title="Drawer Dialog" subtitle="Slide-in panel" />
      <DialogContent>
        <Typography>Content</Typography>
      </DialogContent>
    </Dialog>
  ),
  play: async () => {
    const body = within(globalThis.document.body);
    const title = await body.findByText('Drawer Dialog');
    const paper = title.closest('.MuiDrawer-paper');
    await expect(paper).not.toBeNull();
    await waitFor(() => {
      const rect = (paper as HTMLElement).getBoundingClientRect();
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the panel's width IS the behaviour under test: 0px was the bug
      expect(rect.width).toBeGreaterThan(300);
      expect(rect.right).toBeLessThanOrEqual(globalThis.innerWidth);
      expect(rect.left).toBeGreaterThanOrEqual(0);
    });
    const style = globalThis.getComputedStyle(paper as HTMLElement);
    await expect(style.borderTopLeftRadius).toBe('16px');
    await expect(style.borderTopRightRadius).toBe('0px');
  },
};

/**
 * Raw children (no `DialogContent`) taller than the drawer scroll with its
 * paper. The drawer's paper keeps MUI's own `overflow-y: auto`; clipping it to
 * round the corners would leave everything below the fold unreachable.
 */
export const DrawerScrollsRawChildren: Story = {
  // DOM-only: it measures MUI's web Drawer paper, which the native Dialog does not render.
  tags: ['native-skip'],
  render: () => (
    <Dialog open variant="drawer" size="sm" onClose={fn()}>
      <Box data-testid="drawer-raw-body">
        {Array.from({ length: 60 }, (_, i) => (
          <Typography key={i}>Linha {i + 1}</Typography>
        ))}
      </Box>
    </Dialog>
  ),
  play: async () => {
    const body = await within(globalThis.document.body).findByTestId('drawer-raw-body');
    const paper = body.closest('.MuiDrawer-paper') as HTMLElement;
    await expect(paper).not.toBeNull();
    // The panel is as tall as the viewport and 60 lines overflow it at any size;
    // scrolling it IS the behaviour under test.
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- see above
    await waitFor(() => expect(paper.scrollHeight).toBeGreaterThan(paper.clientHeight));
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- see above
    paper.scrollTop = paper.scrollHeight;
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- see above
    await waitFor(() => expect(paper.scrollTop).toBeGreaterThan(0));
  },
};

const backdropFilterOf = (): string | undefined => {
  const backdrop = globalThis.document.querySelector<HTMLElement>('.MuiBackdrop-root');
  return backdrop ? globalThis.getComputedStyle(backdrop).backdropFilter : undefined;
};

/**
 * A caller's backdrop props add to the `glass` scrim rather than replacing it:
 * the class lands AND the blur stays. They used to replace it whole (FUT-2672).
 * jsdom does not compute `backdrop-filter`, so this half is checked here;
 * `dialog-backdrop-props.test.tsx` covers the rest.
 */
export const GlassBackdropKeepsItsBlur: Story = {
  // DOM-only: it measures MUI's web backdrop, which the native Dialog does not render.
  tags: ['native-skip'],
  render: () => (
    <Dialog open glass onClose={fn()} BackdropProps={{ className: 'caller-backdrop' }}>
      <DialogContent>
        <Typography>Glass</Typography>
      </DialogContent>
    </Dialog>
  ),
  play: async () => {
    await within(globalThis.document.body).findByText('Glass');
    await waitFor(() =>
      expect(globalThis.document.querySelector('.MuiBackdrop-root')).toHaveClass('caller-backdrop'),
    );
    await waitFor(() => expect(backdropFilterOf()).toBe('blur(8px)'));
  },
};


/**
 * `glass` blurs the drawer's backdrop too, as it does every other variant's;
 * the drawer used to set no backdrop props at all (FUT-2673). jsdom does not
 * compute `backdrop-filter`; `dialog-drawer-backdrop.test.tsx` covers the rest.
 */
export const DrawerGlassBackdropIsBlurred: Story = {
  // DOM-only: it measures MUI's web backdrop, which the native Dialog does not render.
  tags: ['native-skip'],
  render: () => (
    <Dialog open variant="drawer" glass onClose={fn()}>
      <DialogContent>
        <Typography>Glass drawer</Typography>
      </DialogContent>
    </Dialog>
  ),
  play: async () => {
    await within(globalThis.document.body).findByText('Glass drawer');
    await waitFor(() => expect(backdropFilterOf()).toBe('blur(8px)'));
  },
};

/**
 * The dialog's enter transition, run to its end. It moves on drawn frames, so a
 * runner that draws none for a second keeps the dialog at opacity 0 past the
 * second of clock time a `waitFor` gives it.
 */
const entered = (dialog: HTMLElement) =>
  Promise.all(
    document
      .getAnimations()
      .filter(({ effect }) => effect instanceof KeyframeEffect && effect.target?.contains(dialog))
      .map((animation) => animation.finished),
  );
export const BottomSheetTest: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open bottom sheet</Button>
        <Dialog open={open} variant="bottom-sheet" size="xs" title="End session?" showCloseButton={false}
          onClose={() => setOpen(false)} dataTestId="bottom-sheet">
          <DialogContent>Save the completed work before leaving.</DialogContent>
          <DialogActions><Button onClick={() => setOpen(false)}>Continue</Button></DialogActions>
        </Dialog>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await userEvent.click(canvas.getByRole('button', { name: 'Open bottom sheet' }));
      const dialog = await body.findByRole('dialog');
      await entered(dialog);
      await expect(within(dialog).getByText('End session?')).toBeVisible();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    }
  },
};

/**
 * `side-panel` opens as one dialog at any width — the right-hand panel from
 * 900px, the sheet with a grip below — and its header closes it with the
 * caller's label, twice in a row (FUT-6980).
 */
export const SidePanelTest: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open side panel</Button>
        <Dialog open={open} variant="side-panel" size="xs" title="Courier" closeLabel="Close panel"
          onClose={() => setOpen(false)} dataTestId="side-panel">
          <DialogContent>On the way.</DialogContent>
        </Dialog>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await userEvent.click(canvas.getByRole('button', { name: 'Open side panel' }));
      const dialog = await body.findByRole('dialog');
      await waitFor(() => expect(within(dialog).getByText('Courier')).toBeVisible());
      await userEvent.click(within(dialog).getByRole('button', { name: 'Close panel' }));
      await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    }
  },
};

/** The first control drawn and enabled takes the focus, not the hidden one before it (FUT-8199). */
export const FirstFocusPassesAHiddenControl: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it.
  tags: ['native-skip'],
  render: () => (
    <Dialog open onClose={fn()} showCloseButton={false} aria-label="Upload">
      <DialogContent>
        <input type="file" aria-label="Photo" style={{ display: 'none' }} />
        <Button sx={{ visibility: 'hidden' }}>Hidden</Button>
        <Button>Choose</Button>
      </DialogContent>
    </Dialog>
  ),
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog');
    const choose = within(dialog).getByRole('button', { name: 'Choose' });
    await waitFor(() => expect(choose).toHaveFocus(), { timeout: 3000 });
  },
};
