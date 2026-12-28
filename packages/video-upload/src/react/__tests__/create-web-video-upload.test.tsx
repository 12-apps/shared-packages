// @vitest-environment jsdom
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { VideoUploadState } from '../use-video-upload';

import { createWebVideoUpload } from '../create-web-video-upload';
import { core, FakeXhr, fakeFetch, KEY_A, mp4File, processing } from './harness';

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
    const { result } = renderHook(() => useVideoUpload({ subject: 'p1' }));
    expect(result.current.phase).toBe('empty');
    expect(result.current.accept).toContain('video/mp4');
    expect(result.current.accept).toContain('.mov');
  });

  it.each([
    ['the host\'s `query` on both', { tenant: 'my store', next: 'a&b=c' }, '?tenant=my%20store&next=a%26b%3Dc'],
    ['no query string when there is no `query`', undefined, ''],
  ])('sends the upload and the status read with %s', async (_what, query, suffix) => {
    FakeXhr.reset();
    const net = fakeFetch();
    const { useVideoUpload } = createWebVideoUpload({
      apiBase: '/api',
      query,
      core,
      fetchImpl: net.fetchImpl,
      xhrFactory: () => new FakeXhr() as unknown as XMLHttpRequest,
    });
    const { result } = renderHook(() => useVideoUpload({ subject: 'p1' }));
    act(() => result.current.pick(mp4File()));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    expect(FakeXhr.last().url).toBe(`/api/uploads/video${suffix}`);
    act(() => FakeXhr.last().respond(202, processing(KEY_A)));
    await waitFor(() => expect(net.calls).toHaveLength(1));
    expect(net.calls[0]?.url).toBe(`/api/uploads/video/${encodeURIComponent(KEY_A)}/status${suffix}`);
  });

  it('words the remove and cancel buttons in the package language, and lets the host replace them', () => {
    const state = (phase: 'ready' | 'sending'): VideoUploadState => ({
      phase,
      progress: null,
      asset: null,
      posterUrl: null,
      failure: null,
      accept: '',
      pick: vi.fn(),
      retry: vi.fn(),
      abort: vi.fn(),
      remove: vi.fn(),
      dismissFailure: vi.fn(),
      reset: vi.fn(),
      openPicker: vi.fn(),
      pickerRef: { current: null },
      landRef: { current: null },
    });
    const pt = createWebVideoUpload({ apiBase: '/api', core });
    const en = createWebVideoUpload({ apiBase: '/api', core, locale: 'en-US' });
    const view = render(<pt.VideoUploadActions upload={state('ready')} />);
    expect(screen.getByRole('button', { name: 'Remover vídeo' })).toBeTruthy();
    view.rerender(<pt.VideoUploadActions upload={state('sending')} />);
    expect(screen.getByRole('button', { name: 'Cancelar envio' })).toBeTruthy();
    view.rerender(<en.VideoUploadActions upload={state('ready')} />);
    expect(screen.getByRole('button', { name: 'Remove video' })).toBeTruthy();
    view.rerender(<en.VideoUploadActions upload={state('ready')} labels={{ remove: 'Delete clip' }} />);
    expect(screen.getByRole('button', { name: 'Delete clip' })).toBeTruthy();
  });
});
