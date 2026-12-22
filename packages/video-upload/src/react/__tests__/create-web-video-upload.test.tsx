// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createWebVideoUpload } from '../create-web-video-upload';
import { core } from './harness';

describe('createWebVideoUpload', () => {
  it('binds the language and the limits of the core it is given', () => {
    const en = createWebVideoUpload({ apiBase: '/api', core, locale: 'en-US' });
    expect(en.messages.too_large).toMatch(/50/);
    expect(en.messages.too_large).toMatch(/[a-z]/);
    const pt = createWebVideoUpload({ apiBase: '/api', core });
    expect(pt.messages.too_large).not.toBe(en.messages.too_large);
  });

  it("lets the host's words replace the package's", () => {
    const bound = createWebVideoUpload({ apiBase: '/api', core, messages: { offline: 'Sem sinal.' } });
    expect(bound.messages.offline).toBe('Sem sinal.');
  });

  it('gives a hook that starts empty and offers the picker and the accept list', () => {
    const { useVideoUpload } = createWebVideoUpload({ apiBase: '/api', core });
    const { result } = renderHook(() => useVideoUpload());
    expect(result.current.phase).toBe('empty');
    expect(result.current.accept).toContain('video/mp4');
    expect(result.current.accept).toContain('.mov');
  });
});
