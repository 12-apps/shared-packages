// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VideoPhase, VideoUploadState } from '../use-video-upload';
import { VideoUploadActions } from '../video-upload-actions';
import { KEY_A, messages } from './harness';

const words = { remove: 'Remover vídeo', cancel: 'Cancelar envio', retry: 'Tentar de novo', dismiss: 'Fechar' };

function upload(phase: VideoPhase, extra: Partial<VideoUploadState> = {}): VideoUploadState {
  return {
    phase,
    progress: null,
    asset: phase === 'empty' ? null : { videoKey: KEY_A, status: 'ready', durationSeconds: 20 },
    posterUrl: null,
    failure: null,
    accept: 'video/mp4',
    pick: vi.fn(),
    retry: vi.fn(),
    abort: vi.fn(),
    remove: vi.fn(),
    dismissFailure: vi.fn(),
    reset: vi.fn(),
    openPicker: vi.fn(),
    pickerRef: { current: null },
    landRef: { current: null },
    ...extra,
  };
}

describe('VideoUploadActions', () => {
  afterEach(cleanup);

  it('renders nothing for an empty tile with no failure', () => {
    const { container } = render(<VideoUploadActions upload={upload('empty')} labels={words} />);
    expect(container.textContent).toBe('');
  });

  it('ready: a labelled remove with its name written on it', () => {
    const state = upload('ready');
    render(<VideoUploadActions upload={state} labels={words} />);
    const button = screen.getByRole('button', { name: 'Remover vídeo' });
    expect(button.textContent).toContain('Remover vídeo');
    fireEvent.click(button);
    expect(state.remove).toHaveBeenCalledTimes(1);
  });

  it('sending: cancel stops the send and does not forget a video that was there', () => {
    const state = upload('sending', { progress: 0.3 });
    render(<VideoUploadActions upload={state} labels={words} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar envio' }));
    expect(state.abort).toHaveBeenCalledTimes(1);
    expect(state.remove).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('button', { name: 'Remover vídeo' })).toHaveLength(0);
  });

  it('converting: the video can be removed', () => {
    const state = upload('converting');
    render(<VideoUploadActions upload={state} labels={words} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remover vídeo' }));
    expect(state.remove).toHaveBeenCalledTimes(1);
  });

  it('says the reason in its own words and offers a retry only when it can help', () => {
    const state = upload('failed', { failure: { kind: 'network_lost', message: messages.network_lost, retryable: true } });
    render(<VideoUploadActions upload={state} labels={words} />);
    expect(screen.getByText(messages.network_lost)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(state.retry).toHaveBeenCalledTimes(1);
    cleanup();

    const final = upload('failed', { failure: { kind: 'too_large', message: messages.too_large, retryable: false } });
    render(<VideoUploadActions upload={final} labels={words} />);
    expect(screen.queryAllByRole('button', { name: 'Tentar de novo' })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(final.dismissFailure).toHaveBeenCalledTimes(1);
  });
});
