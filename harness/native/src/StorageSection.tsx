import { createWebStorage, PT_BR_DEVICE_STORAGE_MESSAGES } from '@12-apps/storage/react';
import type { PickedFile } from '@12-apps/ui/form/UploadButton';
import * as React from 'react';

import { Section } from './Section';

/**
 * The upload page and the image field of `@12-apps/storage/react` (FUT-7315),
 * from the PUBLISHED tarball: the files the web hosts draw, resolved by Metro
 * through `@12-apps/ui`'s native pieces and the package's own device twins. The
 * host's half is a picker with no device behind it and a server held in memory.
 */

/** A grey picture 400 wide and 200 tall, so the `uri` can be read wherever the export runs and the preview is seen scaled. */
const WIDE_PICTURE = [
  'data:image/png;base64,',
  'iVBORw0KGgoAAAANSUhEUgAAAZAAAADICAYAAADGFbfiAAACUUlEQVR42u3VMREAAAgDsUqvFKSigZXLEAO/fNoOAFxFBAAMBAAD',
  'AcBAADAQADAQAAwEAAMBwEAAMBAAMBAADAQAAwHAQAAwEAAwEAAMBAADAcBAADAQADAQAAwEAAMBwEAAMBAAMBAADAQAAwHAQAAw',
  'EAAwEAAMBAADAcBAADAQADAQAAwEAAMBwEAAwEAAMBAADAQAAwHAQADAQAAwEAAMBAADAcBAAMBAADAQAAwEAAMBwEAAwEAAMBAA',
  'DAQAAwHAQADAQAAwEAAMBAADAcBAAMBAADAQAAwEAAMBwEAAwEAAMBAADAQAAwHAQEQAwEAAMBAADAQAAwEAAwHAQAAwEAAMBAAD',
  'AQADAcBAADAQAAwEAAMBAAMBwEAAMBAADAQAAwEAAwHAQAAwEAAMBAADAQADAcBAADAQAAwEAAMBAAMBwEAAMBAADAQAAwEAAwHA',
  'QAAwEAAMBAAMBAADAcBAADAQAAwEAAwEAAMBwEAAMBAADAQADAQAAwHAQAAwEAAMBAAMBAADAcBAADAQAAwEAAwEAAMBwEAAMBAA',
  'DAQADAQAAwHAQAAwEAAMBAAMBAADAcBAADAQAAxEBAAMBAADAcBAADAQADAQAAwEAAMBwEAAMBAAMBAADAQAAwHAQAAwEAAwEAAM',
  'BAADAcBAADAQADAQAAwEAAMBwEAAMBAAMBAADAQAAwHAQAAwEAAwEAAMBAADAcBAADAQADAQAAwEAAMBwEAAwEAAMBAADAQAAwHA',
  'QADAQAAwEAAMBAADAcBAAMBAADAQAAwEAAMB4L8F/qU26a7kImgAAAAASUVORK5CYII=',
].join('');
const PHOTO: PickedFile = { uri: WIDE_PICTURE, name: 'cardapio.png', type: 'image/png' };
const KEY = 'products/harness/3f2504e0-4f89-41d3-9a0c-0305e82c3301/full.webp';

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const pickPhoto = (): Promise<PickedFile[]> => Promise.resolve([PHOTO]);
const messages = PT_BR_DEVICE_STORAGE_MESSAGES;

/** A server that stores every image. */
const stored = createWebStorage({
  apiBase: '/api',
  messages,
  pickFiles: pickPhoto,
  fetchImpl: () => Promise.resolve(json(200, { data: { imageKey: KEY } })),
});

/** A server that refuses every image, as one does for a type it cannot store. */
const refused = createWebStorage({
  apiBase: '/api',
  messages,
  pickFiles: pickPhoto,
  fetchImpl: () => Promise.resolve(json(415, { error: 'unsupported_content_type' })),
});

const COPY = messages({ limit: stored.limits.maxBytesLabel });

export function StorageSection(): React.JSX.Element {
  return (
    <Section title="Storage upload" testID="section-storage">
      <stored.page />
      <refused.ImageField
        label={COPY.fieldLabel}
        removeLabel={COPY.fieldRemove}
        uploadCopy={COPY.field}
        onChange={() => undefined}
        data-testid="storage-refused"
      />
    </Section>
  );
}
