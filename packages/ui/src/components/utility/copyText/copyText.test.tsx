import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyText } from './copyText';

const stubClipboard = (value: unknown): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
};

describe('copyText', () => {
  afterEach(() => void Reflect.deleteProperty(navigator, 'clipboard'));

  it('answers true once the text is on the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard({ writeText });
    await expect(copyText('a link')).resolves.toBe(true);
    expect(writeText.mock.calls).toEqual([['a link']]);
  });

  it.each(['NotAllowedError', 'SecurityError'])('answers false when the browser refuses with %s', async (name) => {
    stubClipboard({ writeText: () => Promise.reject(new DOMException('refused', name)) });
    await expect(copyText('a link')).resolves.toBe(false);
  });

  it.each([new Error('broken'), new DOMException('broken', 'DataError')])('throws any other error: %s', async (error) => {
    stubClipboard({ writeText: () => Promise.reject(error) });
    await expect(copyText('a link')).rejects.toBe(error);
  });

  it.each([undefined, {}])('answers false on a page with no clipboard to write to (%s)', async (clipboard) => {
    stubClipboard(clipboard);
    await expect(copyText('a link')).resolves.toBe(false);
  });
});
