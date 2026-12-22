import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UploadButton } from './index.native';
import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';

// react-native-web drops `accessibilityHint`, so the hint is read where a device takes it: the Pressable's props.
const pressable = vi.hoisted(() => vi.fn((_props: Record<string, unknown>) => null));
vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native')>()),
  Pressable: pressable,
}));

afterEach(() => pressable.mockClear());

describe('UploadButton (native): the line under it, spoken with it on a device', () => {
  it.each(['default', 'dropzone'] as const)('%s: the helper, and the error in its place', (variant) => {
    const props = { copy: COPY, onSelect: vi.fn(), pickFiles: async () => null, variant, helperText: 'Até 5 MB' };
    const { rerender } = render(<UploadButton {...props} />);
    expect(pressable.mock.lastCall?.[0].accessibilityHint).toBe('Até 5 MB');
    rerender(<UploadButton {...props} errorText="Grande demais" />);
    expect(pressable.mock.lastCall?.[0].accessibilityHint).toBe('Grande demais');
  });
});
