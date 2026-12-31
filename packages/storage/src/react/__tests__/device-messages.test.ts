import { describe, expect, it } from 'vitest';

import { EN_US_DEVICE_STORAGE_MESSAGES, EN_US_WEB_STORAGE_MESSAGES } from '../en-US';
import { DEVICE_STORAGE_MESSAGES, WEB_STORAGE_MESSAGES } from '../locales';
import { PT_BR_DEVICE_STORAGE_MESSAGES, PT_BR_WEB_STORAGE_MESSAGES } from '../pt-BR';

/**
 * The copy a React Native host passes. A device has no browser, no drag and no
 * click, so the two sentences that name them are reworded; every other
 * sentence, and the whole browser pack, is what it was.
 */

const CONTEXT = { limit: '8 MB' };

/** Every sentence of a pack as one text, its functions called with sample values. */
function sentences(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'function') return String((value as (input: unknown) => unknown)({ size: '9 MB', limit: '8 MB', contentType: 'x', status: 500, detail: '' }));
  return Object.values(value as Record<string, unknown>).map(sentences).join('\n');
}

describe('the device message packs', () => {
  it('says a tap and a check on the device, in pt-BR', () => {
    const device = PT_BR_DEVICE_STORAGE_MESSAGES(CONTEXT);

    expect(device.fieldHelper).toBe('A imagem é verificada no aparelho antes do envio.');
    expect(device.field.dropzoneHint).toBe('Toque para escolher a imagem');
    expect(`${device.fieldHelper} ${device.field.dropzoneHint}`).not.toMatch(/navegador|clique|solte/i);
  });

  it('says a tap and a check on the device, in en-US', () => {
    const device = EN_US_DEVICE_STORAGE_MESSAGES(CONTEXT);

    expect(device.fieldHelper).toBe('The image is checked on the device before it is sent.');
    expect(device.field.dropzoneHint).toBe('Tap to choose an image');
    expect(`${device.fieldHelper} ${device.field.dropzoneHint}`).not.toMatch(/browser|click|drop/i);
  });

  it.each([
    ['pt-BR', PT_BR_DEVICE_STORAGE_MESSAGES, PT_BR_WEB_STORAGE_MESSAGES],
    ['en-US', EN_US_DEVICE_STORAGE_MESSAGES, EN_US_WEB_STORAGE_MESSAGES],
  ] as const)('keeps every other %s sentence of the browser pack, the ceiling included', (_tag, device, browser) => {
    const onDevice = device(CONTEXT);
    const onBrowser = browser(CONTEXT);

    expect(sentences({ ...onDevice, fieldHelper: '', field: { ...onDevice.field, dropzoneHint: '' } })).toBe(
      sentences({ ...onBrowser, fieldHelper: '', field: { ...onBrowser.field, dropzoneHint: '' } }),
    );
    expect(onDevice.pageIntro).toContain('8 MB');
  });

  it('leaves the browser packs saying what they said', () => {
    expect(PT_BR_WEB_STORAGE_MESSAGES(CONTEXT).fieldHelper).toBe('A imagem é reduzida no navegador antes do envio.');
    expect(PT_BR_WEB_STORAGE_MESSAGES(CONTEXT).field.dropzoneHint).toBe('Solte a imagem aqui ou clique para escolher');
    expect(EN_US_WEB_STORAGE_MESSAGES(CONTEXT).fieldHelper).toBe('The image is resized in the browser before it is sent.');
    expect(EN_US_WEB_STORAGE_MESSAGES(CONTEXT).field.dropzoneHint).toBe('Drop the image here, or click to choose one');
  });

  it('offers both languages by tag, beside the browser packs', () => {
    expect(DEVICE_STORAGE_MESSAGES['pt-BR']).toBe(PT_BR_DEVICE_STORAGE_MESSAGES);
    expect(DEVICE_STORAGE_MESSAGES['en-US']).toBe(EN_US_DEVICE_STORAGE_MESSAGES);
    expect(WEB_STORAGE_MESSAGES['pt-BR']).toBe(PT_BR_WEB_STORAGE_MESSAGES);
  });
});
