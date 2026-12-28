import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useChangedText } from './changed-text.native';

describe('useChangedText', () => {
  it.each([false, true])('is empty until the text changes, then follows it (StrictMode: %s)', (reactStrictMode) => {
    const seen: string[] = [];
    const { rerender } = renderHook(
      ({ text }) => {
        const said = useChangedText(text);
        if (seen.at(-1) !== said) seen.push(said);
      },
      { initialProps: { text: 'Fraca' }, reactStrictMode },
    );
    rerender({ text: 'Fraca' });
    expect(seen).toEqual(['']);
    for (const text of ['Boa', '', 'Fraca']) rerender({ text });
    expect(seen).toEqual(['', 'Boa', '', 'Fraca']);
  });
});
