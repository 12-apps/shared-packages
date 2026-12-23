import Box from '@mui/material/Box/index.js';
import FormControl from '@mui/material/FormControl/index.js';
import FormLabel from '@mui/material/FormLabel/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { expect, fireEvent, fn,userEvent, waitFor, within } from 'storybook/test';

import React from 'react';

import { UploadButton } from './UploadButton';
import { PT_BR_UPLOAD_BUTTON_COPY } from '../../../pt-BR';

const meta: Meta<typeof UploadButton> = {
  args: { copy: PT_BR_UPLOAD_BUTTON_COPY },
  title: 'Form/UploadButton/Tests',
  component: UploadButton,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:UploadButton'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Test file creation helper
const createTestFile = (
  name: string = 'test.txt',
  type: string = 'text/plain',
  size: number = 1024,
): globalThis.File => {
  const content = 'test content'.repeat(Math.ceil(size / 12)); // Repeat to reach desired size
  return new globalThis.File([content], name, { type });
};

export const BasicInteraction: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
    label: 'Upload File',
    'data-testid': 'upload-button',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button', { name: /upload file/i });

    // Test button is present and clickable
    await expect(uploadButton).toBeInTheDocument();
    await expect(uploadButton).toBeEnabled();

    // Test button click
    await userEvent.click(uploadButton);

    // Test hidden file input is present
    const fileInput = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    await expect(fileInput).toBeInTheDocument();
    await expect(fileInput).toHaveStyle({ display: 'none' });

    // Simulate file selection by manually triggering the onChange event
    const testFile = createTestFile();

    // Create a proper FileList
    const dataTransfer = new globalThis.DataTransfer();
    dataTransfer.items.add(testFile);
    fileInput.files = dataTransfer.files;

    // Trigger change event
    const changeEvent = new globalThis.Event('change', { bubbles: true });
    fileInput.dispatchEvent(changeEvent);

    // Verify onSelect was called
    await waitFor(() => {
      expect(args.onSelect).toHaveBeenCalledWith(testFile);
    });
  },
};

export const FormInteraction: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  render: (args) => (
    <FormControl component="fieldset">
      <FormLabel component="legend">File Upload</FormLabel>
      <UploadButton {...args} />
    </FormControl>
  ),
  args: {
    onSelect: fn(),
    helperText: 'Select a file to upload',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const formLabel = canvas.getByText('File Upload');
    const uploadButton = canvas.getByRole('button');
    const helperText = canvas.getByText('Select a file to upload');

    // Test form structure
    await expect(formLabel).toBeInTheDocument();
    await expect(uploadButton).toBeInTheDocument();
    await expect(helperText).toBeInTheDocument();

    // Test file upload in form context
    const fileInput = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    const testFile = createTestFile('form-test.pdf', 'application/pdf');

    if (fileInput) {
      // Create a proper FileList
      const dataTransfer = new globalThis.DataTransfer();
      dataTransfer.items.add(testFile);
      fileInput.files = dataTransfer.files;

      // Trigger change event
      const changeEvent = new globalThis.Event('change', { bubbles: true });
      fileInput.dispatchEvent(changeEvent);

      await waitFor(() => {
        expect(args.onSelect).toHaveBeenCalledWith(testFile);
      });
    }
  },
};

export const StateChangeTest: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
    onUpload: fn().mockImplementation(async () => {
      await new Promise((resolve) => globalThis.setTimeout(resolve, 100));
    }),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    // Test initial state
    await expect(uploadButton).toBeEnabled();
    await expect(uploadButton).toHaveTextContent(PT_BR_UPLOAD_BUTTON_COPY.buttonLabel);

    // Simulate file upload with progress
    const fileInput = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    const testFile = createTestFile();

    if (fileInput) {
      // Create a proper FileList
      const dataTransfer = new globalThis.DataTransfer();
      dataTransfer.items.add(testFile);
      fileInput.files = dataTransfer.files;

      // Trigger change event
      const changeEvent = new globalThis.Event('change', { bubbles: true });
      fileInput.dispatchEvent(changeEvent);

      // Verify onSelect called
      await waitFor(() => {
        expect(args.onSelect).toHaveBeenCalledWith(testFile);
      });

      // If onUpload is provided, check upload state changes
      if (args.onUpload) {
        await waitFor(
          () => {
            const button = canvas.getByRole('button');
            expect(button).toHaveTextContent(PT_BR_UPLOAD_BUTTON_COPY.uploading);
          },
          { timeout: 1000 },
        );

        // Wait for upload to complete
        await waitFor(
          () => {
            expect(args.onUpload).toHaveBeenCalledWith(testFile);
          },
          { timeout: 2000 },
        );
      }
    }
  },
};

export const KeyboardNavigation: Story = {
  // Opens the browser's own file dialog by keyboard and reads the DOM `type`; `UploadButton.native.stories.tsx` presses the native one by keyboard.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    // Test keyboard navigation. Focus is driven with `tab()` and awaited via
    // waitFor: a bare `.focus()` plus an immediate assertion races the browser's
    // own focus handling.
    await userEvent.tab();
    await waitFor(() => expect(uploadButton).toHaveFocus());

    // Test Enter key activation
    await userEvent.keyboard('{Enter}');

    // Test Space key activation
    await userEvent.keyboard(' ');

    // Test tab navigation
    await userEvent.keyboard('{Tab}');

    // Verify button maintains accessibility
    await expect(uploadButton).toHaveAttribute('type', 'button');
  },
};

export const ScreenReaderTest: Story = {
  // Asserts the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` checks the helper and error lines.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
    helperText: 'Maximum file size is 5MB',
    label: 'Upload your document',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');
    const helperText = canvas.getByText('Maximum file size is 5MB');

    // Test ARIA attributes
    await expect(uploadButton).toHaveAccessibleName();
    await expect(helperText).toBeInTheDocument();

    // Test describedby relationship
    const helperId = helperText.getAttribute('id');
    if (helperId) {
      const button = uploadButton;
      await expect(button).toHaveAttribute('aria-describedby', expect.stringContaining(helperId));
    }

    // Test hidden file input accessibility
    const fileInput = canvasElement.querySelector('input[type="file"]');
    await expect(fileInput).toHaveAttribute('aria-hidden', 'true');
  },
};

export const FocusManagement: Story = {
  args: {
    onSelect: fn(),
    disabled: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    // Test focus management
    await userEvent.tab();
    await waitFor(() => expect(uploadButton).toHaveFocus());

    // Test focus styles
    await expect(uploadButton).toBeVisible();

    // Test disabled state focus
    // Note: This would need to be tested with a separate story for disabled state
    await expect(uploadButton).toBeEnabled();
  },
};

export const ResponsiveDesign: Story = {
  args: {
    onSelect: fn(),
  },
  globals: { viewport: { value: 'xxs', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    // Test mobile viewport
    await expect(uploadButton).toBeInTheDocument();
    await expect(uploadButton).toBeVisible();

    // Test button is clickable on mobile
    await userEvent.click(uploadButton);
  },
};

export const ThemeVariations: Story = {
  parameters: {
    backgrounds: { default: 'dark' },
  },
  args: {
    onSelect: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    // Test dark theme visibility
    await expect(uploadButton).toBeVisible();
    await expect(uploadButton).toBeEnabled();

    // Test contrast in dark mode
    const styles = globalThis.getComputedStyle(uploadButton);
    await expect(styles).toBeDefined();
  },
};

export const VisualStates: Story = {
  render: () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} label="Default" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} variant="outline" label="Outline" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} variant="ghost" label="Ghost" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} variant="dropzone" label="Dropzone" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} disabled label="Disabled" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} uploading progress={50} label="Uploading" />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} onSelect={fn()} errorText="Error state" label="Error" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const buttons = canvas.getAllByRole('button');

    // Test all variants are rendered (6 MUI buttons + 1 dropzone div)
    await expect(buttons).toHaveLength(7);

    // Test each variant is visible
    for (const button of buttons) {
      await expect(button).toBeVisible();
    }

    // Test disabled state
    const disabledButton = canvas.getByRole('button', { name: /disabled/i });
    await expect(disabledButton).toBeDisabled();

    // Test error text
    const errorText = canvas.getByText('Error state');
    await expect(errorText).toBeInTheDocument();
  },
};

export const PerformanceTest: Story = {
  // Times clicks and a pick through the browser's hidden `input[type=file]`; the native double tap is in `UploadButton.native.test.tsx`.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const uploadButton = canvas.getByRole('button');

    const startTime = globalThis.performance.now();

    // Test rapid clicks
    for (let i = 0; i < 5; i++) {
      await userEvent.click(uploadButton);
    }

    const endTime = globalThis.performance.now();
    const duration = endTime - startTime;

    // Performance should be reasonable (less than 1 second for 5 clicks)
    await expect(duration).toBeLessThan(1000);

    // Test file handling performance
    const fileInput = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;
    const largeFile = createTestFile('large.txt', 'text/plain', 1024 * 1024); // 1MB

    if (fileInput) {
      const uploadStart = globalThis.performance.now();
      await userEvent.upload(fileInput, largeFile);
      const uploadEnd = globalThis.performance.now();

      await expect(uploadEnd - uploadStart).toBeLessThan(500);
      await expect(args.onSelect).toHaveBeenCalledWith(largeFile);
    }
  },
};

export const EdgeCases: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  args: {
    onSelect: fn(),
    maxSizeMB: 1,
    accept: 'image/*',
    validate: (file: globalThis.File) => {
      if (file.name.length > 50) {
        return 'File name too long';
      }
      return null;
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const fileInput = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;

    if (fileInput) {
      // Test file too large
      const largeFile = createTestFile('large.jpg', 'image/jpeg', 2 * 1024 * 1024); // 2MB
      await userEvent.upload(fileInput, largeFile);

      await waitFor(() => {
        const errorTexts = canvas.queryAllByText(PT_BR_UPLOAD_BUTTON_COPY.fileTooLarge(1));
        expect(errorTexts.length).toBeGreaterThan(0);
      });

      // Clear the input for next test
      Object.defineProperty(fileInput, 'value', { value: '', configurable: true });
      Object.defineProperty(fileInput, 'files', { value: [], configurable: true });

      // Test custom validation
      const longNameFile = createTestFile(`${'a'.repeat(60)  }.jpg`, 'image/jpeg', 500 * 1024);
      await userEvent.upload(fileInput, longNameFile);

      await waitFor(() => {
        const errorTexts = canvas.queryAllByText(/file name too long/i);
        expect(errorTexts.length).toBeGreaterThan(0);
      });

      // Test valid file
      Object.defineProperty(fileInput, 'value', { value: '', configurable: true });
      Object.defineProperty(fileInput, 'files', { value: [], configurable: true });

      const validFile = createTestFile('valid.jpg', 'image/jpeg', 500 * 1024);
      await userEvent.upload(fileInput, validFile);

      await waitFor(() => {
        expect(args.onSelect).toHaveBeenCalledWith(validFile);
      });
    }
  },
};

export const IntegrationTest: Story = {
  // Reads `accept` off the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` checks what `pickFiles` is asked for.
  tags: ['native-skip'],
  render: () => (
    <Box component="form" role="form" sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY}
        onSelect={fn()}
        helperText="Select your profile image"
        accept="image/*"
        maxSizeMB={2}
      />
      <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY}
        variant="dropzone"
        onSelect={fn()}
        helperText="Drop your document here"
        accept=".pdf,.doc,.docx"
      />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const form = canvas.getByRole('form');
    const buttons = canvas.getAllByRole('button');
    const helperTexts = [
      canvas.getByText('Select your profile image'),
      canvas.getByText('Drop your document here'),
    ];

    // Test form integration
    await expect(form).toBeInTheDocument();
    await expect(buttons).toHaveLength(2);
    await expect(helperTexts).toHaveLength(2);

    // Test different file inputs in same form
    const fileInputs = Array.from(canvasElement.querySelectorAll('input[type="file"]'));
    await expect(fileInputs.length).toBeGreaterThanOrEqual(2);

    // Test each input has different accept attributes
    const imageInput = fileInputs.find((input) => input.getAttribute('accept') === 'image/*');
    const documentInput = fileInputs.find(
      (input) => input.getAttribute('accept') === '.pdf,.doc,.docx',
    );

    await expect(imageInput).toBeInTheDocument();
    await expect(documentInput).toBeInTheDocument();
  },
};

/**
 * Multi-file mode hands the whole selection over at once. Single-file callers
 * are untouched — they neither set `multiple` nor pass `onSelectMany`.
 */
export const MultipleFilesGoToOnSelectMany: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  render: function MultipleStory() {
    const [names, setNames] = React.useState<string[]>([]);
    return (
      <Box>
        <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY}
          variant="dropzone"
          multiple
          accept=".xml"
          onSelect={fn()}
          onSelectMany={(files) => setNames(files.map((file) => file.name))}
          data-testid="multi-dropzone"
        />
        <span data-testid="picked">{names.join(',')}</span>
      </Box>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;

    // `multiple` reaches the real input, so the OS picker allows a selection.
    await expect(input).toHaveAttribute('multiple');

    await userEvent.upload(input, [
      new File(['<nfeProc/>'], 'a.xml', { type: 'text/xml' }),
      new File(['<nfeProc/>'], 'b.xml', { type: 'text/xml' }),
    ]);

    await waitFor(() => expect(canvas.getByTestId('picked')).toHaveTextContent('a.xml,b.xml'));
  },
};

/**
 * A rejected file does not cost the caller the valid ones beside it: the error
 * is surfaced AND the good files are handed over. Dropping a folder that also
 * holds a PDF should still import the XMLs.
 */
export const RejectedFilesDoNotBlockTheRest: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  render: function PartialStory() {
    const [names, setNames] = React.useState<string[]>([]);
    return (
      <Box>
        <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY}
          variant="dropzone"
          multiple
          onSelect={fn()}
          onSelectMany={(files) => setNames(files.map((file) => file.name))}
          validate={(file) => (file.name.endsWith('.xml') ? null : 'Somente arquivos XML.')}
          data-testid="partial-dropzone"
        />
        <span data-testid="accepted">{names.join(',')}</span>
      </Box>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;

    await userEvent.upload(input, [
      new File(['<nfeProc/>'], 'nota.xml', { type: 'text/xml' }),
      new File(['%PDF'], 'danfe.pdf', { type: 'application/pdf' }),
    ]);

    // The XML still arrives…
    await waitFor(() => expect(canvas.getByTestId('accepted')).toHaveTextContent('nota.xml'));
    // …and the rejection is reported rather than swallowed.
    await waitFor(() => expect(canvas.getByText('Somente arquivos XML.')).toBeInTheDocument());
  },
};

/**
 * `onUpload` means the same thing in both modes. It ran only for single files
 * once, which made it a silent no-op for a multi-file caller — nothing failed,
 * nothing uploaded.
 */
export const MultipleFilesStillRunOnUpload: Story = {
  // Picks a file through the browser's hidden `input[type=file]`; `UploadButton.native.test.tsx` picks through the host's `pickFiles`.
  tags: ['native-skip'],
  render: function MultiUploadStory() {
    const [uploaded, setUploaded] = React.useState<string[]>([]);
    return (
      <Box>
        <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY}
          variant="dropzone"
          multiple
          onSelect={fn()}
          onSelectMany={fn()}
          onUpload={async (file) => {
            setUploaded((prev) => [...prev, file.name]);
          }}
          data-testid="multi-upload-dropzone"
        />
        <span data-testid="uploaded">{uploaded.join(',')}</span>
      </Box>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvasElement.querySelector('input[type="file"]') as HTMLInputElement;

    await userEvent.upload(input, [
      new File(['a'], 'a.xml', { type: 'text/xml' }),
      new File(['b'], 'b.xml', { type: 'text/xml' }),
    ]);

    // Every accepted file goes through the upload path, in order.
    await waitFor(() => expect(canvas.getByTestId('uploaded')).toHaveTextContent('a.xml,b.xml'), {
      timeout: 5000,
    });
  },
};

/**
 * The dropzone's drag-over tint under a primary written as `rgb(…)`. The tint
 * was a hex-alpha suffix glued onto the palette colour (`${main}0A`), which is
 * only a colour while `main` is six-digit hex; an `rgb(…)` primary produced
 * `rgb(25, 118, 210)0A`, the browser dropped it, and dragging a file over the
 * zone showed nothing at all.
 */
const RGB_PRIMARY_THEME = createTheme({ palette: { primary: { main: 'rgb(25, 118, 210)' } } });

export const RgbPrimaryTintsTheDropzone: Story = {
  // A drag tint, and a device has no drag; it is listed in `NATIVE-NOTES.md`.
  tags: ['native-skip'],
  render: () => (
    <ThemeProvider theme={RGB_PRIMARY_THEME}>
      <Box sx={{ width: 360 }}>
        <UploadButton
          copy={PT_BR_UPLOAD_BUTTON_COPY}
          onSelect={fn()}
          variant="dropzone"
          label="Dropzone"
          data-testid="rgb-dropzone"
        />
      </Box>
    </ThemeProvider>
  ),
  play: async ({ canvasElement }) => {
    const dropzone = within(canvasElement).getByTestId('rgb-dropzone');
    fireEvent.dragEnter(dropzone);
    // 0x0A of 0xFF, the tint a hex primary has always drawn.
    await waitFor(() =>
      expect(globalThis.getComputedStyle(dropzone).backgroundColor).toBe('rgba(25, 118, 210, 0.04)'),
    );
  },
};
