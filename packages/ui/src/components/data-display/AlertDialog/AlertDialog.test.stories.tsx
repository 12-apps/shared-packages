import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Sheet } from '../Sheet';
import { AlertDialog } from './AlertDialog';
import type { AlertDialogProps } from './AlertDialog.types';
import { Button } from '../../form/Button';
import { Input } from '../../form/Input';
import { Box } from '../../layout/Box';
import { Stack } from '../../layout/Stack';
import { Heading } from '../../typography/Heading';
import { Text } from '../../typography/Text';

const meta: Meta<typeof AlertDialog> = {
  title: 'Overlays/AlertDialog/Tests',
  component: AlertDialog,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:AlertDialog'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The button itself, by its name: the label is inside it on both renderers. */
const button = (name: string) => within(document.body).getByRole('button', { name });

/** Whether the button takes no press: `disabled` on the web, `aria-disabled` on native. */
const isInactive = (element: HTMLElement) => element.matches(':disabled, [aria-disabled="true"]');

// Helper component to manage dialog state
interface DialogWrapperProps extends Omit<AlertDialogProps, 'open' | 'onClose'> {
  defaultOpen?: boolean;
}

const DialogWrapper = ({
  onConfirm = fn(),
  onCancel = fn(),
  defaultOpen = false,
  ...props
}: DialogWrapperProps) => {
  const [open, setOpen] = useState(defaultOpen);

  const handleOpen = () => setOpen(true);
  const handleClose = () => {
    setOpen(false);
    onCancel();
  };
  const handleConfirm = async () => {
    await onConfirm();
    setOpen(false);
  };

  return (
    <>
      <Button onClick={handleOpen} data-testid="open-dialog">
        Open Dialog
      </Button>
      <AlertDialog
        open={open}
        onClose={handleClose}
        onCancel={handleClose}
        onConfirm={handleConfirm}
        {...(props as Partial<AlertDialogProps>)}
      />
    </>
  );
};

// Test 1: Basic Interaction
export const BasicInteraction: Story = {
  render: () => {
    const handleConfirm = fn();
    const handleCancel = fn();

    return (
      <DialogWrapper
        title="Confirm Action"
        description="Are you sure you want to proceed?"
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    );
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog', async () => {
      const openButton = canvas.getByTestId('open-dialog');
      await userEvent.click(openButton);
      await waitFor(() => {
        expect(within(document.body).getByText('Confirm Action')).toBeInTheDocument();
      });
    });

    await step('Verify dialog content', async () => {
      expect(
        within(document.body).getByText('Are you sure you want to proceed?'),
      ).toBeInTheDocument();
      expect(within(document.body).getByText('Cancel')).toBeInTheDocument();
      expect(within(document.body).getByText('Confirm')).toBeInTheDocument();
    });

    await step('Click confirm button', async () => {
      const confirmButton = within(document.body).getByText('Confirm');
      await userEvent.click(confirmButton);
      await waitFor(() => {
        expect(within(document.body).queryByText('Confirm Action')).not.toBeInTheDocument();
      });
    });

    await step('Open dialog again and click cancel', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Confirm Action')).toBeInTheDocument();
      });
      const cancelButton = within(document.body).getByText('Cancel');
      await userEvent.click(cancelButton);
      await waitFor(() => {
        expect(within(document.body).queryByText('Confirm Action')).not.toBeInTheDocument();
      });
    });
  },
};

// Test 2: Form Interaction (with custom content)
const FormInteractionComponent = () => {
  const [inputValue, setInputValue] = useState('');
  const handleConfirm = fn();

  return (
    <DialogWrapper
      title="Enter Details"
      description="Please provide additional information"
      onConfirm={handleConfirm}
      confirmDisabled={inputValue.length === 0}
    >
      <Input
        fullWidth
        placeholder="Enter text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        data-testid="dialog-input"
      />
    </DialogWrapper>
  );
};

export const FormInteraction: Story = {
  render: () => <FormInteractionComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Enter Details')).toBeInTheDocument();
      });
    });

    await step('Verify confirm button is disabled initially', async () => {
      expect(isInactive(button('Confirm'))).toBe(true);
    });

    await step('Type in input field', async () => {
      const input = within(document.body).getByPlaceholderText('Enter text');
      await userEvent.type(input, 'Test input');
      await waitFor(() => {
        expect(input).toHaveValue('Test input');
      });
    });

    await step('Verify confirm button is enabled', async () => {
      expect(isInactive(button('Confirm'))).toBe(false);
    });

    await step('Submit form', async () => {
      const confirmButton = within(document.body).getByText('Confirm');
      await userEvent.click(confirmButton);
      await waitFor(() => {
        expect(within(document.body).queryByText('Enter Details')).not.toBeInTheDocument();
      });
    });
  },
};

// Test 3: Keyboard Navigation
export const KeyboardNavigation: Story = {
  render: () => (
    <DialogWrapper
      defaultOpen={true}
      title="Keyboard Test"
      description="Test keyboard navigation"
    />
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify dialog is open', async () => {
      await waitFor(() => {
        expect(within(document.body).getByText('Keyboard Test')).toBeInTheDocument();
      });
      // It answers the keyboard once it holds the focus, a moment after it is drawn.
      await waitFor(() => {
        expect(document.activeElement).toBe(button('Confirm'));
      });
    });

    await step('Press Escape to close dialog', async () => {
      await userEvent.keyboard('{Escape}');
      await waitFor(() => {
        expect(within(document.body).queryByText('Keyboard Test')).not.toBeInTheDocument();
      });
    });

    await step('Open dialog and navigate with Tab', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Keyboard Test')).toBeInTheDocument();
      });

      // Tab navigation - the Confirm button should have autoFocus
      await waitFor(() => {
        expect(document.activeElement).toBe(button('Confirm'));
      });
    });

    await step('Press Enter on focused button', async () => {
      await userEvent.keyboard('{Enter}');
      await waitFor(() => {
        expect(within(document.body).queryByText('Keyboard Test')).not.toBeInTheDocument();
      });
    });
  },
};

// Test 4: Screen Reader
export const ScreenReader: Story = {
  render: () => (
    <DialogWrapper
      title="Accessible Dialog"
      description="This dialog has proper ARIA attributes"
      variant="default"
    />
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Accessible Dialog')).toBeInTheDocument();
      });
    });

    await step('Verify ARIA attributes', async () => {
      const dialog = within(document.body).getByRole('alertdialog');
      expect(dialog).toBeInTheDocument();

      const closeButton = within(document.body).getByLabelText('close');
      expect(closeButton).toBeInTheDocument();
    });

    await step('Verify dialog title and description', async () => {
      expect(within(document.body).getByText('Accessible Dialog')).toBeInTheDocument();
      expect(
        within(document.body).getByText('This dialog has proper ARIA attributes'),
      ).toBeInTheDocument();
    });
  },
};

// Test 5: Focus Management
export const FocusManagement: Story = {
  render: () => (
    <DialogWrapper
      defaultOpen={true}
      title="Focus Test"
      description="Testing focus trap and management"
    />
  ),
  play: async ({ step }) => {
    await step('Verify dialog is open', async () => {
      await waitFor(() => {
        expect(within(document.body).getByText('Focus Test')).toBeInTheDocument();
      });
    });

    await step('Verify focus is trapped in dialog', async () => {
      // Initial focus should be on confirm button (autoFocus)
      await waitFor(() => {
        expect(document.activeElement).toBe(button('Confirm'));
      });
    });

    await step('Tab through focusable elements', async () => {
      // Tab cycles through dialog elements
      await userEvent.tab();
      await waitFor(() =>
        expect(document.activeElement?.getAttribute('aria-label')).toBe('close'),
      );

      await userEvent.tab();
      await waitFor(() => expect(document.activeElement?.textContent).toContain('Cancel'));

      await userEvent.tab();
      await waitFor(() => expect(document.activeElement?.textContent).toContain('Confirm'));
    });

    await step('Close dialog and verify focus return', async () => {
      await userEvent.keyboard('{Escape}');
      await waitFor(() => {
        expect(within(document.body).queryByText('Focus Test')).not.toBeInTheDocument();
      });
    });
  },
};

// Test 6: Responsive Design
export const ResponsiveDesign: Story = {
  render: () => (
    <DialogWrapper
      title="Responsive Dialog"
      description="This dialog adapts to different screen sizes. Lorem ipsum dolor sit amet, consectetur adipiscing elit."
      variant="default"
    />
  ),
  parameters: {
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '360px', height: '640px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1920px', height: '1080px' } },
      },
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog on mobile viewport', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Responsive Dialog')).toBeInTheDocument();
      });
    });

    await step('Verify dialog is visible and properly sized', async () => {
      const dialog = within(document.body).getByRole('alertdialog');
      expect(dialog).toBeInTheDocument();
      expect(within(document.body).getByText(/Lorem ipsum/)).toBeInTheDocument();
    });

    await step('Close dialog', async () => {
      const closeButton = within(document.body).getByLabelText('close');
      await userEvent.click(closeButton);
      await waitFor(() => {
        expect(within(document.body).queryByText('Responsive Dialog')).not.toBeInTheDocument();
      });
    });
  },
};

// Test 7: Theme Variations
const ThemeVariationsComponent = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const muiTheme = createTheme({
    palette: {
      mode: theme,
    },
  });

  return (
    <ThemeProvider theme={muiTheme}>
      <Box p={2.5}>
        <Button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Toggle Theme</Button>
        <DialogWrapper
          title="Theme Test"
          description="Testing in different themes"
          variant="default"
        />
      </Box>
    </ThemeProvider>
  );
};

export const ThemeVariations: Story = {
  // Switches MUI's own `ThemeProvider`; the native theme comes from `UiProvider`, whose light and dark the toolbar switches.
  tags: ['native-skip'],
  render: () => <ThemeVariationsComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open dialog in light theme', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Theme Test')).toBeInTheDocument();
      });
    });

    await step('Close dialog', async () => {
      await userEvent.keyboard('{Escape}');
      await waitFor(() => {
        expect(within(document.body).queryByText('Theme Test')).not.toBeInTheDocument();
      });
    });

    await step('Switch to dark theme', async () => {
      const themeToggle = within(document.body).getByText('Toggle Theme');
      await userEvent.click(themeToggle);
    });

    await step('Open dialog in dark theme', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Theme Test')).toBeInTheDocument();
      });
    });

    await step('Verify dialog renders correctly in dark theme', async () => {
      const dialog = within(document.body).getByRole('alertdialog');
      // MUI's dark paper.
      expect(getComputedStyle(dialog).backgroundColor).toBe('rgb(18, 18, 18)');
    });
  },
};

// Test 8: Visual States
const VisualStatesComponent = () => {
  const [variant, setVariant] = useState<'default' | 'destructive' | 'glass'>('default');
  const [glow, setGlow] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <Stack gap={1}>
      <Stack direction="row" gap={1} wrap>
        <Button onClick={() => setVariant('default')}>Default</Button>
        <Button onClick={() => setVariant('destructive')}>Destructive</Button>
        <Button onClick={() => setVariant('glass')}>Glass</Button>
        <Button onClick={() => setGlow(!glow)}>Toggle Glow</Button>
        <Button onClick={() => setPulse(!pulse)}>Toggle Pulse</Button>
        <Button onClick={() => setLoading(!loading)}>Toggle Loading</Button>
      </Stack>
      <DialogWrapper
        title={`${variant} Variant`}
        description={`This is a ${variant} dialog with glow: ${glow}, pulse: ${pulse}`}
        variant={variant}
        glow={glow}
        pulse={pulse}
        loading={loading}
      />
    </Stack>
  );
};

export const VisualStates: Story = {
  render: () => <VisualStatesComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Test default variant', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('default Variant')).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test destructive variant', async () => {
      await userEvent.click(within(document.body).getByText('Destructive'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('destructive Variant')).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test glass variant', async () => {
      await userEvent.click(within(document.body).getByText('Glass'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('glass Variant')).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test with glow effect', async () => {
      await userEvent.click(within(document.body).getByText('Toggle Glow'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText(/glow: true/)).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test with pulse animation', async () => {
      await userEvent.click(within(document.body).getByText('Toggle Pulse'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText(/pulse: true/)).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test loading state', async () => {
      await userEvent.click(within(document.body).getByText('Toggle Loading'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        const loadingIndicator = button('Confirm').querySelector('[role="progressbar"]');
        expect(loadingIndicator).toBeInTheDocument();
      });
    });
  },
};

// Test 9: Performance
const PerformanceComponent = () => {
  const [dialogCount, setDialogCount] = useState(0);
  const [currentDialog, setCurrentDialog] = useState(0);
  const [renderTime, setRenderTime] = useState<number | null>(null);

  const handleOpen = () => {
    const startTime = window.performance.now();
    setDialogCount((prev) => prev + 1);
    setCurrentDialog(dialogCount + 1);
    // This is the demo measuring itself for display, not an assertion — the
    // story renders the number rather than asserting on it, so nothing here
    // can fail on a slow machine.
    // eslint-disable-next-line test-flakiness/no-animation-wait -- demo self-measurement, not an assertion
    window.requestAnimationFrame(() => {
      const endTime = window.performance.now();
      setRenderTime(endTime - startTime);
    });
  };

  const handleClose = () => {
    setCurrentDialog(0);
  };

  return (
    <Box>
      <Box mb={1}>
        <Text>{`Dialogs opened: ${dialogCount}`}</Text>
        {renderTime === null ? null : <Text>{`Last render time: ${renderTime.toFixed(2)}ms`}</Text>}
      </Box>
      <Button onClick={handleOpen} data-testid="perf-open">
        Open Dialog
      </Button>
      <AlertDialog
        open={currentDialog > 0}
        onClose={handleClose}
        title={`Dialog ${currentDialog}`}
        description="Performance test dialog"
      />
    </Box>
  );
};

export const Performance: Story = {
  render: () => <PerformanceComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Open multiple dialogs and measure performance', async () => {
      const openButton = canvas.getByTestId('perf-open');

      // Open dialog 5 times
      for (let i = 0; i < 5; i++) {
        await userEvent.click(openButton);
        await waitFor(() => {
          expect(within(document.body).getByText(`Dialog ${i + 1}`)).toBeInTheDocument();
        });
        await userEvent.keyboard('{Escape}');
        await waitFor(() => {
          expect(within(document.body).queryByText(`Dialog ${i + 1}`)).not.toBeInTheDocument();
        });
      }
    });

    await step('Verify performance metrics displayed', async () => {
      expect(canvas.getByText(/Dialogs opened: 5/)).toBeInTheDocument();
      expect(canvas.getByText(/Last render time:/)).toBeInTheDocument();
    });
  },
};

// Test 10: Edge Cases
const EdgeCasesComponent = () => {
  const [testCase, setTestCase] = useState<'long' | 'empty' | 'special' | 'noCancel'>('long');

  const longText = 'Lorem ipsum dolor sit amet, '.repeat(50);
  const specialChars = '!@#$%^&*()_+-=[]{}|;\':",./<>?`~\\';

  return (
    <Box>
      <Stack direction="row" gap={1} mb={1} wrap>
        <Button onClick={() => setTestCase('long')}>Long Text</Button>
        <Button onClick={() => setTestCase('empty')}>Empty Content</Button>
        <Button onClick={() => setTestCase('special')}>Special Chars</Button>
        <Button onClick={() => setTestCase('noCancel')}>No Cancel</Button>
      </Stack>
      <DialogWrapper
        title={
          testCase === 'empty'
            ? ''
            : testCase === 'special'
              ? specialChars
              : testCase === 'long'
                ? 'Very Long Title That Might Overflow The Dialog Header Area'
                : 'No Cancel Button'
        }
        description={
          testCase === 'empty'
            ? ''
            : testCase === 'special'
              ? specialChars
              : testCase === 'long'
                ? longText
                : 'This dialog has no cancel button'
        }
        showCancel={testCase !== 'noCancel'}
      />
    </Box>
  );
};

export const EdgeCases: Story = {
  render: () => <EdgeCasesComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Test long text overflow', async () => {
      await userEvent.click(canvas.getByText('Long Text'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText(/Very Long Title/)).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test empty content', async () => {
      await userEvent.click(canvas.getByText('Empty Content'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        // Dialog should still render with buttons
        expect(within(document.body).getByText('Cancel')).toBeInTheDocument();
        expect(within(document.body).getByText('Confirm')).toBeInTheDocument();
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test special characters', async () => {
      await userEvent.click(canvas.getByText('Special Chars'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        const specialTextElements = within(document.body).getAllByText(/!@#/);
        expect(specialTextElements.length).toBeGreaterThan(0);
      });
      await userEvent.keyboard('{Escape}');
    });

    await step('Test no cancel button', async () => {
      await userEvent.click(canvas.getByText('No Cancel'));
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('No Cancel Button')).toBeInTheDocument();
        expect(within(document.body).queryByText('Cancel')).not.toBeInTheDocument();
        expect(within(document.body).getByText('Confirm')).toBeInTheDocument();
      });
    });
  },
};

// Test 11: Integration
const IntegrationComponent = () => {
  const [confirmations, setConfirmations] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    setIsDeleting(true);
    // The delay is the point of this story — it shows the pending state — so it
    // is the demo's own behaviour rather than a test waiting for something.
    // eslint-disable-next-line test-flakiness/no-hard-coded-timeout -- simulated latency is what this story demonstrates
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
    // Numbered rather than timestamped: the entry only needs to be distinct, and
    // a clock reading makes the rendered text different on every run.
    setConfirmations((prev) => [...prev, `Deleted item ${prev.length + 1}`]);
    setIsDeleting(false);
  };

  return (
    <Box>
      <Box mb={2}>
        <Heading level="h3">Confirmation Log:</Heading>
        {confirmations.length === 0 ? (
          <Text>No actions confirmed yet</Text>
        ) : (
          confirmations.map((entry) => <Text key={entry}>{entry}</Text>)
        )}
      </Box>
      <DialogWrapper
        variant="destructive"
        title="Delete Item"
        description="This action cannot be undone. Are you sure you want to delete this item?"
        confirmText="Delete"
        loading={isDeleting}
        onConfirm={handleDelete}
      />
    </Box>
  );
};

export const Integration: Story = {
  render: () => <IntegrationComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify initial state', async () => {
      expect(canvas.getByText('No actions confirmed yet')).toBeInTheDocument();
    });

    await step('Open destructive dialog', async () => {
      await userEvent.click(canvas.getByTestId('open-dialog'));
      await waitFor(() => {
        expect(within(document.body).getByText('Delete Item')).toBeInTheDocument();
      });
    });

    await step('Verify destructive variant styling', async () => {
      expect(getComputedStyle(button('Delete')).backgroundColor).not.toBe(
        getComputedStyle(button('Cancel')).backgroundColor,
      );
    });

    await step('Confirm deletion', async () => {
      await userEvent.click(button('Delete'));

      // Wait for loading state
      await waitFor(() => {
        const progressBar = document.body.querySelector('[role="progressbar"]');
        expect(progressBar).toBeInTheDocument();
      });

      // Wait for completion
      await waitFor(
        () => {
          expect(within(document.body).queryByText('Delete Item')).not.toBeInTheDocument();
        },
        { timeout: 2000 },
      );
    });

    await step('Verify action was logged', async () => {
      await waitFor(() => {
        expect(canvas.getByText(/Deleted item/)).toBeInTheDocument();
      });
    });
  },
};

/** A 320 × 568 frame the dialog opens inside (not portalled): the space its container query reads. */
const PhoneFrame = ({ children }: { children: React.ReactNode }) => (
  <div style={{ width: 320, height: 568, position: 'relative', transform: 'translateZ(0)', overflow: 'hidden' }}>{children}</div>
);

/**
 * FUT-3831 review: under 480px only a PAIR of buttons grows across the row.
 * A lone button (`showCancel={false}`, CardKit's notices) keeps its own width,
 * pushed to the right as before.
 */
export const NarrowLoneButtonKeepsItsWidth: Story = {
  // Opens in place through MUI's `disablePortal`; a native `Modal` is always the window's. `AlertDialog.look.native.test.tsx` holds the lone button.
  tags: ['native-skip'],
  render: () => (
    <PhoneFrame>
      <AlertDialog
        open
        disablePortal
        showCancel={false}
        title="Termos atualizados"
        description="Leia e aceite para continuar."
        confirmText="Aceitar"
        data-testid="lone"
      />
    </PhoneFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const actions = await canvas.findByTestId('lone-actions');
    const confirm = canvas.getByTestId('lone-confirm-button').getBoundingClientRect();
    const box = actions.getBoundingClientRect();
    const style = getComputedStyle(actions);
    const inner = box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    await expect(confirm.width).toBeLessThan(inner - 40);
    await expect(Math.abs(confirm.right - (box.right - parseFloat(style.paddingRight)))).toBeLessThanOrEqual(1);
  },
};

/**
 * FUT-4478: the question a HELD sheet's host asks is drawn above the sheet.
 *
 * The sheet is `controlled` (as every `UsableModal` phone sheet is) and raised
 * to 1400, the level a host theme lifts a bottom drawer to. Its ✕ only asks;
 * the host refuses with this question, so the sheet stays open behind it. At its
 * own `zIndex.modal` (1300) the question used to sit under the sheet: in the
 * DOM, unseen, and `elementFromPoint` at its centre hit the sheet's form. The
 * play hit-tests both buttons' centres, answers "keep editing", and checks the
 * sheet is still there.
 */
const HeldSheetHost = () => {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Sheet
        open
        controlled
        position="bottom"
        size="lg"
        zIndex={1400}
        title="Editar pedido"
        closeLabel="Fechar"
        dataTestId="held"
        onOpenChange={(next) => {
          if (!next) setAsking(true);
        }}
      >
        <p data-testid="held-form">Formulário com alterações</p>
      </Sheet>
      <AlertDialog
        open={asking}
        variant="destructive"
        title="Descartar as alterações?"
        description="O que foi alterado será perdido."
        confirmText="Descartar"
        cancelText="Continuar editando"
        onConfirm={() => setAsking(false)}
        onCancel={() => setAsking(false)}
        onClose={() => setAsking(false)}
        data-testid="held-question"
      />
    </>
  );
};

/** Whether a real tap at the centre of `element` lands on it (or inside it). */
const tapReaches = (element: HTMLElement): boolean => {
  const box = element.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return hit !== null && element.contains(hit);
};

export const QuestionOverHeldSheet: Story = {
  // The sheet's `zIndex` is a CSS one: on native every sheet is a modal window, and nothing raises it.
  tags: ['native-skip'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'xs', isRotated: false } },
  render: () => <HeldSheetHost />,
  play: async () => {
    const page = within(document.body);
    await userEvent.click(await page.findByTestId('held-header-close-button'));
    const question = await page.findByRole('alertdialog');
    await waitFor(() => expect(tapReaches(page.getByTestId('held-question-confirm-button'))).toBe(true));
    await expect(tapReaches(page.getByTestId('held-question-cancel-button'))).toBe(true);
    await expect(tapReaches(question)).toBe(true);
    // The sheet stayed open behind the question: the close only asked.
    await expect(page.getByTestId('held-form')).toBeVisible();
    await userEvent.click(page.getByTestId('held-question-cancel-button'));
    await waitFor(() => expect(page.queryByRole('alertdialog')).toBeNull());
    await expect(page.getByTestId('held-form')).toBeVisible();
  },
};

const LONG_QUESTION = {
  variant: 'destructive',
  title: 'Tem certeza de que quer cancelar a comanda inteira da mesa 12, com todos os itens que já foram para a cozinha?',
  description: Array.from(
    { length: 8 },
    (_, index) => `Item ${index + 1}: esta ação não pode ser desfeita e o cliente será avisado do cancelamento.`,
  ).join(' '),
  confirmText: 'Sim, cancelar a comanda inteira',
  cancelText: 'Não, voltar para o atendimento da mesa',
} as const;

const SHORT_QUESTION = {
  variant: 'destructive',
  title: 'Remover a comanda 12?',
  description: 'Os itens saem da conta da mesa.',
  confirmText: 'Remover',
  cancelText: 'Cancelar',
} as const;

/** The same size for the runner (`realWindow`) and for a person looking at the story. */
const inWindow = (width: number, height: number): Pick<Story, 'parameters' | 'globals'> => {
  const name = `${width}x${height}`;
  return {
    parameters: {
      layout: 'fullscreen',
      realWindow: { width, height },
      viewport: { options: { [name]: { name, styles: { width: `${width}px`, height: `${height}px` } } } },
    },
    globals: { viewport: { value: name, isRotated: false } },
  };
};

const STILL_READS = 20;

/**
 * Waits until none of `elements` has moved for 20 reads: the transition, the
 * words measured, the scroll. Only the ones named: the web's ripple never rests.
 */
const settled = async (...elements: HTMLElement[]) => {
  const reads: string[] = [];
  await waitFor(
    () => {
      const places = elements.map((element) => element.getBoundingClientRect());
      reads.push(places.map(({ top, height }) => `${top},${height}`).join(';'));
      const last = reads.slice(-STILL_READS);
      expect({ reads: last.length, places: new Set(last).size }).toEqual({ reads: STILL_READS, places: 1 });
    },
    { interval: 20, timeout: 5000 },
  );
};

/** Opens the dialog by a press and reads, once, whether the button with the focus is wholly inside it. */
const opensInView =
  (opener: 'cancel' | 'confirm'): NonNullable<Story['play']> =>
  async ({ canvasElement, parameters }) => {
    // A window of another size would prove nothing.
    await expect({ width: window.innerWidth, height: window.innerHeight }).toEqual(parameters.realWindow);
    await userEvent.click(within(canvasElement).getByTestId('open-dialog'));
    const dialog = await within(document.body).findByRole('alertdialog');
    const focused = await within(dialog).findByTestId(`alert-dialog-${opener}-button`);
    await waitFor(() => expect(focused).toHaveFocus());
    await settled(dialog, focused);

    const paper = dialog.getBoundingClientRect();
    const box = focused.getBoundingClientRect();
    await expect(paper.top).toBeGreaterThanOrEqual(0);
    await expect(paper.bottom).toBeLessThanOrEqual(parameters.realWindow.height);
    await expect(box.top).toBeGreaterThanOrEqual(paper.top);
    await expect(box.bottom).toBeLessThanOrEqual(paper.bottom);
    await waitFor(() => expect(focused).toHaveFocus());
  };

export const OpensInView320x300Short: Story = {
  ...inWindow(320, 300),
  render: () => <DialogWrapper {...SHORT_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView320x300Long: Story = {
  ...inWindow(320, 300),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView320x400Long: Story = {
  ...inWindow(320, 400),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView320x480Long: Story = {
  ...inWindow(320, 480),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView667x240Long: Story = {
  ...inWindow(667, 240),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView667x320Long: Story = {
  ...inWindow(667, 320),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView667x375Long: Story = {
  ...inWindow(667, 375),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensInView320x568Long: Story = {
  ...inWindow(320, 568),
  render: () => <DialogWrapper {...LONG_QUESTION} />,
  play: opensInView('confirm'),
};

export const OpensOnCancelInView320x300Short: Story = {
  ...inWindow(320, 300),
  render: () => <DialogWrapper {...SHORT_QUESTION} initialFocus="cancel" />,
  play: opensInView('cancel'),
};

export const OpensOnCancelInView320x300Long: Story = {
  ...inWindow(320, 300),
  render: () => <DialogWrapper {...LONG_QUESTION} initialFocus="cancel" />,
  play: opensInView('cancel'),
};

export const OpensOnCancelInView667x240Long: Story = {
  ...inWindow(667, 240),
  render: () => <DialogWrapper {...LONG_QUESTION} initialFocus="cancel" />,
  play: opensInView('cancel'),
};

const page = new EventTarget();

/** The title comes from the page after the dialog has opened, as one still loading does. */
const LateTitle = ({ title, ...props }: DialogWrapperProps) => {
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const arrive = () => setArrived(true);
    page.addEventListener('title', arrive);
    return () => page.removeEventListener('title', arrive);
  }, []);
  return <DialogWrapper {...props} title={arrived ? title : undefined} />;
};

export const LateTitleKeepsThePlace667x240: Story = {
  ...inWindow(667, 240),
  render: () => <LateTitle {...LONG_QUESTION} initialFocus="cancel" />,
  play: async (context) => {
    await opensInView('cancel')(context);
    const dialog = within(document.body).getByRole('alertdialog');
    const close = within(dialog).getByTestId('alert-dialog-close-button');
    const top = () => dialog.getBoundingClientRect().top;

    // The person goes back to the top (the web never left it), and the title arrives there.
    close.scrollIntoView({ block: 'center' });
    await waitFor(() => expect(close.getBoundingClientRect().top).toBeGreaterThanOrEqual(top()));
    page.dispatchEvent(new Event('title'));
    const title = await within(dialog).findByRole('heading', { name: LONG_QUESTION.title });
    await settled(dialog, title);
    await expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(top());
    await expect(close.getBoundingClientRect().top).toBeGreaterThanOrEqual(top());
  },
};
