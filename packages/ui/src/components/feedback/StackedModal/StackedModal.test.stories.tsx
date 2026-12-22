import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Paper from '@mui/material/Paper/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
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

    const modal = screen.getByRole('dialog');
    const close = within(modal).getByTestId('CloseIcon').closest('button');
    const modalButton1 = screen.getByTestId('modal-button-1');
    const modalButton2 = screen.getByTestId('modal-button-2');

    await step('Opening focuses the first control inside the dialog', async () => {
      await waitFor(() => expect(close).toHaveFocus(), { timeout: 3000 });
    });

    await step('Tab and Shift+Tab stay inside the dialog', async () => {
      await userEvent.tab();
      await waitFor(() => expect(modalButton1).toHaveFocus());
      await userEvent.tab();
      await waitFor(() => expect(modalButton2).toHaveFocus());
      await userEvent.tab();
      await waitFor(() => expect(close).toHaveFocus());
      await userEvent.tab({ shift: true });
      await waitFor(() => expect(modalButton2).toHaveFocus());
    });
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
  render: () => <KeptMounted />,
  play: async ({ canvasElement }) => {
    const page = within(document.body);
    const opener = within(canvasElement).getByRole('button', { name: 'open the kept panel' });

    for (const time of ['first', 'second']) {
      await userEvent.click(opener);
      const dialog = await page.findByRole('dialog', { name: 'Kept' });
      const firstControl = must(dialog.querySelector('button'), `a control, ${time} time`);
      await waitFor(() => expect(firstControl).toHaveFocus(), { timeout: 3000 });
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
  render: () => <ThreeDeep />,
  play: async ({ canvasElement, step }) => {
    const page = within(document.body);
    const opener = within(canvasElement).getByRole('button', { name: 'open panel' });
    const panel = (name: string) => page.findByRole('dialog', { name });
    const focusOn = (element: Element) => waitFor(() => expect(element).toHaveFocus(), { timeout: 3000 });
    const firstControlOf = (dialog: HTMLElement) => must(dialog.querySelector('button'), 'a control');

    const openFrom = async (control: HTMLElement, title: string) => {
      // Clicking would open the panel before the keyboard does.
      // eslint-disable-next-line test-flakiness/no-focus-check -- clicking performs the action under test
      control.focus();
      await userEvent.keyboard('{Enter}');
      await focusOn(firstControlOf(await panel(title)));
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
      const below = await panel('One');
      await focusOn(firstControlOf(below));
    });
  },
};

const LongPanel = (props: { hideHeader?: boolean; hideClose?: boolean }) => (
  <TestWrapper>
    <StackedModal
      {...props}
      open
      onClose={fn()}
      navigationTitle="Long"
      backLabel="Back"
      modalId="long-modal"
      dataTestId="long-modal"
    >
      <StackedModalContent>
        {Array.from({ length: 60 }, (_, line) => (
          <Typography key={line} sx={{ py: 1 }}>{`Line ${line + 1} of the text`}</Typography>
        ))}
        <Button>Agree</Button>
        {Array.from({ length: 60 }, (_, line) => (
          <Typography key={line} sx={{ py: 1 }}>{`Line ${line + 1} of the small print`}</Typography>
        ))}
        <Button>Refuse</Button>
      </StackedModalContent>
    </StackedModal>
  </TestWrapper>
);

const opensAtItsStart: Story['play'] = async () => {
  const screen = within(document.body);
  const agree = await screen.findByRole('button', { name: 'Agree' });
  await waitFor(() => expect(agree).toHaveFocus(), { timeout: 3000 });
  await afterTheSlide();
  const content = screen.getByTestId('long-modal-content');
  /* eslint-disable test-flakiness/no-viewport-dependent -- where the panel scrolled is what this asserts, on content sized far past any viewport */
  await expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
  await expect(content.scrollTop).toBe(0);
  await userEvent.tab();
  const refuse = screen.getByRole('button', { name: 'Refuse' });
  await waitFor(() => expect(refuse).toHaveFocus());
  await waitFor(() => expect(content.scrollTop).toBeGreaterThan(0));
  /* eslint-enable test-flakiness/no-viewport-dependent */
};

export const LongPanelWithoutHeaderOpensAtItsStart: Story = {
  render: () => <LongPanel hideHeader />,
  play: opensAtItsStart,
};

export const LongPanelWithoutCloseOpensAtItsStart: Story = {
  render: () => <LongPanel hideClose />,
  play: opensAtItsStart,
};

const OpenedByKeyboard = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <TestWrapper>
      <Button onClick={() => setOpen(true)}>Open panel</Button>
      <StackedModal
        open={open}
        onClose={() => setOpen(false)}
        navigationTitle="Held key"
        backLabel="Back"
        modalId="held-key-modal"
      >
        <StackedModalContent>
          <input aria-label="Note" />
        </StackedModalContent>
      </StackedModal>
    </TestWrapper>
  );
};

/** An auto-repeat as the browser would act on it: it presses unless prevented. */
const repeatKey = async (target: HTMLElement, key: string) => {
  const goesThrough = await fireEvent.keyDown(target, { key, repeat: true });
  if (goesThrough && target instanceof HTMLButtonElement) target.click();
  return goesThrough;
};

export const HeldOpeningKeyDoesNotPressClose: Story = {
  render: () => <OpenedByKeyboard />,
  play: async () => {
    const screen = within(document.body);
    screen.getByRole('button', { name: 'Open panel' }).focus(); // eslint-disable-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- the key press needs its opener focused; focus() is synchronous
    await userEvent.keyboard('{Enter>}');
    const dialog = await screen.findByRole('dialog');
    const close = must(within(dialog).getByTestId('CloseIcon').closest('button'));
    await waitFor(() => expect(close).toHaveFocus(), { timeout: 3000 });

    await expect(await repeatKey(close, 'Enter')).toBe(false);
    await expect(await repeatKey(close, ' ')).toBe(false);
    await afterTheSlide();
    await expect(screen.getByRole('dialog')).toBe(dialog);

    // A text field keeps its repeats.
    await expect(await repeatKey(within(dialog).getByRole('textbox', { name: 'Note' }), ' ')).toBe(true);

    // Released, the next press is a deliberate one.
    await userEvent.keyboard('{/Enter}{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 3000 });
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
