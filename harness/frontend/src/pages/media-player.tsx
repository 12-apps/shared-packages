import { MediaSlot, type MediaSlotImageProps } from '@12-apps/media-player/react';
import type { MediaFailReason, MediaFit } from '@12-apps/media-player';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { useState } from 'react';

/**
 * `@12-apps/media-player` through the PUBLISHED build: a looping muted video
 * (or an image) that fills the slot the host sizes, over a blurred copy of its
 * poster, with the failure signals a signage screen needs.
 *
 * Everything is a hash parameter, so `media-player.spec.ts` and a run gate pick
 * a case with a URL:
 * - `shape=wide|tall`: the 16:9 or 9:16 clip (and its poster),
 * - the Resize button swaps the slot to 320x180 and back while the media stays mounted,
 * - `slot=land|port|small`: the host's slot, 960x540, 540x960 or 320x180,
 * - `fit=contain-on-blur|cover`,
 * - `state=play|fail|stall|image|image-fail|image-slow`: a good clip, a source
 *   that 404s, a source the spec holds open so nothing ever plays, the still
 *   image, an image that 404s, or an image the spec holds open,
 * - `state=yt-play|yt-error|yt-silent|yt-frozen|yt-real`: a YouTube video. The
 *   spec answers the IFrame API script with a stub whose player is read off the
 *   same hash (`yt-error` takes `code=`), so no run depends on YouTube; `yt-real`
 *   takes the id from `id=` and uses whatever the network answers,
 * - `poster=ok|bad|none`: the poster, one that 404s, or none (a YouTube slot's
 *   `none` is its default: the video's own thumbnail),
 * - the Change button swaps the source (and its poster) for the other shape's,
 *   while the slot stays mounted.
 *
 * The slot is the only thing under test: the box, the readout and the unmount
 * button are the host's side of the contract.
 */
const SLOTS = { land: { width: 960, height: 540 }, port: { width: 540, height: 960 }, small: { width: 320, height: 180 } } as const;
/** Two real, public video ids: the stub never fetches them, `yt-real` does. */
const YOUTUBE_IDS = { wide: 'dQw4w9WgXcQ', tall: 'aqz-KE-bpKQ' } as const;
const STALL_SECONDS = 2;

type Shape = 'wide' | 'tall';
type State = 'play' | 'fail' | 'stall' | 'image' | 'image-fail' | 'image-slow' | 'yt-play' | 'yt-error' | 'yt-silent' | 'yt-frozen' | 'yt-real';
const STATES: readonly State[] = ['play', 'fail', 'stall', 'image', 'image-fail', 'image-slow', 'yt-play', 'yt-error', 'yt-silent', 'yt-frozen', 'yt-real'];
type PosterMode = 'ok' | 'bad' | 'none';

function read<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[], fallback: T): T {
  const value = params.get(key);
  return allowed.find((item) => item === value) ?? fallback;
}

type Source = { kind: 'video' | 'image'; src: string } | { kind: 'youtube'; videoId: string };

function sourceFor(state: State, shape: Shape, realId: string | null): Source {
  if (state.startsWith('yt-')) return { kind: 'youtube', videoId: state === 'yt-real' && realId !== null ? realId : YOUTUBE_IDS[shape] };
  if (state === 'fail') return { kind: 'video', src: '/media-player/missing.webm' };
  if (state === 'stall') return { kind: 'video', src: '/media-player/stall.webm' };
  if (state === 'image-fail') return { kind: 'image', src: '/media-player/missing.png' };
  if (state === 'image-slow') return { kind: 'image', src: '/media-player/slow.png' };
  if (state === 'image') return { kind: 'image', src: `/media-player/${shape}-poster.png` };
  return { kind: 'video', src: `/media-player/${shape}.webm` };
}

const otherShape = (shape: Shape): Shape => (shape === 'wide' ? 'tall' : 'wide');

function posterFor(mode: PosterMode, shape: Shape): string | undefined {
  if (mode === 'none') return undefined;
  return mode === 'bad' ? '/media-player/missing-poster.png' : `/media-player/${shape}-poster.png`;
}

type CommonProps = Pick<MediaSlotImageProps, 'stallSeconds' | 'poster' | 'fit' | 'onFail' | 'dataTestId'>;

function SourceSlot({ source, common }: { source: Source; common: CommonProps }) {
  if (source.kind === 'youtube') return <MediaSlot {...common} kind="youtube" videoId={source.videoId} />;
  return <MediaSlot {...common} kind={source.kind} src={source.src} />;
}

export function MediaPlayerPage() {
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const shape = read<Shape>(params, 'shape', ['wide', 'tall'], 'wide');
  const slotName = read(params, 'slot', ['land', 'port', 'small'], 'land');
  const fit = read<MediaFit>(params, 'fit', ['contain-on-blur', 'cover'], 'contain-on-blur');
  const state = read<State>(params, 'state', STATES, 'play');
  const posterMode = read<PosterMode>(params, 'poster', ['ok', 'bad', 'none'], 'ok');
  const [changed, setChanged] = useState(false);
  const shown: Shape = changed ? otherShape(shape) : shape;
  const source = sourceFor(state, shown, params.get('id'));
  const sourceName = source.kind === 'youtube' ? `youtube:${source.videoId}` : source.src;
  const poster = posterFor(posterMode, shown);
  const [shrunk, setShrunk] = useState(false);
  const slot = SLOTS[shrunk ? 'small' : slotName];

  const [mounted, setMounted] = useState(true);
  const [reasons, setReasons] = useState<MediaFailReason[]>([]);
  const onFail = (reason: MediaFailReason) => setReasons((all) => [...all, reason]);
  const common = { stallSeconds: STALL_SECONDS, poster, fit, onFail, dataTestId: 'mp' };

  return (
    <Box gap={2} p={2} bg="default" dataTestId="media-player-page">
      <Text variant="heading" size="lg">Media player</Text>
      <Box direction="row" gap={2} align="center">
        <Text size="sm" dataTestId="mp-fails">{`fails: ${reasons.length}`}</Text>
        <Text size="sm" dataTestId="mp-reason">{`reason: ${reasons[0] ?? 'none'}`}</Text>
        <Button size="sm" variant="solid" onClick={() => setChanged((on) => !on)} dataTestId="mp-change">
          Change source
        </Button>
        <Text size="sm" dataTestId="mp-src">{`src: ${sourceName}`}</Text>
        <Button size="sm" variant="solid" onClick={() => setShrunk((on) => !on)} dataTestId="mp-resize">
          Resize slot
        </Button>
        <Button size="sm" variant="solid" onClick={() => setMounted((on) => !on)} dataTestId="mp-toggle">
          {mounted ? 'Unmount' : 'Mount'}
        </Button>
      </Box>
      <Box width={slot.width} height={slot.height} dataTestId="mp-slot-host">
        {mounted ? <SourceSlot source={source} common={common} /> : null}
      </Box>
    </Box>
  );
}
