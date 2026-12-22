// @vitest-environment jsdom
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VideoPhase, VideoUploadState } from '../use-video-upload';
import { VideoUploadTile, type VideoUploadTileLabels } from '../video-upload-tile';
import { KEY_A } from './harness';

/**
 * Every word the tile draws reads at 4.5:1 or more, light and dark, with the word's own
 * colour, its opacity and the grounds under it composited (R1-ui-1, R2-ui). The fade of the
 * old ink, the warning ink on a pale ground and the translucent soft chip of "Só na TV" each
 * took a word under 4.5:1.
 */

const labels: VideoUploadTileLabels = {
  add: 'Vídeo',
  addHint: 'para a TV',
  sending: 'Enviando',
  converting: 'Convertendo',
  ready: 'Só na TV',
  failed: 'Falhou',
  offline: 'Sem conexão',
};

const THEMES = {
  light: createTheme({ palette: { mode: 'light', primary: { main: '#6366F1' }, secondary: { main: '#8B5CF6' } } }),
  dark: createTheme({ palette: { mode: 'dark', primary: { main: '#818CF8' }, secondary: { main: '#A78BFA' } } }),
};

function upload(phase: VideoPhase): VideoUploadState {
  return {
    phase,
    progress: phase === 'sending' ? 0.4 : null,
    asset: phase === 'empty' ? null : { videoKey: KEY_A, status: 'ready', durationSeconds: 20 },
    posterUrl: phase === 'ready' ? 'https://media.test/poster.jpg' : null,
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
  };
}

const parse = (value: string): number[] =>
  (/rgba?\(([^)]+)\)/.exec(value)?.[1] ?? '0,0,0,0').split(/[ ,/]+/).filter(Boolean).map(Number);

function luminance([r = 0, g = 0, b = 0]: number[]): number {
  const f = (c: number): number => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** The ratio of a word over the grounds under it, the way a browser paints them. */
function ratioOf(el: Element, poster: Element | null): { ratio: number; overPoster: boolean } {
  const chain: Element[] = [];
  for (let at: Element | null = el; at; at = at.parentElement) chain.push(at);
  const alphaOf = (e: Element): number => parse(getComputedStyle(e).backgroundColor)[3] ?? 1;
  // from the word up to the first opaque ground; the ones under it are painted over
  const stop = chain.findIndex((e) => alphaOf(e) === 1);
  const painted = (stop < 0 ? chain : chain.slice(0, stop + 1)).filter((e) => alphaOf(e) > 0);
  // an opaque ground that holds the poster is painted over by it: the word sits on the picture
  const opaque = stop < 0 ? undefined : chain[stop];
  const overPoster = poster !== null && opaque !== undefined && opaque.contains(poster);
  const ground = painted
    .map((e) => parse(getComputedStyle(e).backgroundColor))
    .reverse()
    .reduce<number[]>(
      (under, [r = 0, g = 0, b = 0, a = 1]) => [r, g, b].map((c, i) => c * a + (under[i] ?? 255) * (1 - a)),
      [255, 255, 255],
    );
  const opacity = chain.reduce((product, e) => {
    const o = getComputedStyle(e).opacity;
    return product * (o === '' ? 1 : Number(o));
  }, 1);
  const [r = 0, g = 0, b = 0, a = 1] = parse(getComputedStyle(el).color);
  const k = a * opacity;
  const ink = [r, g, b].map((c, i) => c * k + (ground[i] ?? 255) * (1 - k));
  const [hi = 0, lo = 0] = [luminance(ink), luminance(ground)].sort((x, y) => y - x);
  return { ratio: (hi + 0.05) / (lo + 0.05), overPoster };
}

const WORDS: ReadonlyArray<readonly [VideoPhase, string]> = [
  ['empty', 'Vídeo'],
  ['empty', 'para a TV'],
  ['sending', 'Enviando'],
  ['converting', 'Convertendo'],
  ['failed', 'Falhou'],
  ['offline', 'Sem conexão'],
  ['ready', 'Só na TV'],
  ['ready', '0:20'],
];

describe('the tile words are readable', () => {
  afterEach(cleanup);

  for (const mode of ['light', 'dark'] as const) {
    for (const [phase, word] of WORDS) {
      it(`${mode}: "${word}" on the ${phase} tile reads at 4.5:1 or more`, () => {
        const { getByText, container } = render(
          <ThemeProvider theme={THEMES[mode]}>
            <VideoUploadTile upload={upload(phase)} labels={labels} />
          </ThemeProvider>,
        );
        const { ratio, overPoster } = ratioOf(getByText(word), container.querySelector('img'));
        expect(overPoster, `${mode} ${phase} "${word}" shows the poster through`).toBe(false);
        expect(ratio, `${mode} ${phase} "${word}" is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
