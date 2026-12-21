import { MediaSlot } from '@12-apps/media-player/react';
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
 * - `slot=land|port`: the host's slot, 960x540 or 540x960,
 * - `fit=contain-on-blur|cover`,
 * - `state=play|fail|stall|image`: a good clip, a source that 404s, a source the
 *   spec holds open so nothing ever plays, or the still image.
 *
 * The slot is the only thing under test: the box, the readout and the unmount
 * button are the host's side of the contract.
 */
const SLOTS = { land: { width: 960, height: 540 }, port: { width: 540, height: 960 } } as const;
const STALL_SECONDS = 2;

type Shape = 'wide' | 'tall';
type State = 'play' | 'fail' | 'stall' | 'image';

function read<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[], fallback: T): T {
  const value = params.get(key);
  return allowed.find((item) => item === value) ?? fallback;
}

function sourceFor(state: State, shape: Shape): { kind: 'video' | 'image'; src: string } {
  if (state === 'fail') return { kind: 'video', src: '/media-player/missing.webm' };
  if (state === 'stall') return { kind: 'video', src: '/media-player/stall.webm' };
  if (state === 'image') return { kind: 'image', src: `/media-player/${shape}-poster.png` };
  return { kind: 'video', src: `/media-player/${shape}.webm` };
}

export function MediaPlayerPage() {
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const shape = read<Shape>(params, 'shape', ['wide', 'tall'], 'wide');
  const slot = SLOTS[read(params, 'slot', ['land', 'port'], 'land')];
  const fit = read<MediaFit>(params, 'fit', ['contain-on-blur', 'cover'], 'contain-on-blur');
  const state = read<State>(params, 'state', ['play', 'fail', 'stall', 'image'], 'play');
  const source = sourceFor(state, shape);

  const [mounted, setMounted] = useState(true);
  const [reasons, setReasons] = useState<MediaFailReason[]>([]);
  const onFail = (reason: MediaFailReason) => setReasons((all) => [...all, reason]);

  return (
    <Box gap={2} p={2} bg="default" dataTestId="media-player-page">
      <Text variant="heading" size="lg">Media player</Text>
      <Box direction="row" gap={2} align="center">
        <Text size="sm" dataTestId="mp-fails">{`fails: ${reasons.length}`}</Text>
        <Text size="sm" dataTestId="mp-reason">{`reason: ${reasons[0] ?? 'none'}`}</Text>
        <Button size="sm" variant="solid" onClick={() => setMounted((on) => !on)} dataTestId="mp-toggle">
          {mounted ? 'Unmount' : 'Mount'}
        </Button>
      </Box>
      <Box width={slot.width} height={slot.height} dataTestId="mp-slot-host">
        {mounted ? (
          <MediaSlot
            {...(source.kind === 'video'
              ? { kind: 'video' as const, stallSeconds: STALL_SECONDS }
              : { kind: 'image' as const })}
            src={source.src}
            poster={`/media-player/${shape}-poster.png`}
            fit={fit}
            onFail={onFail}
            dataTestId="mp"
          />
        ) : null}
      </Box>
    </Box>
  );
}
