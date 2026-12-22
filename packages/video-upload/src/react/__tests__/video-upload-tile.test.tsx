// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VideoPhase, VideoUploadState } from '../use-video-upload';
import { VideoUploadFailure } from '../video-upload-failure';
import { VideoUploadTile, formatDuration, type VideoUploadTileLabels } from '../video-upload-tile';
import { KEY_A, messages } from './harness';

const labels: VideoUploadTileLabels = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
  remove: 'Remover o vídeo',
};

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
    openPicker: vi.fn(),
    pickerRef: { current: null },
    ...extra,
  };
}

describe('VideoUploadTile', () => {
  afterEach(cleanup);

  it('formats a length as minutes and zero-padded seconds', () => {
    expect([0, 5, 20, 65, 600, 61.6].map(formatDuration)).toEqual(['0:00', '0:05', '0:20', '1:05', '10:00', '1:02']);
  });

  it('empty: says the host words, and a press opens the picker', () => {
    const state = upload('empty');
    render(<VideoUploadTile upload={state} labels={labels} />);
    expect(screen.getByText('Vídeo')).toBeTruthy();
    expect(screen.getByText('para a TV')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Vídeo' }));
    expect(state.openPicker).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole('button', { name: labels.remove })).toHaveLength(0);
  });

  it('empty with onAdd: a press calls the host, not the picker', () => {
    const state = upload('empty');
    const onAdd = vi.fn();
    render(<VideoUploadTile upload={state} labels={labels} onAdd={onAdd} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vídeo' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(state.openPicker).not.toHaveBeenCalled();
  });

  it('sending: shows the word, a determinate bar and a remove', () => {
    const state = upload('sending', { progress: 0.4 });
    render(<VideoUploadTile upload={state} labels={labels} />);
    expect(screen.getByText('Enviando')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
    fireEvent.click(screen.getByRole('button', { name: labels.remove }));
    expect(state.remove).toHaveBeenCalledTimes(1);
  });

  it('converting: shows the chip and an indeterminate bar', () => {
    render(<VideoUploadTile upload={upload('converting')} labels={labels} />);
    expect(screen.getByText('Convertendo')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBeNull();
  });

  it('ready: shows the length as 0:20, the chip, the poster and the remove', () => {
    render(<VideoUploadTile upload={upload('ready', { posterUrl: 'https://m.test/p.webp' })} labels={labels} />);
    expect(screen.getByText('0:20')).toBeTruthy();
    expect(screen.getByText('Só na TV')).toBeTruthy();
    expect(screen.getByTestId('video-upload-tile-poster')).toBeTruthy();
    expect(screen.getByRole('button', { name: labels.remove })).toBeTruthy();
  });

  it('ready with no poster url draws no image at all', () => {
    render(<VideoUploadTile upload={upload('ready')} labels={labels} />);
    expect(screen.queryAllByTestId('video-upload-tile-poster')).toHaveLength(0);
  });

  it('ready whose poster fails to load drops the image and keeps the ground', () => {
    render(<VideoUploadTile upload={upload('ready', { posterUrl: 'https://m.test/p.webp' })} labels={labels} />);
    fireEvent.error(screen.getByTestId('video-upload-tile-poster'));
    expect(screen.queryAllByTestId('video-upload-tile-poster')).toHaveLength(0);
    expect(screen.getByText('0:20')).toBeTruthy();
  });

  it('failed and offline: say their word and a press picks another file', () => {
    for (const [phase, word] of [['failed', 'Falhou'], ['offline', 'Sem conexão']] as const) {
      const state = upload(phase);
      render(<VideoUploadTile upload={state} labels={labels} />);
      fireEvent.click(screen.getByRole('button', { name: new RegExp(word) }));
      expect(state.openPicker).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it('gives the same 96 by 72 box in every state, so a row never jumps', () => {
    const sizes = (['empty', 'sending', 'converting', 'ready', 'failed', 'offline'] as const).map((phase) => {
      const { getByTestId, unmount } = render(<VideoUploadTile upload={upload(phase)} labels={labels} />);
      const box = getByTestId('video-upload-tile');
      const size = [box.style.width, box.style.height];
      unmount();
      return size.join('x');
    });
    expect(new Set(sizes).size).toBe(1);
  });
});

describe('VideoUploadFailure', () => {
  afterEach(cleanup);
  const words = { retry: 'Tentar de novo', dismiss: 'Fechar' };

  it('renders nothing without a failure', () => {
    const { container } = render(<VideoUploadFailure upload={upload('empty')} labels={words} />);
    expect(container.textContent).toBe('');
  });

  it('says the reason in its own words and offers a retry only when it can help', () => {
    const state = upload('failed', { failure: { kind: 'network_lost', message: messages.network_lost, retryable: true } });
    render(<VideoUploadFailure upload={state} labels={words} />);
    expect(screen.getByText(messages.network_lost)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(state.retry).toHaveBeenCalledTimes(1);
    cleanup();

    const final = upload('failed', { failure: { kind: 'too_large', message: messages.too_large, retryable: false } });
    render(<VideoUploadFailure upload={final} labels={words} />);
    expect(screen.queryAllByRole('button', { name: 'Tentar de novo' })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(final.dismissFailure).toHaveBeenCalledTimes(1);
  });
});
