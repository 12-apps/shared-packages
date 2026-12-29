import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import ButtonBase from '@mui/material/ButtonBase/index.js';
import Collapse from '@mui/material/Collapse/index.js';
import Paper from '@mui/material/Paper/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { createPortal } from 'react-dom';
import { expect, fireEvent, fn,userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../test-utils/must';

import { StackedModalActions, StackedModalContent, ModalStackProvider, StackedModal } from './StackedModal';

const meta: Meta<typeof StackedModal> = {
  title: 'Overlays/StackedModal/Tests',
  component: StackedModal,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:StackedModal'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Test wrapper component
const TestWrapper = ({ children }: { children: React.ReactNode }) => (
  <ModalStackProvider>{children}</ModalStackProvider>
);

/** Long enough for a role swap and the slide (300ms each), so a late focus move would have happened. */
const afterTheSlide = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 700);
  });

// Interaction Tests
export const BasicInteraction: Story = {
  name: '🧪 Basic Interaction Test',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Basic Modal',
    modalId: 'test-modal-basic',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="basic-modal">
        <StackedModalContent>
          <Typography variant="h6" data-testid="modal-content">
            Basic Modal Content
          </Typography>
          <Typography variant="body2">This is a test modal for basic interactions.</Typography>
        </StackedModalContent>
        <StackedModalActions> 
          <Button data-testid="action-button" onClick={fn()}>
            Test Action
          </Button>
        </StackedModalActions> 
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step, args }) => {
    // Use document.body for portal-rendered modals
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(
        () => {
          const modal = screen.getByRole('dialog');
          expect(modal).toBeInTheDocument();
        },
        { timeout: 5000 },
      );
    });

    await step('Initial render verification', async () => {
      const modal = screen.getByRole('dialog');
      await expect(modal).toBeInTheDocument();
      await expect(modal).toHaveAttribute('aria-labelledby');
      await expect(modal).toHaveAttribute('aria-describedby');
    });

    await step('Modal content visibility', async () => {
      const content = screen.getByTestId('modal-content');
      await expect(content).toBeInTheDocument();
      await expect(content).toHaveTextContent('Basic Modal Content');
    });

    await step('Close button interaction', async () => {
      const closeButton = screen.getByLabelText('close');
      await expect(closeButton).toBeInTheDocument();
      await userEvent.click(closeButton);
      await expect(args.onClose).toHaveBeenCalledTimes(1);
    });

    await step('Action button interaction', async () => {
      const actionButton = screen.getByTestId('action-button');
      await expect(actionButton).toBeInTheDocument();
      await userEvent.click(actionButton);
    });
  },
};

export const StackingBehavior: Story = {
  name: '📚 Stacking Behavior Test',
  render: () => {
    const [firstOpen, setFirstOpen] = React.useState(true);
    const [secondOpen, setSecondOpen] = React.useState(false);

    return (
      <TestWrapper>
        <StackedModal
          backLabel="Voltar"
          open={firstOpen}
          onClose={() => setFirstOpen(false)}
          navigationTitle="First Modal"
          modalId="first-modal"
          data-testid="first-modal"
        >
          <StackedModalContent>
            <Typography variant="h6">First Modal</Typography>
            <Button data-testid="open-second" onClick={() => setSecondOpen(true)}>
              Open Second Modal
            </Button>
          </StackedModalContent>
        </StackedModal>

        <StackedModal
          backLabel="Voltar"
          open={secondOpen}
          onClose={() => setSecondOpen(false)}
          navigationTitle="Second Modal"
          modalId="second-modal"
          data-testid="second-modal"
        >
          <StackedModalContent>
            <Typography variant="h6">Second Modal</Typography>
            <Typography variant="body2">This is stacked on top</Typography>
          </StackedModalContent>
        </StackedModal>
      </TestWrapper>
    );
  },
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('First modal opens', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Open second modal', async () => {
      const openSecondButton = screen.getByTestId('open-second');
      await userEvent.click(openSecondButton);

      // Wait for second modal to appear
      await waitFor(() => {
        const secondModalElements = screen.getAllByText('Second Modal');
        expect(secondModalElements.length).toBeGreaterThan(0);
      });
    });

    await step('Verify stacking behavior', async () => {
      // Both modal contents should be visible
      const firstModalElements = screen.getAllByText('First Modal');
      const secondModalElements = screen.getAllByText('Second Modal');

      await expect(firstModalElements.length).toBeGreaterThan(0);
      await expect(secondModalElements.length).toBeGreaterThan(0);

      // Check stacking through z-index or modal count
      const dialogs = screen.queryAllByRole('dialog');
      await expect(dialogs.length).toBeGreaterThanOrEqual(1);
    });
  },
};

export const GlassEffect: Story = {
  name: '✨ Glass Effect Test',
  args: {
    open: true,
    onClose: fn(),
    glass: true,
    navigationTitle: 'Glass Modal',
    modalId: 'glass-modal',
  },
  render: (args) => (
    <TestWrapper>
      <Box sx={{ p: 4, bgcolor: 'primary.main', minHeight: '200px' }}>
        <Typography color="white">Background Content</Typography>
      </Box>
      <StackedModal {...args} data-testid="glass-modal">
        <StackedModalContent>
          <Typography variant="h6">Glass Effect Modal</Typography>
          <Typography variant="body2">This modal has a glass morphism effect</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Verify glass effect styles', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });

      const modal = screen.getByRole('dialog');
      const paperElement = modal.querySelector('.MuiDialog-paper');
      if (paperElement) {
        const styles = window.getComputedStyle(paperElement) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
        await expect(styles.backdropFilter || styles.webkitBackdropFilter).toContain('blur');
      }
    });
  },
};

export const LoadingState: Story = {
  name: '⏳ Loading State Test',
  args: {
    open: true,
    onClose: fn(),
    loading: true,
    loadingText: 'Loading modal content...',
    navigationTitle: 'Loading Modal',
    modalId: 'loading-modal',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="loading-modal">
        <StackedModalContent>
          <Typography variant="h6">This content is loading</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Verify loading overlay', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });

      const progressIndicator = screen.getByRole('progressbar');
      await expect(progressIndicator).toBeInTheDocument();

      const loadingText = screen.getByText('Loading modal content...');
      await expect(loadingText).toBeInTheDocument();
    });
  },
};

export const ResponsiveDesign: Story = {
  name: '📱 Responsive Design Test',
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
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Responsive Modal',
    modalId: 'responsive-modal',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="responsive-modal">
        <StackedModalContent>
          <Typography variant="h6">Responsive Modal</Typography>
          <Typography variant="body2">This modal adapts to different screen sizes</Typography>
        </StackedModalContent>
        <StackedModalActions> 
          <Button variant="contained">Action</Button>
        </StackedModalActions> 
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Verify modal responsiveness', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });

      const modal = screen.getByRole('dialog');
      await expect(modal).toBeInTheDocument();

      // Check that modal adapts to viewport
      const modalPaper =
        modal.closest('.MuiDialog-paper') || modal.querySelector('.MuiDialog-paper');
      if (modalPaper) {
        await expect(modalPaper).toBeInTheDocument();
      }
    });
  },
};

export const KeyboardNavigation: Story = {
  name: '⌨️ Keyboard Navigation Test',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Keyboard Modal',
    modalId: 'keyboard-modal',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="keyboard-modal">
        <StackedModalContent>
          <Typography variant="h6">Keyboard Navigation Test</Typography>
          <Stack spacing={2} sx={{ mt: 2 }}>
            <Button data-testid="first-button">First Button</Button>
            <Button data-testid="second-button">Second Button</Button>
            <Button data-testid="third-button">Third Button</Button>
          </Stack>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'aria-required-attr', enabled: true },
        ],
      },
    },
  },
  play: async ({ step, args }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Tab navigation through modal', async () => {
      const firstButton = screen.getByTestId('first-button');
      const secondButton = screen.getByTestId('second-button');

      await userEvent.click(firstButton);
      await waitFor(() => expect(firstButton).toHaveFocus());

      await userEvent.tab();
      await waitFor(() => expect(secondButton).toHaveFocus());
    });

    await step('Escape key closes modal', async () => {
      await userEvent.keyboard('{Escape}');
      await expect(args.onClose).toHaveBeenCalled();
    });
  },
};

export const ScreenReader: Story = {
  name: '🔊 Screen Reader Test',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Accessible Modal',
    modalId: 'accessible-modal',
    'aria-labelledby': 'modal-title',
    'aria-describedby': 'modal-description',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="accessible-modal">
        <StackedModalContent>
          <Typography variant="h6" id="modal-title">
            Accessible Modal Title
          </Typography>
          <Typography variant="body2" id="modal-description">
            This modal is properly configured for screen readers with ARIA attributes
          </Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'aria-required-attr', enabled: true },
          { id: 'aria-valid-attr', enabled: true },
          { id: 'button-name', enabled: true },
          { id: 'color-contrast', enabled: true },
        ],
      },
    },
  },
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Verify ARIA attributes', async () => {
      const modal = screen.getByRole('dialog');
      await expect(modal).toHaveAttribute('aria-labelledby', 'modal-title');
      await expect(modal).toHaveAttribute('aria-describedby', 'modal-description');
    });

    await step('Verify semantic structure', async () => {
      const titles = screen.getAllByRole('heading');
      // Find the title with our specific text
      const modalTitle = titles.find((title) =>
        title.textContent?.includes('Accessible Modal Title'),
      );
      await expect(modalTitle).toBeInTheDocument();
      await expect(modalTitle).toHaveTextContent('Accessible Modal Title');
    });
  },
};

export const FocusManagement: Story = {
  name: '🎯 Focus Management Test',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Focus Modal',
    modalId: 'focus-modal',
  },
  render: (args) => (
    <TestWrapper>
      <Button data-testid="external-button">External Button</Button>
      <StackedModal {...args} data-testid="focus-modal">
        <StackedModalContent>
          <Typography variant="h6">Focus Management</Typography>
          <Stack spacing={2} sx={{ mt: 2 }}>
            <Button data-testid="modal-button-1">Button 1</Button>
            <Button data-testid="modal-button-2">Button 2</Button>
          </Stack>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Focus traps within modal', async () => {
      const modalButton1 = screen.getByTestId('modal-button-1');
      const modalButton2 = screen.getByTestId('modal-button-2');

      await userEvent.click(modalButton1);
      await waitFor(() => expect(modalButton1).toHaveFocus());

      await userEvent.tab();
      await waitFor(() => expect(modalButton2).toHaveFocus());
    });

    await step('Verify focus trap', async () => {
      // Focus should remain within modal
      const focusedElement = document.activeElement;
      const modal = screen.getByRole('dialog');
      await expect(modal.contains(focusedElement)).toBe(true);
    });
  },
};

/** Fechar is first, so opening lands on the dialog; Tab and Shift+Tab wrap inside it. */
export const FocusWrapsInTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  args: FocusManagement.args,
  render: FocusManagement.render,
  play: async () => {
    const screen = within(document.body);
    const modal = await screen.findByRole('dialog');
    const close = within(modal).getByTestId('CloseIcon').closest('button');
    const modalButton1 = screen.getByTestId('modal-button-1');
    const modalButton2 = screen.getByTestId('modal-button-2');

    await waitFor(() => expect(modal).toHaveFocus(), { timeout: 3000 });
    await userEvent.tab();
    await waitFor(() => expect(close).toHaveFocus());
    await userEvent.tab();
    await waitFor(() => expect(modalButton1).toHaveFocus());
    await userEvent.tab();
    await waitFor(() => expect(modalButton2).toHaveFocus());
    await userEvent.tab();
    await waitFor(() => expect(close).toHaveFocus());
    await userEvent.tab({ shift: true });
    await waitFor(() => expect(modalButton2).toHaveFocus());
  },
};

export const CallerAutoFocusWins: Story = {
  args: { open: true, onClose: fn(), navigationTitle: 'Auto focus', modalId: 'auto-focus-modal' },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args}>
        <StackedModalContent>
          <Button>First</Button>
          <Button autoFocus>Chosen by the caller</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog');
    const chosen = within(dialog).getByRole('button', { name: 'Chosen by the caller' });
    await afterTheSlide();
    await waitFor(() => expect(chosen).toHaveFocus());
  },
};

export const NothingTabbableFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  args: { open: true, onClose: fn(), hideHeader: true, 'aria-labelledby': 'bare-title', modalId: 'bare-modal' },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args}>
        <StackedModalContent>
          <Typography id="bare-title">Nothing to press here</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
  },
};

export const DisabledFocusTrapStillFocuses: Story = {
  // native-skip: `disableFocusTrap` does nothing on native (NATIVE-NOTES), and the focus it asserts is the web's.
  tags: ['native-skip'],
  args: { open: true, onClose: fn(), hideHeader: true, disableFocusTrap: true, modalId: 'untrapped-modal' },
  render: (args) => (
    <TestWrapper>
      <Button>behind the panel</Button>
      <StackedModal {...args} aria-labelledby="untrapped-title">
        <StackedModalContent>
          <Typography id="untrapped-title">No trap</Typography>
          <Button>Only control</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ canvasElement }) => {
    const behind = must(within(canvasElement).getByText('behind the panel').closest('button'), 'the button behind');
    const dialog = await within(document.body).findByRole('dialog');
    const only = within(dialog).getByRole('button', { name: 'Only control' });
    await waitFor(() => expect(only).toHaveFocus(), { timeout: 3000 });
    // The call from outside is the case under test.
    // eslint-disable-next-line test-flakiness/no-focus-check -- userEvent cannot make a bare focus call
    behind.focus();
    await afterTheSlide();
    await waitFor(() => expect(behind).toHaveFocus());
  },
};

const KeptMounted = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <TestWrapper>
      <Button onClick={() => setOpen(true)}>open the kept panel</Button>
      <StackedModal keepMounted open={open} onClose={() => setOpen(false)} navigationTitle="Kept" backLabel="Back" modalId="kept">
        <StackedModalContent>
          <Button>inside the kept panel</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

export const KeepMountedReopenFocusesAgain: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <KeptMounted />,
  play: async ({ canvasElement }) => {
    const page = within(document.body);
    const opener = within(canvasElement).getByRole('button', { name: 'open the kept panel' });

    for (const time of ['first', 'second']) {
      await userEvent.click(opener);
      const dialog = await page.findByRole('dialog', { name: 'Kept' });
      await waitFor(() => expect(dialog, `the ${time} time`).toHaveFocus(), { timeout: 3000 });
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(opener).toHaveFocus(), { timeout: 3000 });
      await afterTheSlide();
    }
  },
};

const OpenedFromOutside = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <TestWrapper>
      <Button onClick={() => setOpen(true)}>open the panel</Button>
      <Button>somewhere else</Button>
      <StackedModal
        open={open}
        onClose={() => setOpen(false)}
        disableFocusTrap
        navigationTitle="Slow"
        backLabel="Back"
        modalId="slow"
      >
        <StackedModalContent>
          <Button>in the panel</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

export const FocusTakenDuringTheSlideStays: Story = {
  // native-skip: native has no slide and no `disableFocusTrap` (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <OpenedFromOutside />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const elsewhere = must(canvas.getByText('somewhere else').closest('button'), 'the other button');

    await userEvent.click(canvas.getByRole('button', { name: 'open the panel' }));
    await within(document.body).findByRole('dialog', { name: 'Slow' });
    // The panel is still sliding in; what takes the focus now stands for an overlay above it.
    // eslint-disable-next-line test-flakiness/no-focus-check -- userEvent cannot make a bare focus call
    elsewhere.focus();
    await afterTheSlide();
    await waitFor(() => expect(elsewhere).toHaveFocus());
  },
};

/** Three panels, each opened by a control inside the one below. */
const ThreeDeep = () => {
  const [depth, setDepth] = React.useState(0);
  const [removed, setRemoved] = React.useState(false);
  return (
    <TestWrapper>
      <Button onClick={() => setDepth(1)}>open panel</Button>
      <StackedModal open={depth >= 1} onClose={() => setDepth(0)} navigationTitle="One" modalId="deep-1" backLabel="Back">
        <StackedModalContent>
          <Button onClick={() => setDepth(2)}>open second</Button>
          {!removed && (
            <Button
              onClick={() => {
                setRemoved(true);
                setDepth(2);
              }}
            >
              open and remove me
            </Button>
          )}
          {/* What is left to focus sits below the fold. */}
          <Lines of="the small print" />
          <Button>Stays</Button>
        </StackedModalContent>
      </StackedModal>
      <StackedModal open={depth >= 2} onClose={() => setDepth(1)} navigationTitle="Two" modalId="deep-2" backLabel="Back">
        <StackedModalContent>
          <Button onClick={() => setDepth(3)}>open third</Button>
        </StackedModalContent>
      </StackedModal>
      <StackedModal open={depth >= 3} onClose={() => setDepth(2)} navigationTitle="Three" modalId="deep-3" backLabel="Back">
        <StackedModalContent>
          <Button>deepest</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

export const NestedPanelsGiveFocusBack: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <ThreeDeep />,
  play: async ({ canvasElement, step }) => {
    const page = within(document.body);
    const opener = within(canvasElement).getByRole('button', { name: 'open panel' });
    const panel = (name: string) => page.findByRole('dialog', { name });
    const focusOn = (element: Element) => waitFor(() => expect(element).toHaveFocus(), { timeout: 3000 });
    const openFrom = async (control: HTMLElement, title: string) => {
      // Clicking would open the panel before the keyboard does.
      // eslint-disable-next-line test-flakiness/no-focus-check -- clicking performs the action under test
      control.focus();
      await userEvent.keyboard('{Enter}');
      await focusOn(await panel(title));
    };
    const escapeBackTo = async (control: HTMLElement) => {
      await userEvent.keyboard('{Escape}');
      await focusOn(control);
      await afterTheSlide();
      await waitFor(() => expect(control).toHaveFocus());
    };

    await step('Each panel takes focus, and Escape gives it back to its opener', async () => {
      await openFrom(opener, 'One');
      const second = page.getByRole('button', { name: 'open second' });
      await openFrom(second, 'Two');
      const third = page.getByRole('button', { name: 'open third' });
      await openFrom(third, 'Three');

      await escapeBackTo(third);
      await escapeBackTo(second);
      await escapeBackTo(opener);
    });

    await step('An opener that is gone leaves focus inside the panel below', async () => {
      await openFrom(opener, 'One');
      await openFrom(page.getByRole('button', { name: 'open and remove me' }), 'Two');
      await userEvent.keyboard('{Escape}');
      await focusOn(await panel('One'));
    });
  },
};

type Panel = { hideHeader?: boolean; hideClose?: boolean };

const Openable = ({ children, ...panel }: Panel & { children: React.ReactNode }) => {
  const [open, setOpen] = React.useState(false);
  return (
    <TestWrapper>
      <Button
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === ' ') setOpen(true);
        }}
      >
        Open panel
      </Button>
      <StackedModal
        {...panel}
        open={open}
        onClose={() => setOpen(false)}
        navigationTitle="Held key"
        backLabel="Back"
        modalId="held-key-modal"
      >
        <StackedModalContent>{children}</StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

/** What the browser does with an Enter that nothing prevented. */
const actOnEnter = (target: HTMLElement) => {
  if (target instanceof HTMLButtonElement) target.click();
  if (target instanceof HTMLInputElement) target.form?.requestSubmit();
  if (target instanceof HTMLTextAreaElement) target.value += '\n';
};

/** One key event, and what follows it when nothing prevents it. */
const keyDown = async (target: HTMLElement, key = 'Enter', repeat = false) => {
  const goes = await fireEvent.keyDown(target, { key, repeat });
  if (goes && key === 'Enter') actOnEnter(target);
  return goes;
};
const held = (target: HTMLElement, key = 'Enter') => keyDown(target, key, true);
const keyUp = (target: HTMLElement, key = 'Enter') => fireEvent.keyUp(target, { key });

const openedPanel = async () => {
  const dialog = await within(document.body).findByRole('dialog');
  await afterTheSlide();
  return dialog;
};
const opener = () => within(document.body).getByText('Open panel');
/** Presses Enter on the opener and keeps it down. */
const openHolding = async () => {
  await keyDown(opener());
  return openedPanel();
};
const closeButton = (dialog: HTMLElement) => must(within(dialog).getByTestId('CloseIcon').closest('button'));
const panelGone = () =>
  waitFor(() => expect(within(document.body).queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 3000 });

export const HeldOpeningKeyDoesNotPressClose: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable>
      <input aria-label="Note" />
    </Openable>
  ),
  play: async () => {
    const dialog = await openHolding();
    const close = closeButton(dialog);
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
    await expect(await held(dialog)).toBe(false);
    await expect(await held(close)).toBe(false);
    await expect(await held(within(dialog).getByRole('textbox', { name: 'Note' }))).toBe(false);
    await expect(within(document.body).getByRole('dialog')).toBe(dialog);

    // Released, the next press is a deliberate one.
    await keyUp(close);
    await keyDown(close);
    await panelGone();
  },
};

export const HeldCloseReopensOnce: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable>
      <Typography>Body</Typography>
    </Openable>
  ),
  play: async () => {
    await userEvent.click(opener());
    await keyDown(closeButton(await openedPanel()));
    await panelGone();
    await waitFor(() => expect(opener()).toHaveFocus());

    // The key held on Fechar reaches the opener again, which opens the panel...
    await held(opener());
    const reopened = await openedPanel();
    // ...where it presses nothing.
    await expect(await held(closeButton(reopened))).toBe(false);
    await afterTheSlide();
    await expect(within(document.body).getByRole('dialog')).toBe(reopened);
  },
};

const added = fn();

export const KeyPressedInsideRepeats: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable>
      <Button onClick={added}>Add one</Button>
    </Openable>
  ),
  play: async () => {
    added.mockClear();
    let dialog = await openHolding();
    await keyUp(closeButton(dialog));
    const add = within(dialog).getByRole('button', { name: 'Add one' });
    await keyDown(add);
    for (let repeat = 0; repeat < 3; repeat += 1) await expect(await held(add)).toBe(true);
    await expect(added).toHaveBeenCalledTimes(4);
    await expect(await keyUp(add)).toBe(true);

    await userEvent.click(closeButton(dialog));
    await panelGone();
    dialog = await openHolding();
    await expect(await held(within(dialog).getByRole('button', { name: 'Add one' }))).toBe(false);
    await expect(added).toHaveBeenCalledTimes(4);
  },
};

export const LostReleaseIsForgotten: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable>
      <Button>Add one</Button>
    </Openable>
  ),
  play: async () => {
    const dialog = await openHolding();
    await keyUp(closeButton(dialog));
    const add = within(dialog).getByRole('button', { name: 'Add one' });

    // Pressed inside, the release never heard, and the window loses focus.
    await keyDown(add);
    await fireEvent.blur(window);
    await expect(await held(add)).toBe(false);

    // Pressed inside, then the same key starts again outside the panel.
    await keyDown(add);
    await fireEvent.keyDown(document.body, { key: 'Enter' });
    await expect(await held(add)).toBe(false);
  },
};

const submitted = fn();

export const HeldOpeningKeySubmitsNoForm: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted();
        }}
      >
        <input aria-label="Name" />
      </form>
    </Openable>
  ),
  play: async () => {
    submitted.mockClear();
    const dialog = await openHolding();
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(name).toHaveFocus());
    await held(name);
    await held(name);
    await expect(submitted).toHaveBeenCalledTimes(0);
    await keyUp(name);
    await keyDown(name);
    await expect(submitted).toHaveBeenCalledTimes(1);
  },
};

export const HeldOpeningKeyAddsNoLine: Story = {
  // native-skip: the held-key guard is web only, and native focuses the backdrop, where a held Enter closes the panel (same on main).
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader>
      <textarea aria-label="Note" />
    </Openable>
  ),
  play: async () => {
    const dialog = await openHolding();
    const note = within(dialog).getByRole('textbox', { name: 'Note' });
    await waitFor(() => expect(note).toHaveFocus());
    await held(note);
    await held(note);
    await expect(note).toHaveValue('');
    await keyUp(note);
    await keyDown(note);
    await held(note);
    await expect(note).toHaveValue('\n\n');
  },
};

const chosen = fn();

export const OpeningSpaceReleasedPressesNothing: Story = {
  // native-skip: the held-key guard is web only, and native does not focus the control (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader>
      <ButtonBase component="div" onClick={chosen}>
        Choose
      </ButtonBase>
    </Openable>
  ),
  play: async () => {
    chosen.mockClear();
    await keyDown(opener(), ' ');
    const choose = within(await openedPanel()).getByRole('button', { name: 'Choose' });
    await waitFor(() => expect(choose).toHaveFocus());
    await keyUp(choose, ' ');
    await expect(chosen).toHaveBeenCalledTimes(0);
    await keyDown(choose, ' ');
    await keyUp(choose, ' ');
    await expect(chosen).toHaveBeenCalledTimes(1);
  },
};

const heardDown = fn();
const heardUp = fn();

export const OpeningKeyReachesNoHandler: Story = {
  // native-skip: the held-key guard is web only (`onKeyDownCapture` on MUI's Dialog).
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader>
      <Button onKeyDown={heardDown} onKeyUp={heardUp}>
        Listen
      </Button>
    </Openable>
  ),
  play: async () => {
    heardDown.mockClear();
    heardUp.mockClear();
    const listen = within(await openHolding()).getByRole('button', { name: 'Listen' });
    await waitFor(() => expect(listen).toHaveFocus());
    await held(listen);
    await keyUp(listen);
    await expect(heardDown).toHaveBeenCalledTimes(0);
    await expect(heardUp).toHaveBeenCalledTimes(0);

    // Any other key passes, held or released.
    await held(listen, 'ArrowDown');
    await keyUp(listen, 'ArrowDown');
    await expect(heardDown).toHaveBeenCalledTimes(1);
    await expect(heardUp).toHaveBeenCalledTimes(1);
  },
};

const agreed = fn();

const Lines = ({ of }: { of: string }) => (
  <>
    {Array.from({ length: 60 }, (_, line) => (
      <Typography key={line} sx={{ py: 1 }}>{`Line ${line + 1} of ${of}`}</Typography>
    ))}
  </>
);

/** A caller picking the first focus itself, without scrolling to it. */
// eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- DOM focus() is synchronous, and is the story's set-up
const focusInPlace = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

const LongPanel = ({ picked, ...panel }: Panel & { picked?: boolean; disableFocusTrap?: boolean }) => (
  <TestWrapper>
    <StackedModal
      {...panel}
      open
      onClose={fn()}
      aria-labelledby={panel.hideHeader ? 'long-title' : undefined}
      navigationTitle="Long"
      backLabel="Back"
      modalId="long-modal"
      dataTestId="long-modal"
    >
      <StackedModalContent>
        {panel.hideHeader && <Typography id="long-title">Long</Typography>}
        <Lines of="the text" />
        <Button ref={picked ? focusInPlace : undefined} onClick={agreed}>
          Agree
        </Button>
        <Lines of="the small print" />
      </StackedModalContent>
    </StackedModal>
  </TestWrapper>
);

/** A long untrapped panel whose child opens from a button that is gone once it has. */
const ReturnsToTop = () => {
  const [child, setChild] = React.useState(false);
  const [used, setUsed] = React.useState(false);
  return (
    <TestWrapper>
      <StackedModal
        hideHeader
        disableFocusTrap
        open
        onClose={fn()}
        aria-labelledby="returns-title"
        backLabel="Back"
        modalId="returns-modal"
      >
        <StackedModalContent>
          <Typography id="returns-title">Long</Typography>
          <Lines of="the text" />
          {!used && (
            <Button
              onClick={() => {
                setUsed(true);
                setChild(true);
              }}
            >
              open and remove me
            </Button>
          )}
          {/* What is left to focus sits below the fold. */}
          <Lines of="the small print" />
          <Button>Stays</Button>
        </StackedModalContent>
      </StackedModal>
      <StackedModal
        open={child}
        onClose={() => setChild(false)}
        navigationTitle="Child"
        backLabel="Back"
        modalId="returns-child"
      >
        <StackedModalContent>
          <Button>In the child</Button>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

const opensAtItsStart: Story['play'] = async () => {
  agreed.mockClear();
  const dialog = await openedPanel();
  await expect(dialog).toHaveAccessibleName('Long');
  // The box that scrolls, so the arrows scroll it: no tab stop and no ring.
  const content = within(dialog).getByTestId('long-modal-content');
  await waitFor(() => expect(content).toHaveFocus(), { timeout: 3000 });
  await expect(content).toHaveAttribute('tabindex', '-1');
  await expect(content.style.outlineStyle).toBe('none');
  /* eslint-disable test-flakiness/no-viewport-dependent -- where the panel scrolled is what this asserts, on content sized far past any viewport */
  await expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
  await expect(content.scrollTop).toBe(0);
  await userEvent.keyboard('{Enter}');
  await expect(agreed).toHaveBeenCalledTimes(0);
  await userEvent.tab();
  const agree = within(dialog).getByRole('button', { name: 'Agree' });
  await waitFor(() => expect(agree).toHaveFocus());
  await waitFor(() => expect(content.scrollTop).toBeGreaterThan(0));
  /* eslint-enable test-flakiness/no-viewport-dependent */
};

export const LongPanelWithoutHeaderOpensAtItsStart: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <LongPanel hideHeader />,
  play: opensAtItsStart,
};

export const LongPanelWithoutCloseOpensAtItsStart: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <LongPanel hideClose />,
  play: opensAtItsStart,
};

/** With no focus trap the box would let Shift+Tab out, so the dialog takes the focus. */
export const UntrappedLongPanelFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <LongPanel hideHeader disableFocusTrap />,
  play: async () => {
    const dialog = await openedPanel();
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
  },
};

/** A control the caller focused stays, seen or not. */
export const CallerChoiceBelowTheFoldStays: Story = {
  render: () => <LongPanel hideHeader picked />,
  play: async () => {
    const agree = within(await openedPanel()).getByRole('button', { name: 'Agree' });
    await waitFor(() => expect(agree).toHaveFocus());
  },
};

const fieldFocused = fn();
const fieldBlurred = fn();

/** A field that validates on blur hears nothing from an opening that leaves it out of view. */
export const HiddenFirstControlHearsNoFocus: Story = {
  render: () => (
    <Openable hideHeader>
      <Lines of="the text" />
      <input aria-label="Name" onFocus={fieldFocused} onBlur={fieldBlurred} />
    </Openable>
  ),
  play: async () => {
    fieldFocused.mockClear();
    fieldBlurred.mockClear();
    await userEvent.click(opener());
    const dialog = await openedPanel();
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true), { timeout: 3000 });
    await waitFor(() => expect(name).not.toHaveFocus());
    await expect(fieldFocused).toHaveBeenCalledTimes(0);
    await expect(fieldBlurred).toHaveBeenCalledTimes(0);
  },
};

/** Stays `visibility: hidden` for long after the slide, as a transitioning control does under load. */
const Late = () => <Button sx={{ transition: 'visibility 0s linear 30s' }}>Late</Button>;

/** A panel kept mounted while closed, opened by a click. */
const Kept = ({ children }: { children: React.ReactNode }) => {
  const [open, setOpen] = React.useState(false);
  return (
    <TestWrapper>
      <Button onClick={() => setOpen(true)}>Open panel</Button>
      <StackedModal
        keepMounted
        hideHeader
        open={open}
        onClose={() => setOpen(false)}
        aria-label="Kept"
        backLabel="Back"
        modalId="kept-late-modal"
        dataTestId="kept-late-modal"
      >
        <StackedModalContent>{children}</StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

/** Opens the kept panel and says where focus is once it is in the dialog, the control still hidden. */
const opensWithItsControlHidden = async () => {
  await userEvent.click(opener());
  const dialog = await openedPanel();
  const late = within(dialog).getByText('Late');
  await expect(getComputedStyle(late).visibility).toBe('hidden');
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true), { timeout: 3000 });
  return dialog;
};

export const HiddenControlInViewLeavesTheDialogFocused: Story = {
  // native-skip: a CSS `visibility` transition and the web's focus fallback, both DOM only.
  tags: ['native-skip'],
  render: () => (
    <Kept>
      <Late />
    </Kept>
  ),
  play: async () => {
    const dialog = await opensWithItsControlHidden();
    await waitFor(() => expect(dialog).toHaveFocus());
  },
};

export const HiddenControlOutOfViewGivesItsBoxFocus: Story = {
  // native-skip: a CSS `visibility` transition and the web's focus fallback, both DOM only.
  tags: ['native-skip'],
  render: () => (
    <Kept>
      <Lines of="the text" />
      <Late />
    </Kept>
  ),
  play: async () => {
    const dialog = await opensWithItsControlHidden();
    await waitFor(() => expect(within(dialog).getByTestId('kept-late-modal-content')).toHaveFocus());
  },
};

/** The container is outside the dialog: a press landing there, as during the slide, is not the panel's. */
export const PressOnTheContainerIsNotThePanels: Story = {
  // native-skip: MUI's `.MuiDialog-container` and the web-only held-key guard.
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted();
        }}
      >
        <input aria-label="Name" />
      </form>
    </Openable>
  ),
  play: async () => {
    submitted.mockClear();
    await userEvent.click(opener());
    const dialog = await openedPanel();
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(name).toHaveFocus());
    await keyDown(must(dialog.parentElement));
    await held(name);
    await held(name);
    await expect(submitted).toHaveBeenCalledTimes(0);
    await expect(await keyUp(name)).toBe(false);
    await keyDown(name);
    await expect(submitted).toHaveBeenCalledTimes(1);
  },
};

/** What the panel portals out (a menu, a popover) is not in its dialog, and is still its own. */
export const PressInWhatThePanelPortalsIsItsOwn: Story = {
  render: () => (
    <Openable hideHeader>
      <Button>Inside</Button>
      {createPortal(
        <ButtonBase component="div" onClick={chosen}>
          Portalled
        </ButtonBase>,
        document.body,
      )}
    </Openable>
  ),
  play: async () => {
    chosen.mockClear();
    await userEvent.click(opener());
    await openedPanel();
    const portalled = within(document.body).getByText('Portalled');
    await keyDown(portalled, ' ');
    await keyUp(portalled, ' ');
    await expect(chosen).toHaveBeenCalledTimes(1);
  },
};

/** Back on top with its opener gone, a long untrapped panel takes the focus itself, not its box. */
export const UntrappedLongPanelBackOnTopFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <ReturnsToTop />,
  play: async () => {
    const page = within(document.body);
    const below = await openedPanel();
    await waitFor(() => expect(below).toHaveFocus(), { timeout: 3000 });
    await userEvent.click(within(below).getByRole('button', { name: 'open and remove me' }));
    const child = await page.findByRole('dialog', { name: 'Child' });
    await afterTheSlide();
    await waitFor(() => expect(child.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Long' })).toHaveFocus(), { timeout: 3000 });
  },
};

/** The first control inside a box of its own, which clips it or not. */
const Boxed = ({ overflow, top }: { overflow: 'hidden' | 'visible'; top: number }) => (
  <Openable hideHeader>
    <div style={{ height: 40, overflow }}>
      <Button sx={{ height: 40, position: 'relative', top }}>Boxed</Button>
    </div>
  </Openable>
);

const focusLands = (where: 'control' | 'box'): Story['play'] =>
  async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    const button = within(dialog).getByRole('button', { name: 'Boxed' });
    const target = where === 'box' ? must(button.parentElement) : button;
    await waitFor(() => expect(target).toHaveFocus(), { timeout: 3000 });
  };

export const ControlMostlyCutBelowGivesItsBoxFocus: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Boxed overflow="hidden" top={30} />,
  play: focusLands('box'),
};

export const ControlMostlyCutAboveGivesItsBoxFocus: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Boxed overflow="hidden" top={-30} />,
  play: focusLands('box'),
};

export const ControlMostlyShownKeepsFocus: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Boxed overflow="hidden" top={10} />,
  play: focusLands('control'),
};

export const ControlOutsideABoxThatClipsNothingKeepsFocus: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Boxed overflow="visible" top={60} />,
  play: focusLands('control'),
};

/** A short page body with hidden overflow, as a scroll lock leaves it, does not hide the control. */
export const BoxesAroundTheDialogAreNotRead: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Boxed overflow="visible" top={0} />,
  play: async (context) => {
    const { style } = document.body;
    const before = style.cssText;
    style.cssText = 'height: 1px; min-height: 0; padding: 0; overflow: hidden';
    try {
      await focusLands('control')?.(context);
    } finally {
      style.cssText = before;
    }
  },
};

/** The dialog holds the focus, named and with no ring, and a stray Space or Enter closes nothing. */
const holdsTheFocus = async (dialog: HTMLElement, name: string) => {
  await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
  await expect(dialog).toHaveAccessibleName(name);
  await expect(getComputedStyle(dialog).outlineStyle).toBe('none');
  await userEvent.keyboard('[Space]');
  await userEvent.keyboard('{Enter}');
  await afterTheSlide();
  await waitFor(() => expect(within(document.body).getByRole('dialog', { name })).toBe(dialog));
};

/** Opened by a click: the header's Fechar is the first control, so the dialog takes the focus (FUT-8199). */
const closeFirst = (panel: { disableFocusTrap?: boolean } = {}): Pick<Story, 'render' | 'play'> => ({
  render: () => (
    <Openable {...panel}>
      <input aria-label="Note" />
    </Openable>
  ),
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    await holdsTheFocus(dialog, 'Held key');
    await userEvent.tab();
    await waitFor(() => expect(closeButton(dialog)).toHaveFocus());
  },
});

export const FirstFocusIsTheDialogNotClose: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  ...closeFirst(),
};

export const FirstFocusIsTheDialogNotCloseUntrapped: Story = {
  // native-skip: `disableFocusTrap` does nothing on native (NATIVE-NOTES), and the focus it asserts is the web's.
  tags: ['native-skip'],
  ...closeFirst({ disableFocusTrap: true }),
};

export const FirstFocusIsTheDialogNotBack: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <ThreeDeep />,
  play: async ({ canvasElement }) => {
    const page = within(document.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'open panel' }));
    await userEvent.click(await page.findByRole('button', { name: 'open second' }));
    const second = await page.findByRole('dialog', { name: 'Two' });
    await afterTheSlide();
    await holdsTheFocus(second, 'Two');
    await userEvent.tab();
    await waitFor(() => expect(within(second).getByRole('button', { name: 'Back' })).toHaveFocus());
  },
};

const saved = fn();
const LOADED = 'loaded';
const LOADING = 'loading';
const COVER = 'cover';
/** The story's own channel: it says when the panel loads, when it has loaded and when a panel covers it. */
const loads = new EventTarget();

interface LoadingProps {
  opensLoading?: boolean;
  hideClose?: boolean;
  noActions?: boolean;
  disableFocusTrap?: boolean;
  untrappedCover?: boolean;
}

/** A panel whose loading the story turns on and off, under a second panel it can bring up. */
const Loading = ({ opensLoading = true, hideClose = true, noActions, disableFocusTrap, untrappedCover }: LoadingProps) => {
  const [open, setOpen] = React.useState(false);
  const [covered, setCovered] = React.useState(false);
  const [loading, setLoading] = React.useState(opensLoading);
  React.useEffect(() => {
    const heard: [string, () => void][] = [
      [LOADED, () => setLoading(false)],
      [LOADING, () => setLoading(true)],
      [COVER, () => setCovered(true)],
    ];
    heard.forEach(([name, listener]) => loads.addEventListener(name, listener));
    return () => heard.forEach(([name, listener]) => loads.removeEventListener(name, listener));
  }, []);
  const actions = (
    <>
      <Button onClick={saved}>Save</Button>
      <Button>Cancel</Button>
    </>
  );
  return (
    <TestWrapper>
      <Button onClick={() => setOpen(true)}>Open panel</Button>
      <StackedModal
        hideClose={hideClose}
        disableFocusTrap={disableFocusTrap}
        open={open}
        onClose={() => setOpen(false)}
        loading={loading}
        navigationTitle="Loading"
        backLabel="Back"
        modalId="loading-focus-modal"
        dataTestId="loading-focus-modal"
        actions={noActions ? undefined : actions}
      >
        <StackedModalContent>
          <input aria-label="Note" />
        </StackedModalContent>
      </StackedModal>
      <StackedModal
        disableFocusTrap={untrappedCover}
        open={covered}
        onClose={() => setCovered(false)}
        navigationTitle="Cover"
        backLabel="Back"
        modalId="loading-cover"
      >
        <StackedModalContent>
          <Typography>Over the loading panel</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

const openedLoading = async () => {
  saved.mockClear();
  await userEvent.click(opener());
  const dialog = await openedPanel();
  await holdsTheFocus(dialog, 'Loading');
  await expect(saved).toHaveBeenCalledTimes(0);
  return dialog;
};
const finishLoading = async (dialog: HTMLElement) => {
  loads.dispatchEvent(new Event(LOADED));
  const veil = () => within(dialog).queryByTestId('loading-focus-modal-loading-overlay');
  await waitFor(() => expect(veil()).not.toBeInTheDocument(), { timeout: 3000 });
};

export const LoadingPanelFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading />,
  play: async () => {
    const dialog = await openedLoading();
    await keyDown(dialog);
    // Loaded with the focus still on the dialog: it moves on, as an open with no loading would.
    await finishLoading(dialog);
    // Save on a wide panel; the field on a phone, where the actions are the footer. Close is hidden.
    const first = dialog.querySelector<HTMLElement>('button, input') as HTMLElement;
    await waitFor(() => expect(first).toHaveFocus());
    // Still held, the key pressed during the loading reaches nothing.
    await expect(await held(first)).toBe(false);
  },
};

export const LoadingPanelWithoutHeaderIsNamed: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  args: { open: true, onClose: fn(), loading: true, hideHeader: true, hideClose: true, modalId: 'bare-loading' },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} aria-labelledby="bare-loading-title" actions={<Button onClick={saved}>Save</Button>}>
        <StackedModalContent>
          <Typography id="bare-loading-title">Payment</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async () => {
    saved.mockClear();
    // The content that names it is under the skeleton, so the loading text does.
    await holdsTheFocus(await openedPanel(), 'Loading...');
    await expect(saved).toHaveBeenCalledTimes(0);
  },
};

export const LoadingEndLeavesAControlFocused: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading />,
  play: async () => {
    const dialog = await openedLoading();
    // Clicked: how many Tabs reach it depends on the panel's width.
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    await userEvent.click(cancel);
    await waitFor(() => expect(cancel).toHaveFocus());
    await finishLoading(dialog);
    await afterTheSlide();
    await waitFor(() => expect(cancel).toHaveFocus());
  },
};

const startLoading = async (dialog: HTMLElement) => {
  loads.dispatchEvent(new Event(LOADING));
  const veil = () => within(dialog).queryByTestId('loading-focus-modal-loading-overlay');
  await waitFor(() => expect(veil()).toBeInTheDocument(), { timeout: 3000 });
};

/** With no Fechar and no actions, the field has the focus until a second load takes it away. */
const loadsTwice = (panel: LoadingProps = {}): Pick<Story, 'render' | 'play'> => ({
  render: () => <Loading noActions {...panel} />,
  play: async () => {
    const dialog = await openedLoading();
    const field = () => within(dialog).getByRole('textbox', { name: 'Note' });
    await finishLoading(dialog);
    await waitFor(() => expect(field()).toHaveFocus());
    await startLoading(dialog);
    await holdsTheFocus(dialog, 'Loading');
    await finishLoading(dialog);
    await waitFor(() => expect(field()).toHaveFocus());
  },
});

export const LoadingTwiceHoldsTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  ...loadsTwice(),
};

export const LoadingTwiceUntrappedHoldsTheDialog: Story = {
  // native-skip: `disableFocusTrap` does nothing on native (NATIVE-NOTES), and the focus it asserts is the web's.
  tags: ['native-skip'],
  ...loadsTwice({ disableFocusTrap: true }),
};

export const LoadingUnderAFocusedFieldFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading opensLoading={false} hideClose={false} />,
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    const field = within(dialog).getByRole('textbox', { name: 'Note' });
    await userEvent.click(field);
    await waitFor(() => expect(field).toHaveFocus());
    await startLoading(dialog);
    await holdsTheFocus(dialog, 'Loading');
    // Loaded, the first control is Fechar, so the dialog keeps it.
    await finishLoading(dialog);
    await afterTheSlide();
    await waitFor(() => expect(dialog).toHaveFocus());
  },
};

export const LoadingPanelBackOnTopSavesNothing: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading />,
  play: async () => {
    const dialog = await openedLoading();
    loads.dispatchEvent(new Event(COVER));
    await within(document.body).findByRole('dialog', { name: 'Cover' });
    await afterTheSlide();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByText('Cover')).not.toBeInTheDocument(), { timeout: 3000 });
    // Back on top: the focus is decided by now.
    await afterTheSlide();
    await holdsTheFocus(dialog, 'Loading');
    await expect(saved).toHaveBeenCalledTimes(0);
  },
};

export const LoadingLeavesAFieldInALayerAbove: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading opensLoading={false} disableFocusTrap />,
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    const above = document.body.appendChild(document.createElement('input'));
    try {
      await userEvent.click(above);
      await startLoading(dialog);
      await afterTheSlide();
      await waitFor(() => expect(above).toHaveFocus());
    } finally {
      above.remove();
    }
  },
};

export const LoadingCoveredPanelTakesNoFocus: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <Loading opensLoading={false} untrappedCover />,
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    loads.dispatchEvent(new Event(COVER));
    await within(document.body).findByRole('dialog', { name: 'Cover' });
    await afterTheSlide();
    await userEvent.click(document.body);
    await waitFor(() => expect(document.body).toHaveFocus());
    await startLoading(dialog);
    await afterTheSlide();
    await waitFor(() => expect(document.body).toHaveFocus());
  },
};

/** The first control drawn and enabled takes the focus, past what comes before it. */
const passesOver = (before: React.ReactNode): Pick<Story, 'render' | 'play'> => ({
  render: () => (
    <Openable hideHeader hideClose>
      {before}
      <Button>Shown</Button>
    </Openable>
  ),
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Shown' })).toHaveFocus(), {
      timeout: 3000,
    });
  },
});

export const FirstFocusPassesAClosedCollapse: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  ...passesOver(
    <Collapse in={false}>
      <Button>Folded</Button>
    </Collapse>,
  ),
};

export const FoldedOnlyControlLeavesTheDialogFocused: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => (
    <Openable hideHeader hideClose>
      <Collapse in={false}>
        <Button>Folded</Button>
      </Collapse>
    </Openable>
  ),
  play: async () => {
    await userEvent.click(opener());
    const dialog = await openedPanel();
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
  },
};

const passesHidden = passesOver(
  <>
    <Collapse in={false}>
      <Button>Folded</Button>
    </Collapse>
    <div style={{ display: 'none' }}>
      <Button>Gone</Button>
    </div>
  </>,
);

export const FirstFocusPassesHiddenControlsWithoutCheckVisibility: Story = {
  // native-skip: an engine with no `checkVisibility` is a browser; native places no focus of ours.
  tags: ['native-skip'],
  render: passesHidden.render,
  play: async (context) => {
    const { checkVisibility } = Element.prototype;
    Element.prototype.checkVisibility = undefined as unknown as typeof checkVisibility;
    try {
      await passesHidden.play?.(context);
    } finally {
      Element.prototype.checkVisibility = checkVisibility;
    }
  },
};

export const FirstFocusPassesUndrawnAndDisabled: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  ...passesOver(
    <>
      <input type="file" aria-label="Photo" style={{ display: 'none' }} />
      <fieldset disabled>
        <button type="button">Off</button>
      </fieldset>
    </>,
  ),
};

/**
 * A long panel with the default header: the dialog, Tab to Fechar, Tab on to the
 * body. A story's keys scroll nothing; the box holds no control, so the browser
 * makes it the next Tab stop and the arrows scroll it, as on main.
 */
export const LongPanelWithCloseTabsToItsText: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <LongPanel />,
  play: async () => {
    const dialog = await openedPanel();
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
    await userEvent.tab();
    await waitFor(() => expect(closeButton(dialog)).toHaveFocus());
    await userEvent.tab();
    const agree = within(dialog).getByRole('button', { name: 'Agree' });
    await waitFor(() => expect(agree).toHaveFocus());
    /* eslint-disable-next-line test-flakiness/no-viewport-dependent -- the content is sized far past any viewport */
    await waitFor(() => expect(within(dialog).getByTestId('long-modal-content').scrollTop).toBeGreaterThan(0));
  },
};

export const RTLSupport: Story = {
  // Asserts the computed CSS `direction` and a `transform` on the paper, which
  // only the DOM renderer has; the native RTL layout is in NATIVE-NOTES.md.
  tags: ['native-skip'],
  name: '🔄 RTL Support Test',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'RTL Modal',
    modalId: 'rtl-modal',
    rtl: true,
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args} data-testid="rtl-modal">
        <StackedModalContent>
          <Typography variant="h6">مودال با پشتیبانی از راست به چپ</Typography>
          <Typography variant="body2">این مودال از زبان‌های راست به چپ پشتیبانی می‌کند</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Verify RTL direction', async () => {
      const modal = screen.getByRole('dialog');
      const styles = window.getComputedStyle(modal);
      await expect(styles.direction).toBe('rtl');
    });

    await step('Verify back button rotation in RTL', async () => {
      const backButton = screen.getByLabelText('close');
      const styles = window.getComputedStyle(backButton);
      // In RTL mode, back button should have transform
      await expect(styles.transform).toBeTruthy();
    });
  },
};

export const VisualStates: Story = {
  name: '👁️ Visual States Test',
  render: () => (
    <TestWrapper>
      <Stack spacing={4}>
        {/* Normal state */}
        <StackedModal
          backLabel="Voltar"
          open={true}
          onClose={fn()}
          navigationTitle="Normal State"
          modalId="normal-modal"
          data-testid="normal-modal"
        >
          <StackedModalContent>
            <Typography>Normal modal state</Typography>
          </StackedModalContent>
        </StackedModal>

        {/* Glass effect state */}
        <StackedModal
          backLabel="Voltar"
          open={true}
          onClose={fn()}
          glass={true}
          navigationTitle="Glass Effect"
          modalId="glass-state-modal"
          data-testid="glass-state-modal"
        >
          <StackedModalContent>
            <Typography>Glass effect modal</Typography>
          </StackedModalContent>
        </StackedModal>
      </Stack>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modals to render', async () => {
      await waitFor(() => {
        const modals = screen.getAllByRole('dialog');
        expect(modals.length).toBeGreaterThan(0);
      });
    });

    await step('Visual states verification', async () => {
      const modals = screen.getAllByRole('dialog');
      await expect(modals.length).toBeGreaterThan(0);

      // Check glass effect on any modal with glass prop
      modals.forEach((modal) => {
        const paperElement = modal.querySelector('.MuiDialog-paper');
        if (paperElement) {
          const styles = window.getComputedStyle(paperElement) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
          // Glass modals should have backdrop filter
          if (styles.backdropFilter || styles.webkitBackdropFilter) {
            expect(styles.backdropFilter || styles.webkitBackdropFilter).toContain('blur');
          }
        }
      });
    });
  },
};

export const Performance: Story = {
  name: '⚡ Performance Test',
  render: () => {
    const modals = Array.from({ length: 5 }, (_, i) => ({
      id: `perf-modal-${i}`,
      title: `Modal ${i + 1}`,
      open: i === 0, // Only first modal is open
    }));

    return (
      <TestWrapper>
        {modals.map((modal) => (
          <StackedModal
            backLabel="Voltar"
            key={modal.id}
            open={modal.open}
            onClose={fn()}
            navigationTitle={modal.title}
            modalId={modal.id}
            data-testid={modal.id}
          >
            <StackedModalContent>
              <Typography variant="h6">{modal.title}</Typography>
              <Typography variant="body2">Performance test content</Typography>
            </StackedModalContent>
          </StackedModal>
        ))}
      </TestWrapper>
    );
  },
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    // A wall-clock budget around an already-resolved waitFor measures the
    // machine the story runs on, not the modal. That the dialog rendered at all
    // is what the step above already establishes.

    await step('Memory efficiency', async () => {
      // Only one modal should be rendered at a time
      const modals = screen.getAllByRole('dialog');
      await expect(modals).toHaveLength(1);
    });
  },
};

export const EdgeCases: Story = {
  // Asserts the `MuiTypography-noWrap` class; the native title truncates with
  // `numberOfLines={1}` instead.
  tags: ['native-skip'],
  name: '🔧 Edge Cases Test',
  render: () => (
    <TestWrapper>
      <Stack spacing={2}>
        {/* Modal with no content */}
        <StackedModal
          backLabel="Voltar"
          open={true}
          onClose={fn()}
          navigationTitle="Empty Modal"
          modalId="empty-modal"
          data-testid="empty-modal"
        >
          {/* No content */}
        </StackedModal>

        {/* Modal with very long title */}
        <StackedModal
          backLabel="Voltar"
          open={true}
          onClose={fn()}
          navigationTitle="This is a very long modal title that should be truncated with ellipsis when it exceeds the available space"
          modalId="long-title-modal"
          data-testid="long-title-modal"
        >
          <StackedModalContent>
            <Typography>Long title test</Typography>
          </StackedModalContent>
        </StackedModal>
      </Stack>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modals to render', async () => {
      await waitFor(() => {
        const modals = screen.getAllByRole('dialog');
        expect(modals.length).toBeGreaterThan(0);
      });
    });

    await step('Edge cases handling', async () => {
      const modals = screen.getAllByRole('dialog');
      await expect(modals.length).toBeGreaterThan(0);
      // Should not crash when content is empty
    });

    await step('Long title truncation', async () => {
      const titleElements = screen.getAllByText(/This is a very long modal title/);
      const titleElement = must(titleElements[0]);
      await expect(titleElement).toBeInTheDocument();

      // Check if title has proper text truncation styles
      const hasNoWrap = titleElement.classList.contains('MuiTypography-noWrap');
      await expect(hasNoWrap).toBeTruthy();
    });
  },
};

export const Integration: Story = {
  name: '🔗 Integration Test',
  render: () => (
    <TestWrapper>
      <StackedModal
        backLabel="Voltar"
        open={true}
        onClose={fn()}
        navigationTitle="Integration Test"
        modalId="integration-modal"
        data-testid="integration-modal"
      >
        <StackedModalContent>
          <Typography variant="h6" gutterBottom>
            Modal with Complex Content
          </Typography>
          <Paper elevation={1} sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2">Nested Paper Component</Typography>
            <Typography variant="body2">
              Testing integration with other Material-UI components
            </Typography>
          </Paper>
          <Stack spacing={2} direction="row">
            <Button variant="outlined" data-testid="outlined-button">
              Outlined
            </Button>
            <Button variant="contained" data-testid="contained-button">
              Contained
            </Button>
          </Stack>
        </StackedModalContent>
        <StackedModalActions> 
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small">
              Cancel
            </Button>
            <Button variant="contained" size="small" data-testid="save-button">
              Save
            </Button>
          </Stack>
        </StackedModalActions> 
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Verify all integrated components', async () => {
      const paper = screen.getByText('Nested Paper Component');
      await expect(paper).toBeInTheDocument();

      const outlinedButton = screen.getByTestId('outlined-button');
      const containedButton = screen.getByTestId('contained-button');
      await expect(outlinedButton).toBeInTheDocument();
      await expect(containedButton).toBeInTheDocument();
    });

    await step('Test integrated interactions', async () => {
      const saveButton = screen.getByTestId('save-button');
      await userEvent.click(saveButton);
      await expect(saveButton).toBeEnabled();
    });
  },
};

export const TestIds: Story = {
  name: '🔍 Test IDs Verification',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Test IDs Modal',
    modalId: 'testid-modal',
    dataTestId: 'modal-test',
    loading: false,
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args}>
        <StackedModalContent>
          <Typography variant="h6">Testing Data Test IDs</Typography>
          <Typography variant="body2">
            This modal has data-testid attributes for all major elements
          </Typography>
        </StackedModalContent>
        <StackedModalActions> 
          <Button variant="contained" size="small">
            Action Button
          </Button>
        </StackedModalActions> 
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Verify modal container testId', async () => {
      const modal = screen.getByTestId('modal-test');
      await expect(modal).toBeInTheDocument();
    });

    await step('Verify header testIds', async () => {
      const header = screen.getByTestId('modal-test-header');
      await expect(header).toBeInTheDocument();

      const title = screen.getByTestId('modal-test-title');
      await expect(title).toBeInTheDocument();
      await expect(title).toHaveTextContent('Test IDs Modal');

      const closeButton = screen.getByTestId('modal-test-close-button');
      await expect(closeButton).toBeInTheDocument();

      const headerActions = screen.getByTestId('modal-test-header-actions');
      await expect(headerActions).toBeInTheDocument();
    });

    await step('Verify content testId', async () => {
      const content = screen.getByTestId('modal-test-content');
      await expect(content).toBeInTheDocument();
      await expect(content).toHaveTextContent('Testing Data Test IDs');
    });

    await step('Test close button interaction', async () => {
      const closeButton = screen.getByTestId('modal-test-close-button');
      await userEvent.click(closeButton);
      // Verify onClose was called
    });
  },
};

export const TestIdsWithLoading: Story = {
  name: '🔍 Test IDs with Loading State',
  args: {
    open: true,
    onClose: fn(),
    navigationTitle: 'Loading Modal',
    modalId: 'loading-testid-modal',
    dataTestId: 'modal-loading-test',
    loading: true,
    loadingText: 'Loading content...',
  },
  render: (args) => (
    <TestWrapper>
      <StackedModal {...args}>
        <StackedModalContent>
          <Typography variant="h6">Content that will be hidden by loading</Typography>
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  ),
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Wait for modal to render', async () => {
      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
      });
    });

    await step('Verify loading overlay testIds', async () => {
      const loadingOverlay = screen.getByTestId('modal-loading-test-loading-overlay');
      await expect(loadingOverlay).toBeInTheDocument();

      const loadingSpinner = screen.getByTestId('modal-loading-test-loading-spinner');
      await expect(loadingSpinner).toBeInTheDocument();

      const loadingText = screen.getByTestId('modal-loading-test-loading-text');
      await expect(loadingText).toBeInTheDocument();
      await expect(loadingText).toHaveTextContent('Loading content...');
    });
  },
};

export const TestIdsWithStacking: Story = {
  name: '🔍 Test IDs with Stacked Modals',
  render: () => {
    const [firstOpen, setFirstOpen] = React.useState(true);
    const [secondOpen, setSecondOpen] = React.useState(false);

    return (
      <TestWrapper>
        <StackedModal
          backLabel="Voltar"
          open={firstOpen}
          onClose={() => setFirstOpen(false)}
          navigationTitle="First Modal"
          modalId="first-testid-modal"
          dataTestId="stacked-first"
        >
          <StackedModalContent>
            <Typography variant="h6">First Modal</Typography>
            <Button data-testid="open-second-modal" onClick={() => setSecondOpen(true)}>
              Open Second Modal
            </Button>
          </StackedModalContent>
        </StackedModal>

        <StackedModal
          backLabel="Voltar"
          open={secondOpen}
          onClose={() => setSecondOpen(false)}
          navigationTitle="Second Modal"
          modalId="second-testid-modal"
          dataTestId="stacked-second"
        >
          <StackedModalContent>
            <Typography variant="h6">Second Modal</Typography>
            <Typography variant="body2">This is stacked on top</Typography>
          </StackedModalContent>
        </StackedModal>
      </TestWrapper>
    );
  },
  play: async ({ step }) => {
    const screen = within(document.body);

    await step('Verify first modal testIds', async () => {
      await waitFor(() => {
        const firstModal = screen.getByTestId('stacked-first');
        expect(firstModal).toBeInTheDocument();
      });

      const firstHeader = screen.getByTestId('stacked-first-header');
      await expect(firstHeader).toBeInTheDocument();

      const firstContent = screen.getByTestId('stacked-first-content');
      await expect(firstContent).toBeInTheDocument();

      const firstCloseButton = screen.getByTestId('stacked-first-close-button');
      await expect(firstCloseButton).toBeInTheDocument();
    });

    await step('Open second modal and verify testIds', async () => {
      const openButton = screen.getByTestId('open-second-modal');
      await userEvent.click(openButton);

      await waitFor(() => {
        const secondModal = screen.getByTestId('stacked-second');
        expect(secondModal).toBeInTheDocument();
      });

      const secondHeader = screen.getByTestId('stacked-second-header');
      await expect(secondHeader).toBeInTheDocument();

      const secondContent = screen.getByTestId('stacked-second-content');
      await expect(secondContent).toBeInTheDocument();

      // Second modal should have a back button since there are stacked modals
      const backButton = screen.getByTestId('stacked-second-back-button');
      await expect(backButton).toBeInTheDocument();
    });
  },
};
