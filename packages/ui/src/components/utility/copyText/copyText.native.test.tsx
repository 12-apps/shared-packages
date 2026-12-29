import { Clipboard } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyText } from './copyText.native';

const stubClipboard = (value: unknown): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
};

/** React Native's own clipboard, answering what a device (`undefined`) or react-native-web (a boolean) does. */
const stubDevice = (answer: unknown) =>
  vi.spyOn(Clipboard as { setString: (text: string) => unknown }, 'setString').mockReturnValue(answer);

describe('copyText (native)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it("writes to the browser's clipboard where there is one, and not to the device's", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const setString = stubDevice(undefined);
    stubClipboard({ writeText });
    await expect(copyText('a link')).resolves.toBe(true);
    expect(writeText.mock.calls).toEqual([['a link']]);
    expect(setString).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, true],
    [true, true],
    [false, false],
  ])("writes to React Native's clipboard elsewhere: it answers %s, copyText %s", async (answer, copied) => {
    const setString = stubDevice(answer);
    await expect(copyText('a link')).resolves.toBe(copied);
    expect(setString.mock.calls).toEqual([['a link']]);
  });

  it.each(['NotAllowedError', 'SecurityError'])('answers false when the browser refuses with %s', async (name) => {
    stubClipboard({ writeText: () => Promise.reject(new DOMException('refused', name)) });
    await expect(copyText('a link')).resolves.toBe(false);
  });

  it('throws any other error', async () => {
    const error = new Error('broken');
    stubClipboard({ writeText: () => Promise.reject(error) });
    await expect(copyText('a link')).rejects.toBe(error);
  });
});
