import { useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Image } from '@12-apps/ui/data-display/Image';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { Button } from '@12-apps/ui/form/Button';
import type { UploadButtonCopy } from '@12-apps/ui/copy';
import { UploadButton } from '@12-apps/ui/form/UploadButton';

import { ACCEPTED_CONTENT_TYPES } from '../content-types';
import type { DevicePicker, PickedImage } from './device';
import { pickerOf, previewOf } from './picked-file';
import type { UploadDriver, UploadOptions } from './use-upload';

/**
 * The picker, the preview and the refusal, as one field.
 *
 * `@12-apps/ui/form/UploadButton` is the presentation and this is the BINDING: it
 * owns the three things a form gets wrong when it wires an upload by hand.
 *
 *   1. **The preview appears the moment the file is PICKED**, not when the upload
 *      lands. An empty slot during the round-trip reads as "the click did nothing",
 *      which is exactly how a swallowed storage 503 looked. A failure withdraws it
 *      and `error` says why.
 *   2. **A failed upload restores the previous preview.** Leaving the new one up
 *      would show a photo that is not saved and will not be.
 *   3. **The saved key is the only output.** A form folds `imageKey` into its save
 *      payload; it never learns a URL, because only the server knows which driver
 *      is running and where a CDN points.
 */

export interface ImageFieldProps {
  /** The key already saved on the row, if any. */
  value?: string | null;
  /** A URL for the saved key — the server resolved it through the driver. */
  previewUrl?: string | null;
  /** Called with the new key, or `null` when the image is removed. */
  onChange: (imageKey: string | null) => void;
  /** The dropzone's own label. REQUIRED — this package ships no default copy. */
  label: string;
  /** The button that clears a chosen image. REQUIRED, for the same reason. */
  removeLabel: string;
  /**
   * What the dropzone itself says — the hint under the label, its accessible
   * name, and the three announcements only a screen reader receives. REQUIRED:
   * `@12-apps/ui` ships no default copy, so without this the dropzone has no
   * name and a silent progress bar.
   */
  uploadCopy: UploadButtonCopy;
  helperText?: string;
  /** Passed through per upload — `{ optimize: false }` for a rendered canvas. */
  uploadOptions?: UploadOptions;
  disabled?: boolean;
  'data-testid'?: string;
}

/** {@link ImageFieldProps} plus the bound upload state the factory injects. */
export interface BoundImageFieldProps extends ImageFieldProps, DevicePicker {
  uploader: UploadDriver;
}

const ACCEPT = ACCEPTED_CONTENT_TYPES.join(',');

/** The largest the preview is drawn, each way, in design px. */
const PREVIEW_LIMIT = 160;

export function ImageField(props: BoundImageFieldProps): JSX.Element {
  const { uploader } = props;
  const [preview, setPreview] = useState<string | null>(props.previewUrl ?? null);
  const testId = props['data-testid'] ?? 'storage-image-field';

  async function handleSelect(file: PickedImage): Promise<void> {
    const picked = previewOf(file);
    const previous = preview;
    setPreview(picked.url);
    const key = await uploader.upload(file, props.uploadOptions);
    if (key) {
      props.onChange(key);
      return;
    }
    picked.release();
    setPreview(previous);
  }

  function handleRemove(): void {
    setPreview(null);
    uploader.clearError();
    props.onChange(null);
  }

  return (
    <Stack gap={1} dataTestId={testId}>
      {preview ? (
        <Box>
          {/* The picture at its own size, scaled down to 160 when larger and
              never cropped. It is the file just picked half the time, behind
              an address that stops answering once the upload settles: so it is
              fetched at once, and sits on the text line as a picture in a page does. */}
          <Image
            src={preview}
            alt={props.label}
            maxWidth={PREVIEW_LIMIT}
            maxHeight={PREVIEW_LIMIT}
            fit="contain"
            loading="eager"
            inline
            data-testid={`${testId}-preview`}
          />
        </Box>
      ) : null}
      <UploadButton
        {...pickerOf(props)}
        variant="dropzone"
        copy={props.uploadCopy}
        // The field's own label wins over `uploadCopy.buttonLabel`: a form
        // already names this field, and naming it twice is how the two drift.
        label={props.label}
        accept={ACCEPT}
        disabled={props.disabled || uploader.uploading}
        uploading={uploader.uploading}
        helperText={props.helperText}
        onSelect={(file) => void handleSelect(file)}
        data-testid={`${testId}-picker`}
      />
      {preview ? (
        <Box>
          <Button variant="text" onClick={handleRemove} dataTestId={`${testId}-remove`}>
            {props.removeLabel}
          </Button>
        </Box>
      ) : null}
      {uploader.error ? (
        <Alert variant="danger" data-testid={`${testId}-error`}>
          {uploader.error}
        </Alert>
      ) : null}
      {props.value ? (
        <Text as="p" data-testid={`${testId}-key`}>
          {props.value}
        </Text>
      ) : null}
    </Stack>
  );
}
