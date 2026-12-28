// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VideoPhase, VideoUploadState } from '../use-video-upload';
import { VideoUploadTile, formatDuration, type VideoUploadTileLabels } from '../video-upload-tile';
import { KEY_A } from './harness';

const labels: VideoUploadTileLabels = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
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
    reset: vi.fn(),
    openPicker: vi.fn(),
    pickerRef: { current: null },
    landRef: { current: null },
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
  });

  it('empty with onAdd: a press calls the host, not the picker', () => {
    const state = upload('empty');
    const onAdd = vi.fn();
    render(<VideoUploadTile upload={state} labels={labels} onAdd={onAdd} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vídeo' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(state.openPicker).not.toHaveBeenCalled();
  });

  it('sending: shows the word and a determinate bar, and no button sits on the picture', () => {
    const state = upload('sending', { progress: 0.4 });
    render(<VideoUploadTile upload={state} labels={labels} />);
    expect(screen.getByText('Enviando')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('converting: shows the chip and an indeterminate bar, and no button on the picture', () => {
    render(<VideoUploadTile upload={upload('converting')} labels={labels} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Convertendo')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBeNull();
  });

  it('ready: shows the length as 0:20, the chip, the poster, and no button on the picture', () => {
    render(<VideoUploadTile upload={upload('ready', { posterUrl: 'https://m.test/p.webp' })} labels={labels} />);
    expect(screen.getByText('0:20')).toBeTruthy();
    expect(screen.getByText('Só na TV')).toBeTruthy();
    expect(screen.getByTestId('video-upload-tile-poster')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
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
