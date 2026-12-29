import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Code } from './Code';

const stubClipboard = (writeText?: (text: string) => Promise<void>): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText && { writeText } });
};

const press = async (name: string) => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
};

/** The web copy button, as a reader sees it: what each answer of the clipboard leaves on it. */
describe('Code copy button', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('copies the source, says so for two seconds, then goes back', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<Code variant="block" copyable>npm install</Code>);
    await press('Copy code');
    expect(writeText.mock.calls).toEqual([['npm install']]);
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeTruthy();
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy();
  });

  it.each([
    ['refuses', () => Promise.reject(new DOMException('refused', 'NotAllowedError'))],
    ['fails', () => Promise.reject(new Error('broken'))],
    ['is missing', undefined],
  ])('stays as it was when the clipboard %s', async (_, writeText) => {
    stubClipboard(writeText);
    render(<Code variant="block" copyable>npm install</Code>);
    await press('Copy code');
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy();
  });
});
